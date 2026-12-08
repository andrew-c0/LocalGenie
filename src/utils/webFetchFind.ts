/** The `find` argument of `web_fetch`: the term whose matching passages the result holds, instead of a sequential read. */
export const FIND_ARGUMENT = "find";

/**
 * The trimmed `find` term of a call's arguments, or null when there is none or it is blank. A call with a find term
 * returns matching passages only, so it is not a read of the page's text from a point.
 */
export function findTermOf(args: Record<string, unknown> | null): string | null {
  const find = args?.[FIND_ARGUMENT];
  if (typeof find !== "string") return null;
  const term = find.trim();
  return term === "" ? null : term;
}
