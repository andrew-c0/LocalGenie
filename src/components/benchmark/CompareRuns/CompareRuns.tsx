import {
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@fluentui/react-components";
import { NOT_RECORDED, type RunCompareData, visibleSettingRows } from "../../../utils/runCompare";
import { SCORECARD_METRICS } from "../../../utils/scorecard";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import { CompareResultRow } from "./CompareResultRow";
import { CompareRunHeading } from "./CompareRunHeading";
import { CompareRunSettingRow } from "./CompareRunSettingRow";
import "./CompareRuns.css";

/** Minimum widths in rem: the label column, then each run's column. Beyond these the table scrolls. */
const LABEL_MIN_REM = 16;
const RUN_MIN_REM = 13;

interface CompareRunsProps {
  data: RunCompareData;
  showAll: boolean;
  onShowAllChange: (value: boolean) => void;
}

/**
 * The Runs view: one column per run, its results (the scorecard's figures, Best tags and bars) and then its
 * settings. Only the settings that differ between the runs are listed unless every setting is asked for.
 */
export function CompareRuns({ data, showAll, onShowAllChange }: CompareRunsProps) {
  const settings = visibleSettingRows(data.settings, showAll);
  const noneDiffer = !data.settings.some((setting) => setting.differs);
  const runIds = data.runs.map((run) => run.id);
  const columnCount = runIds.length + 1;
  const minWidth = `${LABEL_MIN_REM + runIds.length * RUN_MIN_REM}rem`;

  return (
    <div className="compare-runs">
      <Flex justify="end">
        <Switch
          label="Show all settings"
          checked={showAll}
          onChange={(_, state) => onShowAllChange(state.checked)}
        />
      </Flex>

      <div className="compare-runs__scroll">
        <Table aria-label="Runs side by side" style={{ minWidth }}>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="compare-runs__label-col" aria-label="Result or setting" />
              {data.runs.map((run) => (
                <CompareRunHeading key={run.id} run={run} />
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell colSpan={columnCount} className="compare-runs__section">
                <BodyStrong>Results</BodyStrong>
              </TableCell>
            </TableRow>
            {SCORECARD_METRICS.map((metric) => (
              <CompareResultRow key={metric} metric={metric} results={data.results} />
            ))}

            <TableRow>
              <TableCell colSpan={columnCount} className="compare-runs__section">
                <BodyStrong>Settings</BodyStrong>
              </TableCell>
            </TableRow>
            {noneDiffer && (
              <TableRow>
                <TableCell colSpan={columnCount}>
                  <Meta>No settings differ.</Meta>
                </TableCell>
              </TableRow>
            )}
            {settings.map((setting) => (
              <CompareRunSettingRow key={setting.key} setting={setting} runIds={runIds} />
            ))}
          </TableBody>
        </Table>
      </div>

      {data.unrecordedCount > 0 && (
        <Meta>
          Some runs were saved without their settings. Those settings show {NOT_RECORDED} and are
          not compared.
        </Meta>
      )}
    </div>
  );
}
