/** Theme colours and the font, as CSS values, for an exported image. */
export interface ImagePalette {
  text: string;
  muted: string;
  rule: string;
  brand: string;
  neutral: string;
  /** A figure that got better, and one that got worse. Always shown with a word or arrow too. */
  good: string;
  bad: string;
  font: string;
}

/** An SVG document as markup, with its size. */
export interface SvgImage {
  markup: string;
  width: number;
  height: number;
}

export const PAD = 16;
export const NAME_WIDTH = 260;
export const CELL_PAD = 12;
/** Longest model name drawn in an image; longer names are cut with an ellipsis. */
export const NAME_CHARS = 32;

/** The theme's colours and font, read from an element inside the app so the image matches the screen. */
export function readImagePalette(source: Element): ImagePalette {
  const style = getComputedStyle(source);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    text: read("--colorNeutralForeground1", "#242424"),
    muted: read("--colorNeutralForeground2", "#616161"),
    rule: read("--colorNeutralStroke2", "#e0e0e0"),
    brand: read("--colorBrandBackground", "#0f6cbd"),
    neutral: read("--colorNeutralForeground3", "#8a8a8a"),
    good: read("--colorPaletteGreenForeground1", "#0e700e"),
    bad: read("--colorPaletteRedForeground1", "#b10e1c"),
    font: read("--fontFamilyBase", "Segoe UI, sans-serif"),
  };
}

/** Escape text for XML, text or attribute. Names come from the user's data. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface TextStyle {
  size: number;
  weight?: number;
  fill: string;
  /** "end" lines the text up to x on its right edge. Default: from x. */
  anchor?: "end";
}

/** A text element at (x, y), the baseline. */
export function text(x: number, y: number, value: string, style: TextStyle): string {
  const anchor = style.anchor ? ` text-anchor="${style.anchor}"` : "";
  return `<text x="${x}" y="${y}" font-size="${style.size}" font-weight="${style.weight ?? 400}" fill="${escapeXml(style.fill)}"${anchor}>${escapeXml(value)}</text>`;
}

/** A horizontal rule across the image, inside its side padding. */
export function line(y: number, width: number, color: string): string {
  return `<line x1="${PAD}" y1="${y}" x2="${width - PAD}" y2="${y}" stroke="${escapeXml(color)}" stroke-width="1"/>`;
}

/** The SVG document around the parts, with its size and font. */
export function svgDocument(
  image: { width: number; height: number },
  font: string,
  parts: string[],
): string {
  const { width, height } = image;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${escapeXml(font)}">${parts.join("")}</svg>`;
}
