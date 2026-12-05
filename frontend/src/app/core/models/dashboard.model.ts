export interface DashboardStats {
  totalLeads: number;
  newLeads: number;
  inProgressLeads: number;
  wonLeads: number;
  lostLeads: number;
  overdueFollowUps: number;
  /** won / (won + lost) * 100, rounded to two decimals; 0 when nothing is closed. */
  conversionRate: number;
  possibleDuplicates: number;
  unassignedLeads: number;
}
