import type { LatestRunFigure } from "../../../utils/benchmarkLanding";
import { formatFigure, SCORECARD_MEASURES } from "../../../utils/scorecard";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import { HistoryChangeLine } from "../CompareHistory/HistoryChangeLine";

interface LatestFigureProps {
  figure: LatestRunFigure;
}

/** One figure of the latest run: its label, the value (or a dash) and the change when there is one. */
export function LatestFigure({ figure }: LatestFigureProps) {
  const info = SCORECARD_MEASURES[figure.metric];
  if (figure.value === null) {
    return (
      <div className="latest-run__figure">
        <Meta>{info.label}</Meta>
        <BodyStrong title={`No ${info.label.toLowerCase()} figure for this run`}>—</BodyStrong>
      </div>
    );
  }
  return (
    <div className="latest-run__figure">
      <Meta>{info.label}</Meta>
      <BodyStrong>{formatFigure(info, figure.value)}</BodyStrong>
      {figure.change && <HistoryChangeLine change={figure.change} />}
    </div>
  );
}
