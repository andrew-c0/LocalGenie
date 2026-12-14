import { Badge, TableCell, TableRow } from "@fluentui/react-components";
import { ArrowSwapRegular } from "@fluentui/react-icons";
import { NOT_RECORDED, type SettingRow } from "../../../utils/runCompare";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface CompareRunSettingRowProps {
  setting: SettingRow;
  /** The shown runs, in column order: one value of `setting` for each. */
  runIds: string[];
}

/**
 * One setting across the shown runs. A setting that differs carries a "Differs" tag with an icon, so the
 * difference is not shown by colour alone. A value a run did not record reads "Not recorded".
 */
export function CompareRunSettingRow({ setting, runIds }: CompareRunSettingRowProps) {
  return (
    <TableRow>
      <TableCell className="compare-runs__label-col">
        <Flex direction="column" gap="xxs">
          <span>{setting.label}</span>
          {setting.differs && (
            <Badge appearance="tint" color="warning" size="small" icon={<ArrowSwapRegular />}>
              Differs
            </Badge>
          )}
        </Flex>
      </TableCell>
      {runIds.map((runId, column) => {
        const value = setting.values[column];
        return (
          <TableCell key={runId} className="compare-runs__run-col">
            {value.kind === "unrecorded" ? (
              <Meta>{NOT_RECORDED}</Meta>
            ) : (
              <span className="compare-runs__ellipsis" title={value.text}>
                {value.text}
              </span>
            )}
          </TableCell>
        );
      })}
    </TableRow>
  );
}
