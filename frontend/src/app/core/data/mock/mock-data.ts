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

/** Extra examples matching SeedData.CreateDemoLeads in the backend. */
export const MOCK_DEMO_LEADS: readonly Lead[] = [
  demo(6, 'Drita Hoxha', 'website', 'new', 1, 5000),
  demo(7, 'Besnik Krasniqi', 'facebook', 'new', 2, 1000, '2030-06-10T09:00:00Z'),
  demo(8, 'Valbona Rexhepi', 'google', 'new', 3, 999.99),
  demo(9, 'Blerim Mustafa', 'referral', 'new', null, 0),
  demo(10, 'Teuta Gashi', 'website', 'new', 1, 4999.99, '2026-05-20T09:00:00Z'),
  demo(11, 'Alban Berisha', 'facebook', 'in_progress', 1, 7500, '2030-06-11T10:00:00Z'),
  demo(12, 'Nora Kelmendi', 'google', 'in_progress', 2, 2500),
  demo(13, 'Fisnik Shala', 'referral', 'in_progress', 3, 1000, '2026-05-21T10:00:00Z'),
  demo(14, 'Era Morina', 'website', 'in_progress', null, 5000),
  demo(15, 'Petrit Halili', 'facebook', 'in_progress', 3, 999, '2030-06-12T11:00:00Z'),
  demo(16, 'Vjosa Hoti', 'google', 'won', 1, 12000, '2026-05-22T09:00:00Z'),
  demo(17, 'Ilir Bytyqi', 'referral', 'won', 2, 5000),
  demo(18, 'Hana Gërguri', 'website', 'won', 3, 1000, '2030-06-13T09:00:00Z'),
  demo(19, 'Ardit Sopi', 'facebook', 'won', null, 250),
  demo(20, 'Dafina Sadiku', 'google', 'won', 1, 0),
  demo(21, 'Florent Ahmeti', 'referral', 'lost', 1, 6000, '2026-05-23T09:00:00Z'),
  demo(22, 'Leonora Dervishi', 'website', 'lost', 3, 999.99),
  demo(23, 'Ermal Osmani', 'facebook', 'lost', 3, 1000, '2030-06-14T09:00:00Z'),
  demo(24, 'Rita Salihu', 'google', 'lost', null, 0),
  demo(25, 'Gentiana Ismaili', 'referral', 'lost', 1, 3500),
];

function demo(id: number, fullName: string, source: Lead['source'], status: Lead['status'], advisorId: number | null,
  value: number, nextFollowUpAt: string | null = null): Lead {
  return {
    id, fullName, source, status, advisorId, value, nextFollowUpAt,
    email: `demo.${id}@example.com`,
    phone: `+383 44 800 ${String(id).padStart(3, '0')}`,
    createdAt: new Date(Date.UTC(2026, 4, id, 8)).toISOString(),
  };
}
