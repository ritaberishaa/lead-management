import { ActivatedRouteSnapshot, Routes } from '@angular/router';
import { unsavedChangesGuard } from './features/leads/lead-detail-page/unsaved-changes.guard';

/** Feature pages are lazy-loaded: each page's code is downloaded the first time it is opened. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    title: 'Overview',
    loadComponent: () => import('./features/dashboard/dashboard-page').then((m) => m.DashboardPage),
  },
  {
    path: 'leads',
    title: 'Leads',
    loadComponent: () => import('./features/leads/leads-page/leads-page').then((m) => m.LeadsPage),
    children: [
      {
        // /leads/new and /leads/:id open the lead dialog over the list.
        path: ':id',
        title: (route: ActivatedRouteSnapshot) => (route.paramMap.get('id') === 'new' ? 'New lead' : 'Lead'),
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./features/leads/lead-detail-page/lead-detail-page').then((m) => m.LeadDetailPage),
      },
    ],
  },
  {
    path: 'advisors',
    title: 'Advisors',
    loadComponent: () => import('./features/advisors/advisors-page').then((m) => m.AdvisorsPage),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () => import('./features/not-found-page').then((m) => m.NotFoundPage),
  },
];
