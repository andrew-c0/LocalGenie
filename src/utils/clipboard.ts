/** Puts text on the clipboard. Rejects when the clipboard cannot be written. */
export function copyText(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}
