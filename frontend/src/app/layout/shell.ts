import { ChangeDetectionStrategy, Component, ElementRef, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BriefcaseBusiness, LayoutDashboard, LucideAngularModule, Plus, Users } from 'lucide-angular';
import { environment } from '../../environments/environment';
import { Toasts } from '../shared/ui/toasts';

interface NavItem {
  readonly label: string;
  readonly path: string;
  readonly icon: typeof LayoutDashboard;
}

/**
 * App frame. Desktop: fixed sidebar (icon rail on tablets). Mobile: compact top bar plus a
 * bottom tab bar within thumb reach, instead of a shrunken desktop sidebar.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideAngularModule, Toasts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly navItems: readonly NavItem[] = [
    { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
    { label: 'Leads', path: '/leads', icon: Users },
    { label: 'Advisors', path: '/advisors', icon: BriefcaseBusiness },
  ];
  protected readonly plusIcon = Plus;
  protected readonly isMockMode = environment.dataSource === 'mock';

  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  /**
   * "Skip to content" moves keyboard focus to the page content. The plain href="#main" would
   * resolve against <base href="/"> and load "/#main" (the dashboard), losing the current page.
   */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
