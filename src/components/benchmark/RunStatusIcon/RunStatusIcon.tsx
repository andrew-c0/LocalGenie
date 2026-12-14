import { Tooltip } from "@fluentui/react-components";
import {
  ArrowSyncCircleRegular,
  CheckmarkCircleRegular,
  CircleOffRegular,
  DismissCircleRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { RUN_STATUS_LABEL, type RunStatus } from "../../../utils/benchmarkStatus";
import "./RunStatusIcon.css";

const ICON: Record<RunStatus, ReactElement> = {
  running: <ArrowSyncCircleRegular />,
  completed: <CheckmarkCircleRegular />,
  failed: <DismissCircleRegular />,
  cancelled: <CircleOffRegular />,
};

/**
 * A run's status as a coloured icon. The word is the tooltip and the accessible name, so the colour is never
 * the only sign of the status. Focusable, so the tooltip is reached from the keyboard too.
 */
export function RunStatusIcon({ status }: { status: RunStatus }) {
  const label = RUN_STATUS_LABEL[status];
  return (
    <Tooltip content={label} relationship="label" withArrow>
      <span
        role="img"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the icon is focusable so keyboard users reach its tooltip, which names the status; a focusable image is the only way to attach the tooltip to it
        tabIndex={0}
        aria-label={label}
        className={`run-status-icon run-status-icon--${status}`}
      >
        {ICON[status]}
      </span>
    </Tooltip>
  );
}
