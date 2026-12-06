/**
 * Navigation state of the links that open the lead dialog from the leads list (a lead, or "New lead"
 * while the list is shown). Closing the dialog can then step back in history to the list (with its
 * filters, page and scroll position) instead of adding a new history entry.
 */
export const FROM_LEADS_LIST = { fromLeadsList: true } as const;

/** Reads the flag from history.state, which any script can write, so it is checked rather than cast. */
export function isFromLeadsList(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'fromLeadsList' in state && state.fromLeadsList === true;
}
