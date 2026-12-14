import { Tooltip } from "@fluentui/react-components";
import {
  ArrowSyncRegular,
  CheckmarkCircleRegular,
  DesktopRegular,
  DismissCircleRegular,
  HardDriveRegular,
  LockClosedRegular,
  PlugConnectedRegular,
  RamRegular,
  WarningRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { type ModelRowState, stateToneOf } from "../../../utils/modelListRow";
import "./ModelStateIcon.css";

/** The glyph of a state. A RAM fit has its own glyph per level, so the meaning does not rest on colour. */
function glyphOf(state: ModelRowState): ReactElement {
  switch (state.kind) {
    case "loaded":
      return <PlugConnectedRegular />;
    case "installed":
      return <HardDriveRegular />;
    case "downloading":
      return <ArrowSyncRegular />;
    case "gated":
      return <LockClosedRegular />;
    case "device":
      return <DesktopRegular />;
    case "ramFit":
      if (state.level === "fits") return <CheckmarkCircleRegular />;
      if (state.level === "tight") return <WarningRegular />;
      if (state.level === "no") return <DismissCircleRegular />;
      return <RamRegular />;
  }
}

interface ModelStateIconProps {
  state: ModelRowState;
  /**
   * Whether the icon takes keyboard focus, so its tooltip can be read from the keyboard. Icons inside a
   * dropdown option are not focusable: the option itself is the control, so they carry a plain title.
   */
  focusable?: boolean;
}

/**
 * One state of a model as a small coloured icon. Its words are the tooltip and the accessible name.
 * Inside a list row the icon is focusable; inside a dropdown option it is a plain labelled image.
 */
export function ModelStateIcon({ state, focusable = true }: ModelStateIconProps) {
  const className = `model-state-icon model-state-icon--${stateToneOf(state)}`;
  if (!focusable) {
    return (
      <span role="img" title={state.label} aria-label={state.label} className={className}>
        {glyphOf(state)}
      </span>
    );
  }
  return (
    <Tooltip content={state.label} relationship="label" withArrow>
      <span
        role="img"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the icon is focusable so keyboard users reach its tooltip, which names the state; a focusable image is the only way to attach the tooltip to it
        tabIndex={0}
        aria-label={state.label}
        className={className}
      >
        {glyphOf(state)}
      </span>
    </Tooltip>
  );
}
