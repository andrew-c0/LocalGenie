/**
 * Pure rules for the shared pick list of the composer popups (the tools and the skills): the search over the items,
 * their groups, and the count in use. No state and no I/O here.
 */

/** A glyph on a row that says what the pick does: its approval, or the kind of risk it carries. Each has a tooltip. */
export type PickMarkKind = "approval" | "write" | "network" | "external" | "private";

export interface PickMark {
  kind: PickMarkKind;
  /** The tooltip and accessible name of the glyph. */
  text: string;
}

/** One row of a pick list. */
export interface PickItem {
  id: string;
  name: string;
  /** One line under the name. Null when there is nothing to add. */
  description: string | null;
  /** The heading the pick sits under, such as a tool kind or an MCP server. Null for a pick without one. */
  group: string | null;
  /** Used here: the checkbox is on. Only an available pick can be checked. */
  checked: boolean;
  /** Can be picked now. An unavailable pick is listed last, with its reason. */
  available: boolean;
  /** Why the pick cannot be picked. Shown in place of the description when it is unavailable. */
  reason: string | null;
  marks: PickMark[];
}

/** A heading and the items under it. A group with no heading is shown without one. */
export interface PickGroup {
  title: string | null;
  items: PickItem[];
}

/** The heading of the last group: the items that cannot be picked now. */
export const UNAVAILABLE_GROUP_TITLE = "Unavailable";

/**
 * The items whose name, description and group contain every word of the query, without case. An empty query keeps
 * every pick, in the order given.
 */
export function filterPickItems(items: readonly PickItem[], query: string): PickItem[] {
  const words = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
  if (words.length === 0) return [...items];
  return items.filter((pick) => {
    const text = [pick.name, pick.description ?? "", pick.group ?? ""].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/**
 * The items in groups, the groups in the order they first appear. Items that cannot be picked go to a last group
 * under UNAVAILABLE_GROUP_TITLE. A group with no items is left out.
 */
export function groupPickItems(items: readonly PickItem[]): PickGroup[] {
  const byTitle = new Map<string | null, PickItem[]>();
  const unavailable: PickItem[] = [];
  for (const pick of items) {
    if (!pick.available) {
      unavailable.push(pick);
      continue;
    }
    const bucket = byTitle.get(pick.group);
    if (bucket) {
      bucket.push(pick);
    } else {
      byTitle.set(pick.group, [pick]);
    }
  }
  const groups: PickGroup[] = [...byTitle].map(([title, groupItems]) => ({
    title,
    items: groupItems,
  }));
  if (unavailable.length > 0) {
    groups.push({ title: UNAVAILABLE_GROUP_TITLE, items: unavailable });
  }
  return groups;
}

/** How many items are picked (their checkbox is on). */
export function countInUse(items: readonly PickItem[]): number {
  return items.filter((pick) => pick.checked).length;
}
