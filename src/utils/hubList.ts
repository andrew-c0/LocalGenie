/**
 * Shared rules of the Playground's hub lists (a list read from a service on the internet, then searched and paged in
 * the browser). Pure: the stores, the browse hooks and the detail pages read it.
 */

/** Rows shown per page of a hub list; "Load more" adds one page. Each list names its own constant from this default. */
export const HUB_PAGE_SIZE = 30;

/** Where a detail page stands: its list is loading, failed to read, has no such item, or the page is ready. */
export type HubDetailStatus = "loading" | "error" | "notFound" | "ready";

/**
 * The page's status: ready once the item is in the list; an error while the list failed to read; loading until the
 * list has been read once; not found when the list was read and has no such item.
 */
export function hubDetailStatusOf(input: {
  hasItem: boolean;
  error: string | null;
  isListRead: boolean;
}): HubDetailStatus {
  if (input.hasItem) return "ready";
  if (input.error !== null) return "error";
  return input.isListRead ? "notFound" : "loading";
}
