import { inject, Injectable, InjectionToken } from '@angular/core';
import { Observable, defer, delay, of } from 'rxjs';
import {
  CLOSED_LEAD_CANNOT_BECOME_NEW,
  canTransitionLeadStatus,
  calculateAdvisorPerformance,
  calculateDashboardStats,
  calculatePriority,
  findPossibleDuplicateIds,
  isOverdue,
} from '../../business/lead-rules';
import { FieldErrors, hasErrors, validateLeadInput, validateLeadQuery } from '../../business/lead-validation';
import { Advisor, AdvisorPerformance } from '../../models/advisor.model';
import { DashboardStats } from '../../models/dashboard.model';
import { Lead, LeadInput, LeadQuery, LeadView, PagedResult } from '../../models/lead.model';
import { ApiError } from '../api-error';
import { CLOCK } from '../clock';
import { LeadManagementApi } from '../lead-management-api';
import { MOCK_ADVISORS, MOCK_DEMO_LEADS, MOCK_LEADS } from './mock-data';
import { queryLeads } from './mock-lead-query';

/** Small artificial delay so loading states are visible, as with a real network. */
export const MOCK_LATENCY_MS = 250;

/** Tests can supply the five assignment rows; the app starts with all 25 examples. */
export const MOCK_INITIAL_LEADS = new InjectionToken<readonly Lead[]>('MOCK_INITIAL_LEADS', {
  providedIn: 'root',
  factory: () => [...MOCK_LEADS, ...MOCK_DEMO_LEADS],
});

/** A stored mock lead: the assignment fields plus the concurrency version the API keeps. */
type StoredLead = Lead & { version: number };

/**
 * In-browser implementation of the API contract. Data lives in memory for the session
 * (a page reload restores the assignment and demo dataset). Computed fields are produced by the same
 * business-rule functions the unit tests cover. Requests are checked in the same order and
 * with the same messages as the backend: 400 validation, then 404 unknown lead, then 409 stale
 * version, followed by the state-dependent status transition check (400).
 */
@Injectable()
export class MockLeadManagementApi extends LeadManagementApi {
  private readonly now = inject(CLOCK);
  private readonly advisors: Advisor[] = MOCK_ADVISORS.map((advisor) => ({ ...advisor }));
  private leads: StoredLead[] = inject(MOCK_INITIAL_LEADS).map((lead) => ({ ...lead, version: 1 }));

  getDashboardStats(): Observable<DashboardStats> {
    return this.respond(() => calculateDashboardStats(this.leads, this.now()));
  }

  getLeads(query: LeadQuery): Observable<PagedResult<LeadView>> {
    return this.respond(() => {
      throwIfInvalid(validateLeadQuery(query));
      return queryLeads(this.toViews(), query);
    });
  }

  getLead(id: number): Observable<LeadView> {
    return this.respond(() => this.findView(id));
  }

  createLead(input: LeadInput): Observable<LeadView> {
    return this.respond(() => {
      throwIfInvalid(validateLeadInput(input, this.advisorIds()));
      const id = Math.max(0, ...this.leads.map((lead) => lead.id)) + 1;
      this.leads = [...this.leads, { ...clean(input), id, createdAt: this.now().toISOString(), version: 1 }];
      return this.findView(id);
    });
  }

  updateLead(id: number, input: LeadInput, version: number): Observable<LeadView> {
    return this.respond(() => {
      throwIfInvalid(validateLeadInput(input, this.advisorIds(), version ?? null));
      const existing = this.leads.find((lead) => lead.id === id);
      if (!existing) {
        throw leadNotFound(id);
      }
      if (existing.version !== version) {
        throw versionConflict(id, version, existing.version);
      }
      if (!canTransitionLeadStatus(existing.status, input.status)) {
        throwIfInvalid({ status: [CLOSED_LEAD_CANNOT_BECOME_NEW] });
      }
      // id and createdAt are kept: the client cannot change them.
      this.leads = this.leads.map((lead) =>
        lead.id === id ? { ...clean(input), id, createdAt: existing.createdAt, version: existing.version + 1 } : lead,
      );
      return this.findView(id);
    });
  }

  getAdvisors(): Observable<Advisor[]> {
    return this.respond(() => [...this.advisors].sort((a, b) => a.fullName.localeCompare(b.fullName)));
  }

  getAdvisorPerformance(): Observable<AdvisorPerformance[]> {
    return this.respond(() => calculateAdvisorPerformance(this.advisors, this.leads));
  }

  /** Runs on subscribe (like an HTTP call) and turns thrown errors into an error notification. */
  private respond<T>(produce: () => T): Observable<T> {
    return defer(() => of(structuredClone(produce()))).pipe(delay(MOCK_LATENCY_MS));
  }

  private toViews(): LeadView[] {
    const now = this.now();
    const duplicateIds = findPossibleDuplicateIds(this.leads);
    const advisorNames = new Map(this.advisors.map((advisor) => [advisor.id, advisor.fullName]));

    return this.leads.map((lead) => ({
      ...lead,
      advisorName: lead.advisorId === null ? null : (advisorNames.get(lead.advisorId) ?? null),
      priority: calculatePriority(lead),
      isOverdue: isOverdue(lead, now),
      isPossibleDuplicate: duplicateIds.has(lead.id),
    }));
  }

  private findView(id: number): LeadView {
    const view = this.toViews().find((lead) => lead.id === id);
    if (!view) {
      throw leadNotFound(id);
    }
    return view;
  }

  private advisorIds(): number[] {
    return this.advisors.map((advisor) => advisor.id);
  }
}

/** What the backend stores: trimmed text, the follow-up in UTC. */
function clean(input: LeadInput): LeadInput {
  return {
    ...input,
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    nextFollowUpAt: input.nextFollowUpAt === null ? null : new Date(input.nextFollowUpAt).toISOString(),
  };
}

function throwIfInvalid(errors: FieldErrors): void {
  if (hasErrors(errors)) {
    throw new ApiError(400, 'One or more validation errors occurred.', null, errors);
  }
}

function versionConflict(id: number, version: number, currentVersion: number): ApiError {
  return new ApiError(
    409,
    'The lead was changed by someone else.',
    `Lead ${id} was saved after you loaded it (your version ${version}, current version ${currentVersion}). ` +
      'Load the lead again and reapply your changes.',
  );
}

function leadNotFound(id: number): ApiError {
  return new ApiError(404, 'Lead not found.', `No lead exists with id ${id}.`);
}
