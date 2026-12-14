import { TableCell, TableRow } from "@fluentui/react-components";
import type { CompareMetric } from "../../../utils/compare";
import {
  directionText,
  measureHeading,
  SCORECARD_MEASURES,
  type ScorecardRow,
} from "../../../utils/scorecard";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import { ScorecardMeasureCell } from "../CompareScorecard/ScorecardMeasureCell";

interface CompareResultRowProps {
  metric: CompareMetric;
  /** One row per run, in column order. */
  results: ScorecardRow[];
}

/** One measure across the runs: its name, then each run's figure with the scorecard's Best tag and bar. */
export function CompareResultRow({ metric, results }: CompareResultRowProps) {
  const info = SCORECARD_MEASURES[metric];
  return (
    <TableRow>
      <TableCell className="compare-runs__label-col">
        <Flex direction="column">
          <span>{measureHeading(info)}</span>
          <Meta>{directionText(info)}</Meta>
        </Flex>
      </TableCell>
      {results.map((row) => (
        <ScorecardMeasureCell key={row.key} metric={metric} cell={row.cells[metric]} />
      ))}
    </TableRow>
  );
}
