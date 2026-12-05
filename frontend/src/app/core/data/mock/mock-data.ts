import { Advisor } from '../../models/advisor.model';
import { Lead } from '../../models/lead.model';

/** Starting dataset from the assignment. */
export const MOCK_ADVISORS: readonly Advisor[] = [
  { id: 1, fullName: 'Arben Krasniqi' },
  { id: 2, fullName: 'Blerta Gashi' },
  { id: 3, fullName: 'Dardan Berisha' },
];

export const MOCK_LEADS: readonly Lead[] = [
  {
    id: 1,
    fullName: 'Luan Gashi',
    email: 'luan.gashi@email.com',
    phone: '+383 44 123 456',
    source: 'website',
    status: 'new',
    advisorId: 1,
    createdAt: '2026-05-01T10:30:00Z',
    nextFollowUpAt: '2026-05-10T09:00:00Z',
    value: 3500,
  },
  {
    id: 2,
    fullName: 'Luan G.',
    email: 'LUAN.GASHI@email.com',
    phone: '044-123-456',
    source: 'facebook',
    status: 'in_progress',
    advisorId: 1,
    createdAt: '2026-05-02T12:00:00Z',
    nextFollowUpAt: '2026-05-13T09:00:00Z',
    value: 5200,
  },
  {
    id: 3,
    fullName: 'Elira Berisha',
    email: 'elira@email.com',
    phone: '+383 49 222 333',
    source: 'google',
    status: 'won',
    advisorId: 2,
    createdAt: '2026-04-25T08:15:00Z',
    nextFollowUpAt: null,
    value: 7200,
  },
  {
    id: 4,
    fullName: 'Mentor Shala',
    email: 'mentor@email.com',
    phone: '+383 45 999 111',
    source: 'referral',
    status: 'lost',
    advisorId: 3,
    createdAt: '2026-04-28T14:20:00Z',
    nextFollowUpAt: null,
    value: 900,
  },
  {
    id: 5,
    fullName: 'Arta Morina',
    email: 'arta@email.com',
    phone: '+383 48 777 888',
    source: 'website',
    status: 'in_progress',
    advisorId: null,
    createdAt: '2026-05-05T16:45:00Z',
    nextFollowUpAt: '2026-05-09T11:00:00Z',
    value: 1500,
  },
];
