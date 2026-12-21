import { Tooltip } from "@fluentui/react-components";
import { DataUsageRegular, TimerRegular, TopSpeedRegular } from "@fluentui/react-icons";
import type { ReactElement } from "react";
import type { LandingMetric, Leader } from "../../../utils/benchmarkLanding";
import { formatDateTime } from "../../../utils/dateTime";
import { formatFigure, SCORECARD_MEASURES } from "../../../utils/scorecard";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";

const ICON: Record<LandingMetric, ReactElement> = {
  tokensPerSec: <TopSpeedRegular />,
  ttft: <TimerRegular />,
  ram: <DataUsageRegular />,
};

interface LeaderTileProps {
  leader: Leader;
}

/**
 * One leader: its title and icon, the model, and the figure with its compute target. The tooltip, and the focus
 * that shows it, give the suite and the date the figure came from.
 */
export function LeaderTile({ leader }: LeaderTileProps) {
  const info = SCORECARD_MEASURES[leader.metric];
  const figure = formatFigure(info, leader.value);
  const source = `Suite ${leader.suiteName}, ${formatDateTime(leader.startedAt) ?? ""}`;

  return (
    <Tooltip content={source} relationship="description" withArrow>
      <div
        role="img"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the tile is focusable so keyboard users reach its tooltip, which names the suite and date of the figure
        tabIndex={0}
        aria-label={`${leader.title}: ${leader.modelName} on ${leader.compute}, ${figure}`}
        className="leader-tile"
      >
        <Flex align="center" gap="s">
          <span className="leader-tile__icon" aria-hidden="true">
            {ICON[leader.metric]}
          </span>
          <Meta truncate>{leader.title}</Meta>
        </Flex>
        <BodyStrong truncate title={leader.modelName} className="leader-tile__model">
          {leader.modelName}
        </BodyStrong>
        <Flex align="baseline" gap="s">
          <BodyStrong>{figure}</BodyStrong>
          <Meta>{leader.compute}</Meta>
        </Flex>
      </div>
    </Tooltip>
  );
}
