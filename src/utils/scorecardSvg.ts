import type { CompareMetric } from "./compare";
import {
  directionText,
  formatFigure,
  measureHeading,
  SCORECARD_MEASURES,
  type Scorecard,
  type ScorecardRow,
} from "./scorecard";
import {
  CELL_PAD,
  escapeXml,
  type ImagePalette,
  line,
  NAME_CHARS,
  NAME_WIDTH,
  PAD,
  round,
  type SvgImage,
  svgDocument,
  text,
  truncate,
} from "./svgMarkup";

const MEASURE_WIDTH = 176;
const HEADER_HEIGHT = 48;
const ROW_HEIGHT = 64;
const BAR_HEIGHT = 8;

/** A bar, or the track behind it, with rounded ends. */
function barRect(x: number, y: number, width: number, fill: string): string {
  const r = Math.min(BAR_HEIGHT, width) / 2;
  return `<rect x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${BAR_HEIGHT}" rx="${round(r)}" fill="${escapeXml(fill)}"/>`;
}

/**
 * One measure cell in a column that starts at `left` and is `width` wide: the mean, the Best tag or factor,
 * and the bar. Shared by the scorecard and the Runs view, which draw the same cells.
 */
export function measureCellSvg(
  row: ScorecardRow,
  metric: CompareMetric,
  left: number,
  width: number,
  top: number,
  palette: ImagePalette,
): string {
  const x = left + CELL_PAD;
  const barWidth = width - 2 * CELL_PAD;
  const cell = row.cells[metric];
  if (!cell) return text(x, top + 26, "—", { size: 13, fill: palette.muted });

  const info = SCORECARD_MEASURES[metric];
  const parts = [
    text(x, top + 26, formatFigure(info, cell.mean), { size: 14, weight: 600, fill: palette.text }),
  ];
  if (cell.isBest) {
    parts.push(
      `<path d="M${x} ${top + 38}l3 3l5 -6" fill="none" stroke="${escapeXml(palette.brand)}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
      text(x + 14, top + 42, "Best", { size: 11, weight: 600, fill: palette.brand }),
    );
  } else if (cell.factor) {
    parts.push(text(x, top + 42, cell.factor, { size: 11, fill: palette.muted }));
  }
  if (cell.share > 0) {
    const fill = cell.isBest ? palette.brand : palette.neutral;
    parts.push(barRect(x, top + 50, barWidth, palette.rule));
    parts.push(barRect(x, top + 50, barWidth * cell.share, fill));
  }
  return parts.join("");
}

/**
 * The scorecard as an SVG image, built from the same data as the table on screen. Pure: the theme colours
 * come in through `palette`, and the text is escaped. The PNG export draws the markup with a background.
 */
export function buildScorecardSvg(
  scorecard: Scorecard,
  groupLabel: string,
  palette: ImagePalette,
): SvgImage {
  const { measures, rows } = scorecard;
  const width = 2 * PAD + NAME_WIDTH + measures.length * MEASURE_WIDTH;
  const height = 2 * PAD + HEADER_HEIGHT + rows.length * ROW_HEIGHT;
  const parts: string[] = [];

  parts.push(text(PAD, PAD + 18, groupLabel, { size: 12, weight: 600, fill: palette.text }));
  measures.forEach((metric, index) => {
    const info = SCORECARD_MEASURES[metric];
    const x = PAD + NAME_WIDTH + index * MEASURE_WIDTH + CELL_PAD;
    parts.push(
      text(x, PAD + 18, measureHeading(info), { size: 12, weight: 600, fill: palette.text }),
    );
    parts.push(text(x, PAD + 34, directionText(info), { size: 11, fill: palette.muted }));
  });
  parts.push(line(PAD + HEADER_HEIGHT, width, palette.rule));

  rows.forEach((row, rowIndex) => {
    const top = PAD + HEADER_HEIGHT + rowIndex * ROW_HEIGHT;
    parts.push(
      text(PAD, top + 26, truncate(row.name, NAME_CHARS), {
        size: 13,
        weight: 600,
        fill: palette.text,
      }),
    );
    parts.push(text(PAD, top + 44, row.detail, { size: 11, fill: palette.muted }));
    measures.forEach((metric, column) => {
      const left = PAD + NAME_WIDTH + column * MEASURE_WIDTH;
      parts.push(measureCellSvg(row, metric, left, MEASURE_WIDTH, top, palette));
    });
    parts.push(line(top + ROW_HEIGHT, width, palette.rule));
  });

  return { markup: svgDocument({ width, height }, palette.font, parts), width, height };
}
