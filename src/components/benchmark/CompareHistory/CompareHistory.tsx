import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@fluentui/react-components";
import {
  type CompareHistoryTable,
  HISTORY_NAME_HEADING,
  historyRowDetail,
} from "../../../utils/compareHistory";
import { directionText, measureHeading, SCORECARD_MEASURES } from "../../../utils/scorecard";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import { HistoryMeasureCell } from "./HistoryMeasureCell";
import "./CompareHistory.css";

/** Minimum widths in rem: the name column, then each measure column. Beyond these the table scrolls. */
const NAME_MIN_REM = 15;
const MEASURE_MIN_REM = 13;

interface CompareHistoryProps {
  history: CompareHistoryTable;
  /** Accessible name of the table. */
  ariaLabel: string;
}

/**
 * One row per model and compute target, each measure as its latest figure, its change and a sparkline of
 * its runs. The explanation sits above the table: the change is against the previous run.
 */
export function CompareHistory({ history, ariaLabel }: CompareHistoryProps) {
  const { measures, rows } = history;
  const minWidth = `${NAME_MIN_REM + measures.length * MEASURE_MIN_REM}rem`;

  return (
    <div className="compare-history">
      <Meta>
        Change is the latest run against the previous one. Sparklines run from oldest to newest.
      </Meta>
      <div className="compare-history__scroll">
        <Table aria-label={ariaLabel} style={{ minWidth }}>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="compare-history__name-col">
                {HISTORY_NAME_HEADING}
              </TableHeaderCell>
              {measures.map((metric) => {
                const info = SCORECARD_MEASURES[metric];
                return (
                  <TableHeaderCell key={metric} className="compare-history__measure-col">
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
                <TableCell className="compare-history__name-col">
                  <span className="compare-history__ellipsis" title={row.name}>
                    {row.name}
                  </span>
                  <Meta block className="compare-history__ellipsis">
                    {historyRowDetail(row)}
                  </Meta>
                </TableCell>
                {measures.map((metric) => (
                  <HistoryMeasureCell key={metric} metric={metric} cell={row.cells[metric]} />
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
