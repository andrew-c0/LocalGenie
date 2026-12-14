/**
 * The address of the Hugging Face page with a search filled in and run, or null when the text is blank.
 * `basePath` is the page's route path.
 */
export function hubSearchUrlOf(basePath: string, query: string): string | null {
  const text = query.trim();
  return text ? `${basePath}?search=${encodeURIComponent(text)}` : null;
}
