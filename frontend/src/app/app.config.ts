import { ApplicationConfig, Injectable, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import {
  RouterStateSnapshot,
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withRouterConfig,
} from '@angular/router';
import { routes } from './app.routes';
import { provideScrollBehavior } from './core/navigation/scroll-behavior';
import { provideLeadManagementApi } from './core/data/provide-lead-management-api';

/** Browser tab titles like "Leads · Leadline". */
@Injectable()
class AppTitleStrategy extends TitleStrategy {
  constructor(private readonly title: Title) {
    super();
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const pageTitle = this.buildTitle(snapshot);
    this.title.setTitle(pageTitle ? `${pageTitle} · Leadline` : 'Leadline');
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(), // route params arrive as component inputs (e.g. id)
      withInMemoryScrolling({ scrollPositionRestoration: 'disabled' }), // see provideScrollBehavior
      // When "unsaved changes" stops a back/forward navigation, step the browser history back to
      // where it was (the default only rewrites the URL, leaving history out of step).
      withRouterConfig({ canceledNavigationResolution: 'computed' }),
    ),
    provideScrollBehavior(),
    provideHttpClient(withFetch()),
    provideLeadManagementApi(),
    { provide: TitleStrategy, useClass: AppTitleStrategy },
  ],
};
