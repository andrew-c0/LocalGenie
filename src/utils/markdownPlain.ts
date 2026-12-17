/**
 * Markdown as plain text, on one line, for places that show a preview (an Overview card, a title). Headings, lists,
 * quotes, tables, links, images, code and emphasis lose their markup and keep their words. Markers cut off by a
 * truncation (an open `**`, a link whose URL is cut) are dropped too. Snake_case and arithmetic such as 2*3 stay as
 * they are: emphasis needs a marker that touches the text on its inside and a word boundary on its outside.
 *
 * Line-based rules (headings, lists, quotes, tables) work when the text still has its line breaks. Previews arrive
 * flattened to one line, so there only the markers at the start of the text are removed.
 */

const RESERVED = "\uE000";
const TOKEN = /\uE000(\d+)\uE000/g;

/**
 * Spans kept whole while the other rules run (inline code, bare URLs). Each match is swapped for a numbered token and
 * its text is kept in `spans`, one list for every kind, so one restore puts them all back.
 */
function protect(
  text: string,
  pattern: RegExp,
  spans: string[],
  toSpanText: (match: string) => string,
): string {
  return text.replace(pattern, (match) => {
    spans.push(toSpanText(match));
    return `${RESERVED}${spans.length - 1}${RESERVED}`;
  });
}

function restore(text: string, spans: readonly string[]): string {
  return text.replace(TOKEN, (_, index: string) => spans[Number(index)] ?? "");
}

/** Block markers, line by line: rules, table separators, headings, quotes and list bullets go; table rows become cells. */
function stripBlockMarkers(input: string): string {
  let text = input;
  // Block markers, line by line. Horizontal rules and table separators go; headings, quotes and list bullets go;
  // a table row becomes its cells joined with a dot.
  text = text.replace(
    /^[ \t]*\|?[ \t]*:?-{3,}:?(?:[ \t]*\|[ \t]*:?-{3,}:?)*[ \t]*\|?[ \t]*$/gm,
    "",
  );
  text = text.replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, "");
  text = text.replace(/^[ \t]*#{1,6}[ \t]+/gm, "");
  text = text.replace(/^[ \t]*(?:>[ \t]?)+/gm, "");
  text = text.replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm, "");
  text = text.replace(/^[ \t]*\|(.*)$/gm, (_, row: string) =>
    row
      .replace(/\|[ \t]*$/, "")
      .split("|")
      .map((cell) => cell.trim())
      .filter((cell) => cell !== "")
      .join(" · "),
  );
  return text;
}

/** Emphasis and the markers a truncation left behind. A marker touches the text inside it and stands on a word boundary outside. */
function stripEmphasis(input: string): string {
  let text = input;
  // Emphasis: the marker touches the text inside it, and stands on a word boundary outside.
  text = text.replace(/(?<![\w*\\])\*\*(?=\S)([^\n]*?\S)\*\*(?![\w*])/g, "$1");
  text = text.replace(/(?<![\w_\\])__(?=\S)([^\n]*?\S)__(?![\w_])/g, "$1");
  text = text.replace(/(?<![\w*\\])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, "$1");
  text = text.replace(/(?<![\w\\])_(?=\S)([^_\n]*?\S)_(?!\w)/g, "$1");
  text = text.replace(/(?<![\w\\])~~(?=\S)([^\n]*?\S)~~(?!\w)/g, "$1");

  // Markers left without a partner, usually from a truncated preview: an opening one before text, a closing one after it.
  text = text.replace(/(^|\s|[([{"'])(?:\*\*|__|~~|\*|_)(?=[^\s*_~])/g, "$1");
  text = text.replace(/(?<=\S)(?:\*\*|__|~~)(?=\s|$|[.,;:!?)\]])/g, "");
  text = text.replace(/(^|\s)(?:\*\*|__|~~)(?=\s|$)/g, "$1");
  return text;
}

/** Markdown as one line of plain text. Returns an empty string for blank input. */
export function plainTextOf(markdown: string): string {
  // The reserved character marks the protected spans, so any copy in the input is dropped.
  let text = markdown.split(RESERVED).join("").replace(/\r\n?/g, "\n");

  // Fences: a line that is only a fence goes, and a fence run inside a flattened line goes too.
  text = text.replace(/^[ \t]*(?:`{3,}|~{3,})[ \t]*[\w+.#-]*[ \t]*$/gm, "");
  text = text.replace(/`{3,}|~{3,}/g, "");

  // Inline code keeps its words and is not touched by the rules below. A stray backtick (cut off) goes.
  const spans: string[] = [];
  text = protect(text, /`+([^`\n]+?)`+/g, spans, (match) => match.replace(/^`+|`+$/g, "").trim());
  text = text.replace(/`/g, "");

  // Autolinks lose their brackets. Bare URLs are kept whole, so their underscores and stars are not read as emphasis.
  text = text.replace(/<(https?:\/\/[^\s<>]+)>/g, "$1");
  text = protect(text, /https?:\/\/[^\s<>()\]]+/g, spans, (match) => match);

  // Images and links keep their text. A link cut off before its closing parenthesis keeps its text too.
  text = text.replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, "$1");
  text = text.replace(/!?\[([^\]\n]*)\]\([^)\n]*$/gm, "$1");

  text = stripBlockMarkers(text);
  text = stripEmphasis(text);

  // Backslash escapes show the character they escape.
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1");

  text = restore(text, spans);
  return text.replace(/\s+/g, " ").trim();
}
