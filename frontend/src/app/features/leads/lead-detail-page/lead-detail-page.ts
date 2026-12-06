import { CurrencyPipe, DatePipe, Location, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, combineLatest, finalize, of, startWith, switchMap } from 'rxjs';
import { CircleAlert, LoaderCircle, LucideAngularModule, SearchX, X } from 'lucide-angular';
import { ApiError } from '../../../core/data/api-error';
import { CLOCK } from '../../../core/data/clock';
import { LeadChanges } from '../../../core/data/lead-changes';
import { AdvisorDirectory } from '../../../core/data/advisor-directory';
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
  LeadSource,
  LeadStatus,
  LeadView,
} from '../../../core/models/lead.model';
import { ConfirmService } from '../../../core/notifications/confirm.service';
import { ToastService } from '../../../core/notifications/toast.service';
import { EmptyState } from '../../../shared/ui/empty-state';
import { ErrorState } from '../../../shared/ui/error-state';
import { FlagBadge } from '../../../shared/ui/flag-badge';
import { PriorityIndicator } from '../../../shared/ui/priority-indicator';
import { Select, SelectOption } from '../../../shared/ui/select';
import { StatusBadge } from '../../../shared/ui/status-badge';
import { Toasts } from '../../../shared/ui/toasts';
import { formatRelativeTime } from '../../../shared/utils/format';
import { isFromLeadsList } from '../lead-dialog-navigation';
import { LeadForm, applyServerErrors, createLeadForm, errorMessage, toFormValue, toLeadInput } from '../lead-form';
import { DISCARD_CHANGES_QUESTION, HasUnsavedChanges } from './unsaved-changes.guard';

const PRIORITY_EXPLANATIONS: Readonly<Record<LeadPriority, string>> = {
  high: 'Value of €5,000 or more on an open lead.',
  medium: 'Value of €1,000 or more. High priority applies to open leads only.',
  low: 'Value under €1,000.',
};

/**
 * Details and edit dialog for /leads/:id, and the create dialog for /leads/new. A child route of the
 * leads list, which stays visible (and keeps its filters) behind the modal.
 */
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
    PriorityIndicator,
    ReactiveFormsModule,
    RouterLink,
    Select,
    StatusBadge,
    Toasts,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lead-detail-page.html',
})
export class LeadDetailPage implements HasUnsavedChanges {
  private readonly api = inject(LeadManagementApi);
  private readonly advisorDirectory = inject(AdvisorDirectory);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly toasts = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly leadChanges = inject(LeadChanges);
  private readonly now = inject(CLOCK);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** The ":id" route parameter (bound by withComponentInputBinding): a lead id, or "new". */
  readonly id = input.required<string>();

  protected readonly icons = { spinner: LoaderCircle, alert: CircleAlert, notFound: SearchX, close: X };
  protected readonly sourceLabels = LEAD_SOURCE_LABELS;
  protected readonly sourceOptions: readonly SelectOption<LeadSource>[] = LEAD_SOURCES.map((source) => ({
    value: source,
    label: LEAD_SOURCE_LABELS[source],
  }));
  protected readonly priorityExplanations = PRIORITY_EXPLANATIONS;
  protected readonly constraints = LEAD_CONSTRAINTS;

  protected readonly form: LeadForm = createLeadForm(inject(NonNullableFormBuilder));
  private readonly emptyFormValue = this.form.getRawValue();

  protected readonly isNew = computed(() => this.id() === 'new');
  protected readonly loadState = signal<LoadState<LeadView | null>>({ status: 'loading' });
  /** The lead as last returned by the server: the source of the computed fields shown in "Insights". */
  protected readonly lead = signal<LeadView | null>(null);
  protected readonly canSelectNewStatus = computed(() => {
    const saved = this.lead();
    return saved === null || canTransitionLeadStatus(saved.status, 'new');
  });
  /** A closed (won or lost) lead can reopen as In progress, but not return to New. */
  protected readonly statusOptions = computed<SelectOption<LeadStatus>[]>(() =>
    LEAD_STATUSES.map((status) => ({
      value: status,
      label: LEAD_STATUS_LABELS[status],
      disabled: status === 'new' && !this.canSelectNewStatus(),
    })),
  );
  protected readonly saving = signal(false);
  protected readonly saveError = signal<ApiError | null>(null);

  private readonly reloadAdvisors$ = new Subject<void>();
  protected readonly advisorsState = toSignal(
    this.reloadAdvisors$.pipe(
      startWith(undefined),
      switchMap(() => toLoadState(this.advisorDirectory.advisors())),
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
  protected readonly advisorSelectOptions = computed<SelectOption<number | null>[]>(() => [
    { value: null, label: 'Unassigned' },
    ...this.advisorOptions().map((advisor) => ({ value: advisor.id, label: advisor.fullName })),
  ]);

  private readonly reload$ = new Subject<void>();
  /** Set when the user leaves; a save still in flight must not touch the form or navigate. */
  private destroyed = false;
  /** Set on close, so a double click (or Escape plus a click) leaves only once. */
  private closing = false;
  /** Whether the current click started on the backdrop, so dragging out of a field does not close. */
  private pressedOnBackdrop = false;

  constructor() {
    // The element that had focus before the dialog opened, e.g. the row link in the list.
    let returnFocusTo: Element | null = null;
    afterNextRender(() => {
      returnFocusTo = document.activeElement;
      this.dialog().nativeElement.showModal();
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      // The router has already removed the dialog, so the browser does not restore focus itself.
      if (returnFocusTo instanceof HTMLElement && returnFocusTo.isConnected) {
        returnFocusTo.focus();
      }
    });

    combineLatest([toObservable(this.id), this.reload$.pipe(startWith(undefined))])
      .pipe(
        switchMap(([id]) => {
          if (id === 'new') {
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
        this.leadChanges.notifySaved(saved); // the list behind the dialog refreshes
        if (this.destroyed) {
          return;
        }
        // Saved: the dialog closes and the toast stays on the list. Nothing is unsaved any more, so
        // closing does not ask.
        this.lead.set(saved);
        this.form.reset(toFormValue(saved));
        void this.close();
      },
      error: (error: unknown) => {
        const apiError = ApiError.from(error);
        if (this.destroyed) {
          this.toasts.error('The lead could not be saved', apiError.detail ?? apiError.title);
        } else if (apiError.isValidationError && applyServerErrors(this.form, apiError)) {
          this.toasts.error('Please check the highlighted fields');
          this.focusFirstInvalidField();
        } else if (apiError.isConflict) {
          this.saveError.set(apiError);
          void this.offerLatestVersion();
        } else {
          this.saveError.set(apiError);
          this.toasts.error('The lead could not be saved', apiError.detail ?? apiError.title);
        }
      },
    });
  }

  /**
   * Leaves the dialog: back to the list it was opened from (keeping its filters, page and scroll
   * position), or to the list when the dialog was opened directly. Asks first about unsaved changes.
   */
  protected async close(): Promise<void> {
    if (this.closing) {
      return;
    }
    if (this.hasUnsavedChanges()) {
      if (!(await this.confirm.ask(DISCARD_CHANGES_QUESTION))) {
        return;
      }
      const saved = this.lead();
      this.form.reset(saved ? toFormValue(saved) : this.emptyFormValue); // answered: the guard must not ask again
    }
    this.closing = true;
    if (isFromLeadsList(history.state)) {
      this.location.back();
    } else {
      // Opened from another page or a link: the list takes the dialog's place in history, so Back
      // goes to the page before it instead of opening the dialog again.
      void this.router.navigate(['/leads'], { queryParamsHandling: 'preserve', replaceUrl: true });
    }
  }

  /** Escape, or another close request (such as the Android back gesture): close the usual way. */
  protected onCloseRequest(event: Event): void {
    event.preventDefault();
    void this.close();
  }

  /**
   * A press on the <dialog> element itself is on its backdrop (the content covers the rest). While a
   * dropdown list is open, that press only closes the list, as it does outside a dialog.
   */
  protected onDialogPointerDown(event: PointerEvent): void {
    const dialog = this.dialog().nativeElement;
    this.pressedOnBackdrop = event.target === dialog && !dialog.querySelector('[role="combobox"][aria-expanded="true"]');
  }

  /** A click on the <dialog> element itself is a click on its backdrop: the content covers the rest. */
  protected onDialogClick(event: MouseEvent): void {
    if (this.pressedOnBackdrop && event.target === event.currentTarget) {
      void this.close();
    }
  }

  /**
   * The browser may close a modal dialog without asking (a repeated close request cannot always be
   * cancelled). Show it again and leave the usual way, which asks about unsaved changes.
   */
  protected onClosedByBrowser(): void {
    if (!this.destroyed && !this.closing) {
      this.dialog().nativeElement.showModal();
      void this.close();
    }
  }

  protected retry(): void {
    this.reload$.next();
  }

  /** After a 409: explain what happened in a modal and offer to load the version that is saved now. */
  private async offerLatestVersion(): Promise<void> {
    const load = await this.confirm.ask({
      title: 'The lead was changed by someone else',
      message: 'It was saved after you opened it, so your changes were not saved. Load the latest version to see what changed; your edits are then discarded.',
      confirmLabel: 'Load latest version',
      cancelLabel: 'Keep my changes',
      tone: 'default',
    });
    if (load && !this.destroyed) {
      this.loadLatestVersion();
    }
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
