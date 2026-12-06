/**
 * Pure rule for the "Read pages that need JavaScript" setting of `web_fetch`: how the saved value is read.
 * No state and no I/O here.
 */

/** The preference key of the setting. */
export const WEB_FETCH_RENDER_KEY = "web_fetch_render_pages";

/** The setting when nothing valid is saved: on. */
export const DEFAULT_RENDER_PAGES = true;

/**
 * The saved setting as a boolean. Only a stored boolean counts; anything else (missing, text, a number) reads
 * as the default, which is on.
 */
export function parseRenderPages(raw: unknown): boolean {
  return typeof raw === "boolean" ? raw : DEFAULT_RENDER_PAGES;
}
