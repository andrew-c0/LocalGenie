import type { Leader } from "../../../utils/benchmarkLanding";
import { LeaderTile } from "./LeaderTile";
import "./LeaderTiles.css";

interface LeaderTilesProps {
  /** The leaders that have a figure, in display order. A tile is absent for a metric with no figure. */
  leaders: Leader[];
}

/** The row of leader tiles: one tile per metric, wrapping on a narrow window. */
export function LeaderTiles({ leaders }: LeaderTilesProps) {
  return (
    <div className="leader-tiles">
      {leaders.map((leader) => (
        <LeaderTile key={leader.metric} leader={leader} />
      ))}
    </div>
  );
}
