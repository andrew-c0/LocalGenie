import { Tooltip } from "@fluentui/react-components";
import {
  CloudRegular,
  DocumentEditRegular,
  DocumentSearchRegular,
  type FluentIcon,
  HourglassHalfRegular,
  OpenRegular,
  PlugConnectedRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import type { ToolRisk, ToolSpec } from "../../../../../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "../../../../../utils/appTools";
import "./ToolBadges.css";

/** The colour family of a badge's icon. Each one is a theme token in ToolBadges.css. */
type BadgeTone = ToolRisk | "mcp" | "heavy";

interface BadgeSpec {
  /** The words the badge stands for: the tooltip and the accessible name. */
  label: string;
  icon: FluentIcon;
  tone: BadgeTone;
}

/** The icon of each risk: its words, its glyph and its colour. */
const RISK_BADGE: Record<ToolRisk, BadgeSpec> = {
  read: { label: "Read only", icon: DocumentSearchRegular, tone: "read" },
  write: { label: "Changes files", icon: DocumentEditRegular, tone: "write" },
  network: { label: "Internet", icon: CloudRegular, tone: "network" },
  external: { label: "External", icon: OpenRegular, tone: "external" },
};

const MCP_BADGE: BadgeSpec = { label: "MCP", icon: PlugConnectedRegular, tone: "mcp" };

const HEAVY_BADGE: BadgeSpec = { label: "Heavy", icon: HourglassHalfRegular, tone: "heavy" };

/** The tools that run a large model on this device for a job that can take minutes. */
const HEAVY_TOOLS: ReadonlySet<string> = new Set([
  GENERATE_IMAGE_TOOL,
  EDIT_IMAGE_TOOL,
  UPSCALE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
]);

interface ToolBadgesProps {
  tool: ToolSpec;
}

/** One tag as an icon. It shows its name in a tooltip on hover or keyboard focus, and it is named for screen readers. */
function badgeIcon(badge: BadgeSpec): ReactElement {
  const Icon = badge.icon;
  return (
    <Tooltip content={badge.label} relationship="label" withArrow>
      <span
        role="img"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the tag must take keyboard focus so its tooltip and name reach keyboard users; it is a named image, not a control
        tabIndex={0}
        aria-label={badge.label}
        className={`tool-badges__icon tool-badges__icon--${badge.tone}`}
      >
        <Icon />
      </span>
    </Tooltip>
  );
}

/** The tags after a tool's name, as icons: MCP for a server's tool, its risk, and Heavy for a job that runs a large model. */
export function ToolBadges({ tool }: ToolBadgesProps) {
  return (
    <>
      {tool.source === "mcp" && badgeIcon(MCP_BADGE)}
      {badgeIcon(RISK_BADGE[tool.risk])}
      {HEAVY_TOOLS.has(tool.name) && badgeIcon(HEAVY_BADGE)}
    </>
  );
}
