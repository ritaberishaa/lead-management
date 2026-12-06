import { ViewportScroller } from '@angular/common';
import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { NavigationEnd, Router, Scroll } from '@angular/router';

/** "/leads/7?status=won" -> ["leads", "7"] */
function pathSegments(url: string): string[] {
  return url.split(/[?#]/)[0].split('/').filter(Boolean);
}

/**
 * True when a navigation only opens, changes or closes the lead dialog: the list under it must keep
 * its scroll position.
 */
export function onlyTheLeadDialogChanged(previousUrl: string, nextUrl: string): boolean {
  const [previousPage, previousLead] = pathSegments(previousUrl);
  const [nextPage, nextLead] = pathSegments(nextUrl);
  return previousPage === 'leads' && nextPage === 'leads' && (previousLead !== undefined || nextLead !== undefined);
}

/**
 * The router's in-memory scrolling ('enabled'), except that opening or closing the lead dialog leaves
 * the page behind it where it is. Back and forward restore the saved position; any other navigation
 * starts at the top. Requires withInMemoryScrolling({ scrollPositionRestoration: 'disabled' }), which
 * still emits the Scroll events.
 */
export function provideScrollBehavior(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const router = inject(Router);
    const scroller = inject(ViewportScroller);
    let currentUrl = router.url;

    router.events.subscribe((event) => {
      if (!(event instanceof Scroll) || !(event.routerEvent instanceof NavigationEnd)) {
        return;
      }
      const previousUrl = currentUrl;
      currentUrl = event.routerEvent.urlAfterRedirects;
      if (event.position) {
        scroller.scrollToPosition(event.position);
      } else if (!onlyTheLeadDialogChanged(previousUrl, currentUrl)) {
        scroller.scrollToPosition([0, 0]);
      }
    });
  });
}
