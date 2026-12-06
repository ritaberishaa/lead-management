import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, Subject, of } from 'rxjs';
import { ApiError } from '../../../core/data/api-error';
import { CLOCK } from '../../../core/data/clock';
import { LeadManagementApi } from '../../../core/data/lead-management-api';
import { Advisor } from '../../../core/models/advisor.model';
import { LeadInput, LeadView } from '../../../core/models/lead.model';
import { ToastService } from '../../../core/notifications/toast.service';
import { LeadDetailPage } from './lead-detail-page';
import { unsavedChangesGuard } from './unsaved-changes.guard';

/** A fake API where the test decides when each response arrives. */
class ControllableApi implements Pick<LeadManagementApi, 'getLead' | 'createLead' | 'updateLead' | 'getAdvisors'> {
  readonly leadRequests: Subject<LeadView>[] = [];
  readonly saves: { input: LeadInput; version: number | null; response: Subject<LeadView> }[] = [];
  advisors: Observable<Advisor[]> = of([{ id: 3, fullName: 'Dardan Berisha' }]);

  getLead(): Observable<LeadView> {
    const response = new Subject<LeadView>();
    this.leadRequests.push(response);
    return response;
  }

  createLead(input: LeadInput): Observable<LeadView> {
    return this.save(input, null);
  }

  updateLead(_id: number, input: LeadInput, version: number): Observable<LeadView> {
    return this.save(input, version);
  }

  getAdvisors(): Observable<Advisor[]> {
    return this.advisors;
  }

  private save(input: LeadInput, version: number | null): Observable<LeadView> {
    const response = new Subject<LeadView>();
    this.saves.push({ input, version, response });
    return response;
  }
}

@Component({ template: 'Somewhere else' })
class OtherPage {}

const mentor = (changes: Partial<LeadView> = {}): LeadView => ({
  id: 4,
  fullName: 'Mentor Shala',
  email: 'mentor@email.com',
  phone: '+383 45 999 111',
  source: 'referral',
  status: 'lost',
  advisorId: 3,
  advisorName: 'Dardan Berisha',
  createdAt: '2026-04-28T14:20:00Z',
  nextFollowUpAt: null,
  value: 900,
  version: 1,
  priority: 'low',
  isOverdue: false,
  isPossibleDuplicate: false,
  ...changes,
});

describe('LeadDetailPage', () => {
  let api: ControllableApi;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    api = new ControllableApi();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'leads/new', component: LeadDetailPage, canDeactivate: [unsavedChangesGuard] },
            { path: 'leads/:id', component: LeadDetailPage, canDeactivate: [unsavedChangesGuard] },
            { path: 'other', component: OtherPage },
          ],
          withComponentInputBinding(),
        ),
        { provide: LeadManagementApi, useValue: api },
        { provide: CLOCK, useValue: () => new Date('2026-12-04T12:00:00Z') },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  const render = async () => {
    harness.detectChanges();
    await harness.fixture.whenStable();
  };
  const page = () => harness.routeNativeElement!;
  const pageText = () => page().textContent!.replace(/\s+/g, ' ');
  const type = (id: string, value: string) => {
    const input = page().querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const select = (id: string, label: string) => {
    const element = page().querySelector<HTMLSelectElement>(`#${id}`)!;
    element.selectedIndex = [...element.options].findIndex((option) => option.textContent!.trim() === label);
    element.dispatchEvent(new Event('change'));
  };
  const submit = async () => {
    page().querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await render();
  };
  const button = (text: string) => [...page().querySelectorAll('button')].find((element) => element.textContent!.includes(text))!;

  it.each(['won', 'lost'] as const)('prevents %s from returning to New until a reopen has been saved', async (status) => {
    await harness.navigateByUrl('/leads/4', LeadDetailPage);
    api.leadRequests[0].next(mentor({ status }));
    await render();
    const newOption = () => [...page().querySelector<HTMLSelectElement>('#status')!.options]
      .find((option) => option.textContent!.trim() === 'New')!;

    expect(newOption().disabled).toBe(true);
    expect(pageText()).toContain('Closed leads can reopen as In progress');
    select('status', 'In progress');
    await render();
    expect(newOption().disabled).toBe(true); // the stored lead is still closed
    await submit();
    expect(api.saves[0].input.status).toBe('in_progress');
    api.saves[0].response.next(mentor({ status: 'in_progress', version: 2 }));
    await render();
    expect(newOption().disabled).toBe(false);
  });

  it('sends the version it loaded, and shows a 409 conflict with a way to load the latest version', async () => {
    await harness.navigateByUrl('/leads/4', LeadDetailPage);
    api.leadRequests[0].next(mentor());
    await render();

    type('fullName', 'Mentor S.');
    await submit();
    expect(api.saves[0].version).toBe(1);

    api.saves[0].response.error(new ApiError(409, 'The lead was changed by someone else.', 'Lead 4 was saved after you loaded it.'));
    await render();
    expect(pageText()).toContain('The lead was changed by someone else.');

    button('load the latest version').click();
    await render();
    api.leadRequests[1].next(mentor({ fullName: 'Changed elsewhere', version: 2 }));
    await render();

    expect(page().querySelector<HTMLInputElement>('#fullName')!.value).toBe('Changed elsewhere');
    expect(pageText()).not.toContain('The lead was changed by someone else.');
  });

  it('does not redirect or touch the form when a create finishes after the user has left', async () => {
    await harness.navigateByUrl('/leads/new', LeadDetailPage);
    await render();
    type('fullName', 'Drita Hoxha');
    type('email', 'drita@email.com');
    type('phone', '049 111 222');
    select('source', 'Website');
    type('value', '100');
    await submit();
    expect(api.saves).toHaveLength(1);

    // The user leaves while the request is in flight (no "unsaved changes" prompt during a save).
    await harness.navigateByUrl('/other');
    api.saves[0].response.next(mentor({ id: 6, fullName: 'Drita Hoxha' }));
    api.saves[0].response.complete();
    await render();

    expect(TestBed.inject(Router).url).toBe('/other');
    expect(TestBed.inject(ToastService).toasts().map((toast) => toast.title)).toEqual(['Lead created']);
  });

  it('shows the current advisor and an error with retry when the advisor list cannot be loaded', async () => {
    const failing = new Subject<Advisor[]>();
    api.advisors = failing;
    await harness.navigateByUrl('/leads/4', LeadDetailPage);
    api.leadRequests[0].next(mentor());
    failing.error(new ApiError(0, 'Cannot reach the server'));
    await render();

    const advisor = page().querySelector<HTMLSelectElement>('#advisorId')!;
    expect(advisor.selectedOptions[0].textContent!.trim()).toBe('Dardan Berisha'); // not "Unassigned"
    expect(pageText()).toContain('The advisor list could not be loaded.');

    api.advisors = of([{ id: 3, fullName: 'Dardan Berisha' }]);
    button('Try again').click();
    await render();
    expect(pageText()).not.toContain('The advisor list could not be loaded.');
  });

  it('treats an id that is not a positive 32-bit number as not found, without calling the API', async () => {
    for (const id of ['abc', '0', '1.5', '2147483648']) {
      await harness.navigateByUrl(`/leads/${id}`, LeadDetailPage);
      await render();
      expect(pageText()).toContain('Lead not found');
    }
    expect(api.leadRequests).toHaveLength(0);
  });
});
