import { Provider } from '@angular/core';
import { environment } from '../../../environments/environment';
import { HttpLeadManagementApi } from './http-lead-management-api';
import { LeadManagementApi } from './lead-management-api';
import { MockLeadManagementApi } from './mock/mock-lead-management-api';

/** Picks the data source from the environment: the real API, or in-browser mock data. */
export function provideLeadManagementApi(): Provider {
  return {
    provide: LeadManagementApi,
    useClass: environment.dataSource === 'mock' ? MockLeadManagementApi : HttpLeadManagementApi,
  };
}
