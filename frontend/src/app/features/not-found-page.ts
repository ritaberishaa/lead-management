import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Compass } from 'lucide-angular';
import { EmptyState } from '../shared/ui/empty-state';

@Component({
  selector: 'app-not-found-page',
  imports: [EmptyState, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card">
      <app-empty-state title="Page not found" description="The page you are looking for does not exist or was moved." [icon]="icon">
        <a routerLink="/dashboard" class="btn btn-secondary">Go to overview</a>
      </app-empty-state>
    </div>
  `,
})
export class NotFoundPage {
  protected readonly icon = Compass;
}
