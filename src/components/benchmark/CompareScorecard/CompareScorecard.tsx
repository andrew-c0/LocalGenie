import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@fluentui/react-components";
import {
  directionText,
  measureHeading,
  SCORECARD_MEASURES,
  type Scorecard,
} from "../../../utils/scorecard";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import { ScorecardMeasureCell } from "./ScorecardMeasureCell";
import "./CompareScorecard.css";

/** Minimum widths in rem: the name column, then each measure column. Beyond these the table scrolls. */
const NAME_MIN_REM = 15;
const MEASURE_MIN_REM = 11;

interface CompareScorecardProps {
  scorecard: Scorecard;
  /** Heading of the first column: "Model" or "Compute". */
  groupLabel: string;
  /** Accessible name of the table. */
  ariaLabel: string;
}

/**
 * One table, one row per model or compute target, with every measure in its own column. Each cell shows
 * the mean, a Best tag or a factor against the best, and a bar against the column's largest value.
 */
export function CompareScorecard({ scorecard, groupLabel, ariaLabel }: CompareScorecardProps) {
  const { measures, rows } = scorecard;
  const minWidth = `${NAME_MIN_REM + measures.length * MEASURE_MIN_REM}rem`;

  return (
    <div className="compare-scorecard">
      <div className="compare-scorecard__scroll">
        <Table aria-label={ariaLabel} style={{ minWidth }}>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="compare-scorecard__name-col">
                {groupLabel}
              </TableHeaderCell>
              {measures.map((metric) => {
                const info = SCORECARD_MEASURES[metric];
                return (
                  <TableHeaderCell key={metric} className="compare-scorecard__measure-col">
                    <Flex direction="column">
                      <span>{measureHeading(info)}</span>
                      <Meta>{directionText(info)}</Meta>
                    </Flex>
                  </TableHeaderCell>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key}>
                <TableCell className="compare-scorecard__name-col">
                  <span className="compare-scorecard__ellipsis" title={row.name}>
                    {row.name}
                  </span>
                  <Meta block className="compare-scorecard__ellipsis">
                    {row.detail}
                  </Meta>
                </TableCell>
                {measures.map((metric) => (
                  <ScorecardMeasureCell key={metric} metric={metric} cell={row.cells[metric]} />
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
