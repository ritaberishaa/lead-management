import { CurrencyPipe, DatePipe, Location, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, combineLatest, finalize, of, startWith, switchMap } from 'rxjs';
import { ChevronRight, CircleAlert, CircleCheck, LoaderCircle, LucideAngularModule, SearchX } from 'lucide-angular';
import { ApiError } from '../../../core/data/api-error';
import { CLOCK } from '../../../core/data/clock';
import { LeadManagementApi } from '../../../core/data/lead-management-api';
import { LOADING, LoadState, toLoadState } from '../../../core/data/load-state';
import { LEAD_CONSTRAINTS, MAX_INT32 } from '../../../core/business/lead-validation';
import { canTransitionLeadStatus } from '../../../core/business/lead-rules';
import { Advisor } from '../../../core/models/advisor.model';
import {
  LEAD_SOURCES,
  LEAD_SOURCE_LABELS,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  LeadPriority,
  LeadView,
} from '../../../core/models/lead.model';
import { ToastService } from '../../../core/notifications/toast.service';
import { EmptyState } from '../../../shared/ui/empty-state';
import { ErrorState } from '../../../shared/ui/error-state';
import { FlagBadge } from '../../../shared/ui/flag-badge';
import { PageHeader } from '../../../shared/ui/page-header';
import { PriorityIndicator } from '../../../shared/ui/priority-indicator';
import { StatusBadge } from '../../../shared/ui/status-badge';
import { formatRelativeTime } from '../../../shared/utils/format';
import { LeadForm, applyServerErrors, createLeadForm, errorMessage, toFormValue, toLeadInput } from '../lead-form';
import { HasUnsavedChanges } from './unsaved-changes.guard';

const PRIORITY_EXPLANATIONS: Readonly<Record<LeadPriority, string>> = {
  high: 'Value of €5,000 or more on an open lead.',
  medium: 'Value of €1,000 or more. High priority applies to open leads only.',
  low: 'Value under €1,000.',
};

/**
 * Angular numbers in-app navigations in history.state; 1 (or no number) means this page was opened
 * directly. The state is checked rather than cast, because any script can write to history.state.
 */
function navigationIdOf(state: unknown): number {
  return typeof state === 'object' && state !== null && 'navigationId' in state && typeof state.navigationId === 'number'
    ? state.navigationId
    : 1;
}

/** Details and edit page for /leads/:id, and the create page for /leads/new. */
@Component({
  selector: 'app-lead-detail-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    EmptyState,
    ErrorState,
    FlagBadge,
    LucideAngularModule,
    NgTemplateOutlet,
    PageHeader,
    PriorityIndicator,
    ReactiveFormsModule,
    RouterLink,
    StatusBadge,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lead-detail-page.html',
})
export class LeadDetailPage implements HasUnsavedChanges {
  private readonly api = inject(LeadManagementApi);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly toasts = inject(ToastService);
  private readonly now = inject(CLOCK);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The ":id" route parameter (bound by withComponentInputBinding); undefined on /leads/new. */
  readonly id = input<string>();

  protected readonly icons = { chevron: ChevronRight, spinner: LoaderCircle, ok: CircleCheck, alert: CircleAlert, notFound: SearchX };
  protected readonly statuses = LEAD_STATUSES;
  protected readonly sources = LEAD_SOURCES;
  protected readonly statusLabels = LEAD_STATUS_LABELS;
  protected readonly sourceLabels = LEAD_SOURCE_LABELS;
  protected readonly priorityExplanations = PRIORITY_EXPLANATIONS;
  protected readonly constraints = LEAD_CONSTRAINTS;

  protected readonly form: LeadForm = createLeadForm(inject(NonNullableFormBuilder));
  private readonly emptyFormValue = this.form.getRawValue();

  protected readonly isNew = computed(() => this.id() === undefined);
  protected readonly loadState = signal<LoadState<LeadView | null>>({ status: 'loading' });
  /** The lead as last returned by the server: the source of the computed fields shown in "Insights". */
  protected readonly lead = signal<LeadView | null>(null);
  protected readonly canSelectNewStatus = computed(() => {
    const saved = this.lead();
    return saved === null || canTransitionLeadStatus(saved.status, 'new');
  });
  protected readonly saving = signal(false);
  protected readonly saveError = signal<ApiError | null>(null);

  private readonly reloadAdvisors$ = new Subject<void>();
  protected readonly advisorsState = toSignal(
    this.reloadAdvisors$.pipe(
      startWith(undefined),
      switchMap(() => toLoadState(this.api.getAdvisors())),
    ),
    { initialValue: LOADING },
  );
  /**
   * Options for the advisor select. The lead's current advisor is always included, even when the
   * list failed to load, so the form never shows a wrong assignment ("Unassigned") for it.
   */
  protected readonly advisorOptions = computed<Advisor[]>(() => {
    const state = this.advisorsState();
    const advisors = state.status === 'loaded' ? state.data : [];
    const lead = this.lead();
    if (lead?.advisorId != null && !advisors.some((advisor) => advisor.id === lead.advisorId)) {
      return [...advisors, { id: lead.advisorId, fullName: lead.advisorName ?? `Advisor ${lead.advisorId}` }];
    }
    return advisors;
  });

  private readonly reload$ = new Subject<void>();
  /** Set when the user leaves the page; a save still in flight must not touch the form or navigate. */
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));

    combineLatest([toObservable(this.id), this.reload$.pipe(startWith(undefined))])
      .pipe(
        switchMap(([id]) => {
          if (id === undefined) {
            return of<LoadState<LeadView | null>>({ status: 'loaded', data: null }); // create mode
          }
          const leadId = Number(id);
          if (!Number.isInteger(leadId) || leadId <= 0 || leadId > MAX_INT32) {
            return of<LoadState<LeadView | null>>({ status: 'error', error: new ApiError(404, 'Lead not found.') });
          }
          return toLoadState<LeadView | null>(this.api.getLead(leadId));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.loadState.set(state);
        if (state.status === 'loaded') {
          this.lead.set(state.data);
          this.form.reset(state.data ? toFormValue(state.data) : this.emptyFormValue);
        }
      });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saving();
  }

  protected save(): void {
    if (this.saving()) {
      return; // a request is already in flight: ignore double clicks / repeated Enter
    }
    this.saveError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalidField();
      return;
    }

    const existing = this.lead();
    const input = toLeadInput(this.form.getRawValue(), existing?.nextFollowUpAt ?? null);
    const request$ = existing === null ? this.api.createLead(input) : this.api.updateLead(existing.id, input, existing.version);

    // The request is not cancelled when the user navigates away: the server may already have saved
    // it. Instead, a result that arrives after leaving only shows a toast.
    this.saving.set(true);
    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (saved) => {
        const created = existing === null;
        this.toasts.success(created ? 'Lead created' : 'Lead saved', created
          ? `${saved.fullName} was added to your leads.`
          : `Changes to ${saved.fullName} were saved.`);
        if (this.destroyed) {
          return;
        }
        // The response carries the new version and freshly computed priority, isOverdue and isPossibleDuplicate.
        this.lead.set(saved);
        this.form.reset(toFormValue(saved));
        if (created) {
          void this.router.navigate(['/leads', saved.id], { replaceUrl: true });
        }
      },
      error: (error: unknown) => {
        const apiError = ApiError.from(error);
        if (this.destroyed) {
          this.toasts.error('The lead could not be saved', apiError.detail ?? apiError.title);
        } else if (apiError.isValidationError && applyServerErrors(this.form, apiError)) {
          this.toasts.error('Please check the highlighted fields');
          this.focusFirstInvalidField();
        } else {
          this.saveError.set(apiError);
          this.toasts.error('The lead could not be saved', apiError.detail ?? apiError.title);
        }
      },
    });
  }

  /** Discards edits and returns to where the user came from (the list keeps its filters). */
  protected cancel(): void {
    const saved = this.lead();
    this.form.reset(saved ? toFormValue(saved) : this.emptyFormValue);
    if (navigationIdOf(history.state) > 1) {
      this.location.back();
    } else {
      void this.router.navigate(['/leads']);
    }
  }

  protected retry(): void {
    this.reload$.next();
  }

  /** After a 409: drop the local edits and show what is saved now. */
  protected loadLatestVersion(): void {
    this.saveError.set(null);
    this.form.markAsPristine();
    this.reload$.next();
  }

  protected retryAdvisors(): void {
    this.reloadAdvisors$.next();
  }

  protected clearFollowUp(): void {
    this.form.controls.nextFollowUpAt.setValue('');
    this.form.controls.nextFollowUpAt.markAsDirty();
  }

  /** Message for a field, shown once the user has left it (or tried to submit). */
  protected fieldError(name: keyof LeadForm['controls'], label: string): string | null {
    const control = this.form.controls[name];
    return control.invalid && control.touched ? errorMessage(label, control.errors) : null;
  }

  protected relative(iso: string): string {
    return formatRelativeTime(iso, this.now());
  }

  private focusFirstInvalidField(): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }
}
