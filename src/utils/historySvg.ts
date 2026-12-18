import type { CompareMetric } from "./compare";
import {
  type CompareHistoryTable,
  changeText,
  changeTone,
  HISTORY_NAME_HEADING,
  type HistoryCell,
  type HistoryChange,
  type HistoryRow,
  historyRowDetail,
  SPARK_HEIGHT,
  sparklineGeometry,
} from "./compareHistory";
import { directionText, formatFigure, measureHeading, SCORECARD_MEASURES } from "./scorecard";
import {
  CELL_PAD,
  escapeXml,
  type ImagePalette,
  line,
  NAME_CHARS,
  NAME_WIDTH,
  PAD,
  type SvgImage,
  svgDocument,
  text,
  truncate,
} from "./svgMarkup";

const MEASURE_WIDTH = 208;
const HEADER_HEIGHT = 48;
const ROW_HEIGHT = 88;
/** Offsets inside a row, from its top: the figure and change lines, then the sparkline band. */
const FIGURE_Y = 26;
const CHANGE_Y = 42;
const SPARK_Y = 50;
const SPARK_DOT_RADIUS = 3;
const ARROW_WIDTH = 8;
const ARROW_TEXT_GAP = 14;
const CELL_INNER_WIDTH = MEASURE_WIDTH - 2 * CELL_PAD;

function toneColour(change: HistoryChange, palette: ImagePalette): string {
  const tone = changeTone(change);
  if (tone === "good") return palette.good;
  if (tone === "bad") return palette.bad;
  return palette.muted;
}

/** The change line: an arrow for the direction, when the figure moved, then the words. */
function changeSvg(
  x: number,
  baseline: number,
  change: HistoryChange,
  palette: ImagePalette,
): string {
  const colour = toneColour(change, palette);
  const parts: string[] = [];
  let textX = x;
  if (change.kind === "moved") {
    const y = baseline - 4;
    const d = change.up
      ? `M${x} ${y + 2}L${x + ARROW_WIDTH / 2} ${y - 2}L${x + ARROW_WIDTH} ${y + 2}`
      : `M${x} ${y - 2}L${x + ARROW_WIDTH / 2} ${y + 2}L${x + ARROW_WIDTH} ${y - 2}`;
    parts.push(
      `<path d="${d}" fill="none" stroke="${escapeXml(colour)}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
    textX = x + ARROW_TEXT_GAP;
  }
  parts.push(text(textX, baseline, changeText(change), { size: 11, fill: colour }));
  return parts.join("");
}

/** One measure cell: the latest figure, the change, and the sparkline of the runs with the dot on the latest. */
function measureCellSvg(
  row: HistoryRow,
  metric: CompareMetric,
  column: number,
  top: number,
  palette: ImagePalette,
): string {
  const x = PAD + NAME_WIDTH + column * MEASURE_WIDTH + CELL_PAD;
  const cell: HistoryCell | undefined = row.cells[metric];
  if (!cell) return text(x, top + FIGURE_Y, "—", { size: 13, fill: palette.muted });

  const info = SCORECARD_MEASURES[metric];
  const geometry = sparklineGeometry(
    cell.points.map((point) => point.value),
    CELL_INNER_WIDTH,
    SPARK_HEIGHT,
  );
  const parts = [
    text(x, top + FIGURE_Y, formatFigure(info, cell.latest), {
      size: 14,
      weight: 600,
      fill: palette.text,
    }),
    changeSvg(x, top + CHANGE_Y, cell.change, palette),
  ];
  if (geometry.path) {
    parts.push(
      `<path d="${geometry.path}" fill="none" stroke="${escapeXml(palette.brand)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" transform="translate(${x} ${top + SPARK_Y})"/>`,
    );
  }
  const latest = geometry.points[geometry.points.length - 1];
  if (latest) {
    parts.push(
      `<circle cx="${latest.x + x}" cy="${latest.y + top + SPARK_Y}" r="${SPARK_DOT_RADIUS}" fill="${escapeXml(palette.brand)}"/>`,
    );
  }
  return parts.join("");
}

/**
 * The history table as an SVG image, with the same rows and figures as the table on screen. Pure: the theme
 * colours come in through `palette`, and every name is escaped.
 */
export function buildHistorySvg(history: CompareHistoryTable, palette: ImagePalette): SvgImage {
  const { measures, rows } = history;
  const width = 2 * PAD + NAME_WIDTH + measures.length * MEASURE_WIDTH;
  const height = 2 * PAD + HEADER_HEIGHT + rows.length * ROW_HEIGHT;
  const parts: string[] = [];

  parts.push(
    text(PAD, PAD + 18, HISTORY_NAME_HEADING, { size: 12, weight: 600, fill: palette.text }),
  );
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
      text(PAD, top + FIGURE_Y, truncate(row.name, NAME_CHARS), {
        size: 13,
        weight: 600,
        fill: palette.text,
      }),
    );
    parts.push(text(PAD, top + 44, historyRowDetail(row), { size: 11, fill: palette.muted }));
    measures.forEach((metric, column) => {
      parts.push(measureCellSvg(row, metric, column, top, palette));
    });
    parts.push(line(top + ROW_HEIGHT, width, palette.rule));
  });

  return { markup: svgDocument({ width, height }, palette.font, parts), width, height };
}
