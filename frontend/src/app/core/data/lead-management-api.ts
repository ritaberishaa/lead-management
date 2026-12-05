import { Observable } from 'rxjs';
import { Advisor, AdvisorPerformance } from '../models/advisor.model';
import { DashboardStats } from '../models/dashboard.model';
import { LeadInput, LeadQuery, LeadView, PagedResult } from '../models/lead.model';

/**
 * The data contract the UI depends on: one method per backend endpoint.
 * It is an abstract class (not an interface) so it can be used directly as a DI token.
 * Implementations: HttpLeadManagementApi (calls the .NET API) and MockLeadManagementApi
 * (in-browser data). Every method fails with an ApiError.
 */
export abstract class LeadManagementApi {
  abstract getDashboardStats(): Observable<DashboardStats>;
  abstract getLeads(query: LeadQuery): Observable<PagedResult<LeadView>>;
  abstract getLead(id: number): Observable<LeadView>;
  abstract createLead(input: LeadInput): Observable<LeadView>;
  /** `version` is the version of the lead the edit started from; if it is stale the call fails with 409. */
  abstract updateLead(id: number, input: LeadInput, version: number): Observable<LeadView>;
  abstract getAdvisors(): Observable<Advisor[]>;
  abstract getAdvisorPerformance(): Observable<AdvisorPerformance[]>;
}
