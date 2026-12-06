import { TestBed } from '@angular/core/testing';
import { Observable, Subject, firstValueFrom } from 'rxjs';
import { Advisor } from '../models/advisor.model';
import { AdvisorDirectory } from './advisor-directory';
import { ApiError } from './api-error';
import { LeadManagementApi } from './lead-management-api';

class CountingApi implements Pick<LeadManagementApi, 'getAdvisors'> {
  requests: Subject<Advisor[]>[] = [];
  getAdvisors(): Observable<Advisor[]> {
    const response = new Subject<Advisor[]>();
    this.requests.push(response);
    return response;
  }
}

describe('AdvisorDirectory', () => {
  const advisors: Advisor[] = [{ id: 1, fullName: 'Arben Krasniqi' }];
  let api: CountingApi;
  let directory: AdvisorDirectory;

  beforeEach(() => {
    api = new CountingApi();
    TestBed.configureTestingModule({ providers: [{ provide: LeadManagementApi, useValue: api }] });
    directory = TestBed.inject(AdvisorDirectory);
  });

  it('asks the API once and shares the list with everyone who needs it, also later', async () => {
    const list = firstValueFrom(directory.advisors()); // e.g. the leads list
    const dialog = firstValueFrom(directory.advisors()); // and the lead dialog, at the same time
    api.requests[0].next(advisors);
    api.requests[0].complete();

    expect(await list).toEqual(advisors);
    expect(await dialog).toEqual(advisors);
    expect(await firstValueFrom(directory.advisors())).toEqual(advisors); // a dialog opened later
    expect(api.requests).toHaveLength(1);
  });

  it('does not keep a failed request: the next attempt asks again', async () => {
    const failed = firstValueFrom(directory.advisors());
    api.requests[0].error(new ApiError(0, 'Cannot reach the server'));
    await expect(failed).rejects.toBeInstanceOf(ApiError);

    const retry = firstValueFrom(directory.advisors());
    api.requests[1].next(advisors);
    api.requests[1].complete();
    expect(await retry).toEqual(advisors);
    expect(api.requests).toHaveLength(2);
  });
});
