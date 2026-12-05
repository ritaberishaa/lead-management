import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CloudOff, LucideAngularModule, RefreshCw, TriangleAlert } from 'lucide-angular';
import { ApiError } from '../../core/data/api-error';

@Component({
  selector: 'app-error-state',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center justify-center px-6 py-14 text-center', role: 'alert' },
  template: `
    <span class="mb-3 inline-flex size-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
      <lucide-icon [img]="error().isUnreachable ? icons.offline : icons.alert" [size]="20" />
    </span>
    <p class="text-[14px] font-medium text-zinc-900">{{ heading() }}</p>
    <p class="mt-1 max-w-md text-[13px] text-zinc-500">{{ explanation() }}</p>
    @if (error().isUnreachable) {
      <p class="mt-3 max-w-md rounded-md bg-zinc-50 px-3 py-2 text-left text-[12px] text-zinc-600 ring-1 ring-zinc-200">
        Start the backend with <code class="font-mono text-zinc-800">dotnet run --project backend/LeadManagement.Api</code>,
        or run the frontend on its own with <code class="font-mono text-zinc-800">npm run start:mock</code>.
      </p>
    }
    <button type="button" class="btn btn-secondary mt-4" (click)="retry.emit()">
      <lucide-icon [img]="icons.retry" [size]="14" />
      Try again
    </button>
  `,
})
export class ErrorState {
  readonly error = input.required<ApiError>();
  readonly context = input('data');
  readonly retry = output<void>();

  protected readonly icons = { alert: TriangleAlert, offline: CloudOff, retry: RefreshCw };

  protected readonly heading = computed(() =>
    this.error().isUnreachable ? 'Can’t reach the Lead Management API' : `Couldn’t load ${this.context()}`,
  );

  protected readonly explanation = computed(() =>
    this.error().isUnreachable
      ? 'The server did not respond. Check that it is running, then try again.'
      : (this.error().detail ?? this.error().title),
  );
}
