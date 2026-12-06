import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { LucideAngularModule, Plus } from 'lucide-angular';
import { environment } from '../../environments/environment';
import { FROM_LEADS_LIST } from '../features/leads/lead-dialog-navigation';
import { ConfirmDialog } from '../shared/ui/confirm-dialog';
import { Toasts } from '../shared/ui/toasts';

interface NavItem {
  readonly label: string;
  readonly path: string;
}

/**
 * App frame: one slim top bar with the navigation and the "New lead" button, on every screen size,
 * so the content gets the full width.
 */
@Component({
  selector: 'app-shell',
  imports: [ConfirmDialog, LucideAngularModule, RouterLink, RouterLinkActive, RouterOutlet, Toasts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly navItems: readonly NavItem[] = [
    { label: 'Overview', path: '/dashboard' },
    { label: 'Leads', path: '/leads' },
    { label: 'Advisors', path: '/advisors' },
  ];
  protected readonly plusIcon = Plus;
  protected readonly isMockMode = environment.dataSource === 'mock';

  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /**
   * "New lead" on the leads list is opened from the list, like a lead: closing the dialog then steps
   * back to it, so the browser's Back button does not open the closed dialog again.
   */
  protected readonly newLeadState = computed(() => (this.url().split(/[?#]/)[0] === '/leads' ? FROM_LEADS_LIST : undefined));

  /**
   * "Skip to content" moves keyboard focus to the page content. The plain href="#main" would
   * resolve against <base href="/"> and load "/#main" (the dashboard), losing the current page.
   */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
