import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { MonoTypeOperatorFunction, Observable, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Advisor, AdvisorPerformance } from '../models/advisor.model';
import { DashboardStats } from '../models/dashboard.model';
import { LeadInput, LeadQuery, LeadView, PagedResult } from '../models/lead.model';
import { ApiError } from './api-error';
import { LeadManagementApi } from './lead-management-api';
import { toHttpParams } from './lead-query-params';

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => environment.apiBaseUrl,
});

/** Talks to the .NET API. The server computes priority, isOverdue and isPossibleDuplicate. */
@Injectable()
export class HttpLeadManagementApi extends LeadManagementApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  getDashboardStats(): Observable<DashboardStats> {
    return this.http.get<DashboardStats>(`${this.baseUrl}/dashboard/stats`).pipe(toApiError());
  }

  getLeads(query: LeadQuery): Observable<PagedResult<LeadView>> {
    return this.http
      .get<PagedResult<LeadView>>(`${this.baseUrl}/leads`, { params: toHttpParams(query) })
      .pipe(toApiError());
  }

  getLead(id: number): Observable<LeadView> {
    return this.http.get<LeadView>(`${this.baseUrl}/leads/${id}`).pipe(toApiError());
  }

  createLead(input: LeadInput): Observable<LeadView> {
    return this.http.post<LeadView>(`${this.baseUrl}/leads`, input).pipe(toApiError());
  }

  updateLead(id: number, input: LeadInput, version: number): Observable<LeadView> {
    return this.http.put<LeadView>(`${this.baseUrl}/leads/${id}`, { ...input, version }).pipe(toApiError());
  }

  getAdvisors(): Observable<Advisor[]> {
    return this.http.get<Advisor[]>(`${this.baseUrl}/advisors`).pipe(toApiError());
  }

  getAdvisorPerformance(): Observable<AdvisorPerformance[]> {
    return this.http.get<AdvisorPerformance[]>(`${this.baseUrl}/advisors/performance`).pipe(toApiError());
  }
}

function toApiError<T>(): MonoTypeOperatorFunction<T> {
  return catchError((error: unknown) => throwError(() => ApiError.from(error)));
}
