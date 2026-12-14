import { TableHeaderCell } from "@fluentui/react-components";
import type { BenchmarkRunSummary } from "../../../types";
import { runHeading } from "../../../utils/runCompare";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface CompareRunHeadingProps {
  run: BenchmarkRunSummary;
}

/** The column heading of one run: its model name, then the compute target and start time. Both cut with an ellipsis; the title holds them whole. */
export function CompareRunHeading({ run }: CompareRunHeadingProps) {
  const heading = runHeading(run);
  return (
    <TableHeaderCell className="compare-runs__run-col">
      <Flex direction="column">
        <span className="compare-runs__ellipsis" title={heading.model}>
          {heading.model}
        </span>
        <Meta block className="compare-runs__ellipsis" title={heading.detail}>
          {heading.detail}
        </Meta>
      </Flex>
    </TableHeaderCell>
  );
}
