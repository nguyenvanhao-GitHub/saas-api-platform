import { Router } from '@angular/router';

/** Empty page inside the console, see app.routes.ts. */
export const SWITCHING_ORGANIZATION_URL = '/switching-organization';

/**
 * Opens a page anew, so that it loads the data of the organization the session is in now. The
 * detour must be an empty page: '/' redirects to the dashboard, and going from there to the
 * dashboard would keep the old page and its numbers.
 */
export async function reenter(router: Router, url = router.url): Promise<void> {
  await router.navigateByUrl(SWITCHING_ORGANIZATION_URL, { skipLocationChange: true });
  await router.navigateByUrl(url);
}
