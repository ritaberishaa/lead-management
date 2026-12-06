import { Injectable, inject } from '@angular/core';
import { Observable, defer, shareReplay } from 'rxjs';
import { Advisor } from '../models/advisor.model';
import { LeadManagementApi } from './lead-management-api';

/**
 * The advisor list, requested once and shared: the leads list (its advisor filter) and the lead
 * dialog (its advisor field) both need it, often at the same time, and it does not change while the
 * app is open. A failed request is not kept, so "Try again" sends a new one.
 */
@Injectable({ providedIn: 'root' })
export class AdvisorDirectory {
  private readonly api = inject(LeadManagementApi);

  // defer: every new attempt (after an error) asks the API again. shareReplay(1) keeps the last list
  // and forgets an error.
  private readonly advisors$ = defer(() => this.api.getAdvisors()).pipe(shareReplay(1));

  advisors(): Observable<Advisor[]> {
    return this.advisors$;
  }
}
