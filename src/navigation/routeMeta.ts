import type { ReactElement } from "react";
import type { RuntimeNeed } from "../utils/runtimeGuards";

// The shape of one route's metadata: its id, path, label, icon, landing description and breadcrumb options.

export interface RouteMeta {
  /** Stable key for lookups (`childrenOf`, `routeById`) and for the landing's facts. */
  id: string;
  /** Absolute path pattern; a `:name` segment is a parameter. */
  path: string;
  /** Label in the sidebar, on landing cards and in breadcrumbs. */
  title: string;
  icon: ReactElement;
  /** One line shown on a landing card. */
  description: string;
  /** The runtime the area needs. The sidebar item is locked while it is missing. */
  needs?: RuntimeNeed;
  /**
   * The breadcrumb shows `title` instead of the decoded parameter. For an item whose parameter is an
   * opaque id: the page names the item with `useBreadcrumbLabel` once it loads, so the id never shows.
   */
  titleCrumb?: boolean;
  /**
   * The query string the parent crumb links to, for a page opened from a list that keeps its view in the URL
   * (a Hugging Face OCR model opens back on the Hugging Face view of the Playground models page).
   */
  parentQuery?: string;
  /** Sub-pages of this route. A section's children are the cards on its landing. */
  children?: RouteMeta[];
}
