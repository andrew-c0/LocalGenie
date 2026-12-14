import { Tooltip } from "@fluentui/react-components";
import {
  ArrowSyncCircleRegular,
  CalendarEmptyRegular,
  CheckmarkCircleRegular,
  DismissCircleRegular,
  HourglassHalfRegular,
  PauseCircleRegular,
  PersonAlertRegular,
  ProhibitedRegular,
  StopRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { type StatusGlyph, type StatusKey, statusIconOf } from "../../../utils/dispatchStatus";
import "./StatusIcon.css";

const GLYPHS: Record<StatusGlyph, ReactElement> = {
  queued: <HourglassHalfRegular />,
  working: <ArrowSyncCircleRegular />,
  needs_you: <PersonAlertRegular />,
  ready: <CheckmarkCircleRegular />,
  failed: <DismissCircleRegular />,
  stopped: <StopRegular />,
  interrupted: <PauseCircleRegular />,
  off: <ProhibitedRegular />,
  not_run: <CalendarEmptyRegular />,
};

/**
 * A Dispatch or schedule status as a small coloured icon. Its word is the tooltip and the accessible name, and each
 * status has its own glyph, so the colour is never the only sign. Focusable, so the tooltip works from the keyboard.
 */
export function StatusIcon({ status }: { status: StatusKey }) {
  const { label, tone, glyph } = statusIconOf(status);
  return (
    <Tooltip content={label} relationship="label" withArrow>
      <span
        role="img"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the icon is focusable so keyboard users reach its tooltip, which names the status; a focusable image is the only way to attach the tooltip to it
        tabIndex={0}
        aria-label={label}
        className={`status-icon status-icon--${tone}`}
      >
        {GLYPHS[glyph]}
      </span>
    </Tooltip>
  );
}
