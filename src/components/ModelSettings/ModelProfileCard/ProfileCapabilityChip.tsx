import { Tooltip } from "@fluentui/react-components";
import {
  CheckmarkCircleRegular,
  DismissCircleRegular,
  QuestionCircleRegular,
  SparkleRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import type { CapabilityState, ProfileChip } from "../../../utils/modelProfile";
import { CAPABILITY_ICONS } from "../../ui/ModelCapabilityIcons/ModelCapabilityIcons";
import "./ProfileCapabilityChip.css";

/** A second glyph per state, so the state is not carried by the chip's colour alone. */
const STATE_ICON: Record<CapabilityState, ReactElement> = {
  works: <CheckmarkCircleRegular />,
  notSupported: <DismissCircleRegular />,
  likely: <SparkleRegular />,
  notConfirmed: <QuestionCircleRegular />,
  notTested: <QuestionCircleRegular />,
};

interface ProfileCapabilityChipProps {
  chip: ProfileChip;
}

/**
 * One capability with its state. A native button, so it takes focus and the tooltip opens from the keyboard. It
 * has no action: the chip only explains the capability. Only a confirmed capability takes its colour; every other
 * state is muted (neutral, dashed border), and its text and glyph still say what the state is.
 */
export function ProfileCapabilityChip({ chip }: ProfileCapabilityChipProps) {
  const muted = chip.state !== "works";
  const className = [
    "profile-capability-chip",
    `profile-capability-chip--${chip.id}`,
    muted && "profile-capability-chip--muted",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Tooltip content={chip.tooltip} relationship="description" withArrow>
      <button type="button" className={className}>
        <span className="profile-capability-chip__glyph" aria-hidden>
          {CAPABILITY_ICONS[chip.id]}
        </span>
        <span>
          {chip.label}: {chip.stateLabel}
        </span>
        <span className="profile-capability-chip__glyph" aria-hidden>
          {STATE_ICON[chip.state]}
        </span>
      </button>
    </Tooltip>
  );
}
