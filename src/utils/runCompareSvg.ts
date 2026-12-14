import type { BenchmarkRunSummary } from "../types";
import { NOT_RECORDED, type RunCompareData, runHeading, type SettingRow } from "./runCompare";
import { directionText, measureHeading, SCORECARD_MEASURES, SCORECARD_METRICS } from "./scorecard";
import { measureCellSvg } from "./scorecardSvg";
import {
  CELL_PAD,
  type ImagePalette,
  line,
  NAME_WIDTH,
  PAD,
  type SvgImage,
  svgDocument,
  text,
  truncate,
} from "./svgMarkup";

/** Width of one run's column. Wider than the scorecard's, so the run's date fits on one line. */
const RUN_WIDTH = 200;
const HEADER_HEIGHT = 56;
const SECTION_HEIGHT = 32;
const RESULT_ROW_HEIGHT = 64;
const SETTING_ROW_HEIGHT = 44;
const NOTE_HEIGHT = 32;
const MODEL_CHARS = 24;
const DETAIL_CHARS = 30;
const LABEL_CHARS = 24;
const VALUE_CHARS = 24;

/** A part of the image: its drawing, and how far down it reaches. */
interface Block {
  parts: string[];
  height: number;
}

function runLeft(column: number): number {
  return PAD + NAME_WIDTH + column * RUN_WIDTH;
}

function sectionText(label: string, top: number, palette: ImagePalette): string {
  return text(PAD, top + 21, label, { size: 12, weight: 600, fill: palette.text });
}

function headerBlock(
  runs: BenchmarkRunSummary[],
  top: number,
  width: number,
  palette: ImagePalette,
): Block {
  const parts = runs.flatMap((run, column) => {
    const heading = runHeading(run);
    const left = runLeft(column) + CELL_PAD;
    return [
      text(left, top + 18, truncate(heading.model, MODEL_CHARS), {
        size: 12,
        weight: 600,
        fill: palette.text,
      }),
      text(left, top + 36, truncate(heading.detail, DETAIL_CHARS), {
        size: 11,
        fill: palette.muted,
      }),
    ];
  });
  parts.push(line(top + HEADER_HEIGHT, width, palette.rule));
  return { parts, height: HEADER_HEIGHT };
}

/** The results: one row per measure, one cell per run, with the Best tag, factor and bar of the scorecard. */
function resultsBlock(
  data: RunCompareData,
  top: number,
  width: number,
  palette: ImagePalette,
): Block {
  const parts = [sectionText("Results", top, palette)];
  let y = top + SECTION_HEIGHT;
  for (const metric of SCORECARD_METRICS) {
    const info = SCORECARD_MEASURES[metric];
    parts.push(
      text(PAD, y + 26, truncate(measureHeading(info), 32), {
        size: 13,
        weight: 600,
        fill: palette.text,
      }),
      text(PAD, y + 44, directionText(info), { size: 11, fill: palette.muted }),
    );
    data.results.forEach((row, column) => {
      parts.push(measureCellSvg(row, metric, runLeft(column), RUN_WIDTH, y, palette));
    });
    parts.push(line(y + RESULT_ROW_HEIGHT, width, palette.rule));
    y += RESULT_ROW_HEIGHT;
  }
  return { parts, height: y - top };
}

function settingParts(
  setting: SettingRow,
  top: number,
  width: number,
  palette: ImagePalette,
): string[] {
  const baseline = top + 28;
  const parts = [
    text(PAD, baseline, truncate(setting.label, LABEL_CHARS), { size: 12, fill: palette.text }),
  ];
  if (setting.differs) {
    parts.push(
      text(PAD + NAME_WIDTH - CELL_PAD, baseline, "Differs", {
        size: 11,
        weight: 600,
        fill: palette.brand,
        anchor: "end",
      }),
    );
  }
  setting.values.forEach((value, column) => {
    const x = runLeft(column) + CELL_PAD;
    if (value.kind === "unrecorded") {
      parts.push(text(x, baseline, NOT_RECORDED, { size: 12, fill: palette.muted }));
    } else {
      parts.push(
        text(x, baseline, truncate(value.text, VALUE_CHARS), { size: 12, fill: palette.text }),
      );
    }
  });
  parts.push(line(top + SETTING_ROW_HEIGHT, width, palette.rule));
  return parts;
}

/** The settings drawn, with a line saying so when no setting differs at all. */
function settingsBlock(
  data: RunCompareData,
  settings: SettingRow[],
  top: number,
  width: number,
  palette: ImagePalette,
): Block {
  const parts = [sectionText("Settings", top, palette)];
  let y = top + SECTION_HEIGHT;
  if (!data.settings.some((setting) => setting.differs)) {
    parts.push(text(PAD, y + 21, "No settings differ.", { size: 12, fill: palette.muted }));
    y += NOTE_HEIGHT;
  }
  for (const setting of settings) {
    parts.push(...settingParts(setting, y, width, palette));
    y += SETTING_ROW_HEIGHT;
  }
  return { parts, height: y - top };
}

function footnoteBlock(unrecordedCount: number, top: number, palette: ImagePalette): Block {
  if (unrecordedCount === 0) return { parts: [], height: 0 };
  const note = "Some runs were saved without their settings. Not recorded values are not compared.";
  return {
    parts: [text(PAD, top + 20, note, { size: 11, fill: palette.muted })],
    height: NOTE_HEIGHT,
  };
}

/**
 * The Runs view as an SVG image, built from the same data as the table on screen: one column per run, the
 * results with their Best tags and bars, then the settings (only those that differ unless `showAll`). Pure:
 * the theme colours come in through `palette`, and the text is escaped.
 */
export function buildRunCompareSvg(
  data: RunCompareData,
  showAll: boolean,
  palette: ImagePalette,
): SvgImage {
  const width = 2 * PAD + NAME_WIDTH + data.runs.length * RUN_WIDTH;
  const settings = showAll ? data.settings : data.settings.filter((setting) => setting.differs);

  const header = headerBlock(data.runs, PAD, width, palette);
  const resultsTop = PAD + header.height;
  const results = resultsBlock(data, resultsTop, width, palette);
  const settingsTop = resultsTop + results.height;
  const settingsSection = settingsBlock(data, settings, settingsTop, width, palette);
  const footnoteTop = settingsTop + settingsSection.height;
  const footnote = footnoteBlock(data.unrecordedCount, footnoteTop, palette);

  const height = footnoteTop + footnote.height + PAD;
  const parts = [header, results, settingsSection, footnote].flatMap((block) => block.parts);
  return { markup: svgDocument({ width, height }, palette.font, parts), width, height };
}
