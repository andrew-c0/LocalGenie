import { TableCell, Tooltip } from "@fluentui/react-components";
import type { CompareMetric } from "../../../utils/compare";
import { type HistoryCell, historyTooltip } from "../../../utils/compareHistory";
import { formatFigure, runCountText, SCORECARD_MEASURES } from "../../../utils/scorecard";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import { HistoryChangeLine } from "./HistoryChangeLine";
import { HistorySparkline } from "./HistorySparkline";

interface HistoryMeasureCellProps {
  metric: CompareMetric;
  /** Undefined when no run of the row has a figure for the measure. */
  cell: HistoryCell | undefined;
}

/**
 * One measure of a row: the latest figure, its change, and the trend. The trend is focusable, and its tooltip
 * lists the runs' start times and figures.
 */
export function HistoryMeasureCell({ metric, cell }: HistoryMeasureCellProps) {
  if (!cell) {
    return (
      <TableCell className="compare-history__measure-col">
        <Meta title="No figure for this measure">—</Meta>
      </TableCell>
    );
  }

  const info = SCORECARD_MEASURES[metric];
  const tooltip = historyTooltip(cell, info);
  const runCount = cell.points.length;

  return (
    <TableCell className="compare-history__measure-col">
      <Flex direction="column" gap="xxs">
        <span className="compare-history__figure">{formatFigure(info, cell.latest)}</span>
        <HistoryChangeLine change={cell.change} />
        <Tooltip
          relationship="description"
          content={
            <Flex direction="column" gap="xxs">
              <Meta>{tooltip.heading}</Meta>
              {tooltip.lines.map((line) => (
                <span key={line.runId}>{line.text}</span>
              ))}
            </Flex>
          }
        >
          <button
            type="button"
            className="compare-history__trend"
            aria-label={`Trend over ${runCountText(runCount)}`}
          >
            <HistorySparkline values={cell.points.map((point) => point.value)} />
          </button>
        </Tooltip>
      </Flex>
    </TableCell>
  );
}
