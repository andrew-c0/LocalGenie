import { Badge, TableCell, Tooltip } from "@fluentui/react-components";
import { CheckmarkRegular } from "@fluentui/react-icons";
import type { CompareMetric } from "../../../utils/compare";
import {
  formatFigure,
  SCORECARD_MEASURES,
  type ScorecardCell,
  spreadText,
} from "../../../utils/scorecard";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface ScorecardMeasureCellProps {
  metric: CompareMetric;
  /** Undefined when no run of the group has a figure for the measure. */
  cell: ScorecardCell | undefined;
}

/**
 * One figure of the scorecard: the mean, then a Best tag (with a check, so it is not colour alone) or the
 * factor against the best, then the bar. A group with several runs shows its spread on hover and focus.
 */
export function ScorecardMeasureCell({ metric, cell }: ScorecardMeasureCellProps) {
  if (!cell) {
    return (
      <TableCell className="compare-scorecard__measure-col">
        <Meta title="No figure for this measure">—</Meta>
      </TableCell>
    );
  }

  const info = SCORECARD_MEASURES[metric];
  const figure = formatFigure(info, cell.mean);
  const spread = spreadText(info, cell);

  return (
    <TableCell className="compare-scorecard__measure-col">
      <Flex direction="column" gap="xxs">
        {spread ? (
          <Tooltip content={spread} relationship="description">
            <button
              type="button"
              className="compare-scorecard__figure compare-scorecard__figure--range"
            >
              {figure}
            </button>
          </Tooltip>
        ) : (
          <span className="compare-scorecard__figure">{figure}</span>
        )}
        <div className="compare-scorecard__note">
          {cell.isBest ? (
            <Badge appearance="tint" color="brand" size="small" icon={<CheckmarkRegular />}>
              Best
            </Badge>
          ) : (
            cell.factor !== null && <Meta>{cell.factor}</Meta>
          )}
        </div>
        <div className="compare-scorecard__track">
          <span
            className={
              cell.isBest
                ? "compare-scorecard__bar compare-scorecard__bar--best"
                : "compare-scorecard__bar"
            }
            style={{ width: `${cell.share * 100}%` }}
          />
        </div>
      </Flex>
    </TableCell>
  );
}
