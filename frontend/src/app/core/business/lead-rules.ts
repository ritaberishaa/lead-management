import { Advisor, AdvisorPerformance } from '../models/advisor.model';
import { DashboardStats } from '../models/dashboard.model';
import { Lead, LeadPriority, LeadStatus } from '../models/lead.model';

/**
 * Core business rules, as pure functions (no Angular, no HTTP) so they are easy to unit test.
 * In API mode the .NET backend applies the same rules and the app displays its results;
 * these functions power the in-browser mock mode and client-side validation.
 */

const KOSOVO_COUNTRY_CODE = '383';
export const HIGH_PRIORITY_THRESHOLD = 5000;
export const MEDIUM_PRIORITY_THRESHOLD = 1000;

/**
 * Text for case-insensitive search: trimmed, Unicode NFC (a decomposed "e" + "¨" equals "ë"),
 * lowercased ("Ë" -> "ë", "Ç" -> "ç"). The backend stores names normalized the same way.
 */
export function normalizeForSearch(text: string | null | undefined): string {
  return (text ?? '').trim().normalize('NFC').toLowerCase();
}

/** Trims and lowercases an email address. */
export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

/**
 * Reduces a phone number to digits in international form without a prefix:
 * "+383 44 123 456", "00383 44 123 456", "044-123-456" and "044/123/456" all become "38344123456".
 * 1. keep digits only; 2. drop an international "00" prefix; 3. otherwise a single leading
 * "0" is the Kosovo trunk prefix and becomes "383".
 */
export function normalizePhone(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');

  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.startsWith('0')) {
    return KOSOVO_COUNTRY_CODE + digits.slice(1);
  }
  return digits;
}

export function isClosed(status: LeadStatus): boolean {
  return status === 'won' || status === 'lost';
}

export const CLOSED_LEAD_CANNOT_BECOME_NEW = 'A closed lead cannot be moved back to New. Choose In progress to reopen it.';

/** Mirrors the backend: closed leads may reopen as in_progress, but cannot return to new. */
export function canTransitionLeadStatus(currentStatus: LeadStatus, requestedStatus: LeadStatus): boolean {
  return requestedStatus !== 'new' || !isClosed(currentStatus);
}

/** Overdue = has a follow-up date earlier than now, and the lead is neither won nor lost. */
export function isOverdue(lead: Pick<Lead, 'status' | 'nextFollowUpAt'>, now: Date): boolean {
  if (lead.nextFollowUpAt === null || isClosed(lead.status)) {
    return false;
  }
  return new Date(lead.nextFollowUpAt).getTime() < now.getTime();
}

/**
 * Rules applied in order:
 * high   - value >= 5,000 and the lead is open (new or in_progress);
 * medium - value >= 1,000 and the high rule did not apply (a won 7,200 lead is medium);
 * low    - everything else.
 */
export function calculatePriority(lead: Pick<Lead, 'value' | 'status'>): LeadPriority {
  if (lead.value >= HIGH_PRIORITY_THRESHOLD && !isClosed(lead.status)) {
    return 'high';
  }
  if (lead.value >= MEDIUM_PRIORITY_THRESHOLD) {
    return 'medium';
  }
  return 'low';
}

/** won / (won + lost) * 100, rounded to two decimals. 0 (never NaN) when no lead is closed. */
export function calculateConversionRate(wonLeads: number, lostLeads: number): number {
  const closedLeads = wonLeads + lostLeads;
  if (closedLeads === 0) {
    return 0;
  }
  // Scale with integers first so rounding is not distorted by binary fractions.
  return Math.round((wonLeads * 10_000) / closedLeads) / 100;
}

/**
 * Ids of every lead that shares a normalized email or phone with at least one OTHER lead.
 * Groups leads by normalized value in one pass (O(n)), so it scales to large lists and a
 * lead is never matched with itself.
 */
export function findPossibleDuplicateIds(leads: readonly Lead[]): Set<number> {
  const idsByEmail = new Map<string, number[]>();
  const idsByPhone = new Map<string, number[]>();

  for (const lead of leads) {
    addToGroup(idsByEmail, normalizeEmail(lead.email), lead.id);
    addToGroup(idsByPhone, normalizePhone(lead.phone), lead.id);
  }

  const duplicateIds = new Set<number>();
  for (const group of [...idsByEmail.values(), ...idsByPhone.values()]) {
    if (group.length > 1) {
      group.forEach((id) => duplicateIds.add(id));
    }
  }
  return duplicateIds;
}

function addToGroup(groups: Map<string, number[]>, key: string, id: number): void {
  if (key === '') {
    return; // an empty value is "unknown", not a match
  }
  const group = groups.get(key);
  if (group) {
    group.push(id);
  } else {
    groups.set(key, [id]);
  }
}

export function calculateDashboardStats(leads: readonly Lead[], now: Date): DashboardStats {
  const count = (predicate: (lead: Lead) => boolean) => leads.filter(predicate).length;
  const wonLeads = count((lead) => lead.status === 'won');
  const lostLeads = count((lead) => lead.status === 'lost');

  return {
    totalLeads: leads.length,
    newLeads: count((lead) => lead.status === 'new'),
    inProgressLeads: count((lead) => lead.status === 'in_progress'),
    wonLeads,
    lostLeads,
    overdueFollowUps: count((lead) => isOverdue(lead, now)),
    conversionRate: calculateConversionRate(wonLeads, lostLeads),
    possibleDuplicates: findPossibleDuplicateIds(leads).size,
    unassignedLeads: count((lead) => lead.advisorId === null),
  };
}

/** One row per advisor (advisors without leads included, with zeros). Unassigned leads are excluded. */
export function calculateAdvisorPerformance(
  advisors: readonly Advisor[],
  leads: readonly Lead[],
): AdvisorPerformance[] {
  return [...advisors]
    .sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id - b.id)
    .map((advisor) => {
      const assigned = leads.filter((lead) => lead.advisorId === advisor.id);
      const won = assigned.filter((lead) => lead.status === 'won');
      const lostLeads = assigned.filter((lead) => lead.status === 'lost').length;

      return {
        advisorId: advisor.id,
        advisorName: advisor.fullName,
        totalLeads: assigned.length,
        wonLeads: won.length,
        lostLeads,
        conversionRate: calculateConversionRate(won.length, lostLeads),
        wonValue: won.reduce((sum, lead) => sum + lead.value, 0),
      };
    });
}
