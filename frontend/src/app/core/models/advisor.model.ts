export interface Advisor {
  id: number;
  fullName: string;
}

/** Performance of one advisor. Unassigned leads are not attributed to any advisor. */
export interface AdvisorPerformance {
  advisorId: number;
  advisorName: string;
  totalLeads: number;
  wonLeads: number;
  lostLeads: number;
  /** won / (won + lost) * 100, rounded to two decimals; 0 when nothing is closed. */
  conversionRate: number;
  /** Total value of won leads. */
  wonValue: number;
}
