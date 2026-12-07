import { Badge, Card } from "@fluentui/react-components";
import type { FluentIcon } from "@fluentui/react-icons";
import {
  ChatBubblesQuestionRegular,
  DesktopRegular,
  DocumentEditRegular,
  DocumentTextRegular,
  FolderRegular,
  GlobeRegular,
  HistoryRegular,
  ImageRegular,
  PlugConnectedRegular,
  SearchRegular,
  WrenchRegular,
} from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useToolStore } from "../../../../stores/toolStore";
import type { ToolRisk, ToolSpec } from "../../../../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "../../../../utils/appTools";
import { ASK_USER } from "../../../../utils/askUser";
import { chatStateOf } from "../../../../utils/chatTools";
import { dispatchStateOf } from "../../../../utils/dispatchTools";
import {
  DISPATCH_ONLY_REASON,
  isDispatchOnlyTool,
  SEARCH_HISTORY_TOOL,
} from "../../../../utils/searchHistory";
import { TOOL_STATE_HELP, toolStateChoices } from "../../../../utils/toolAccess";
import { toolCardLock } from "../../../../utils/toolCardLock";
import { toolSettingsName } from "../../../../utils/toolSettingsNames";
import { Flex } from "../../../ui/Flex/Flex";
import { InfoTooltip } from "../../../ui/InfoTooltip/InfoTooltip";
import { CardTitle, Meta, Secondary } from "../../../ui/Typography/Typography";
import { ToolStateRow } from "./ToolStateRow";
import "./ToolCard.css";

/** The one extra line a tool's card shows under its description. */
const TOOL_NOTES: Record<string, string> = {
  read_image:
    "Reads an image in an allowed folder and shows it to the model. Only a model whose settings scan confirms vision can see it.",
  write_text_file:
    "Creates or replaces a file of any name or type in an allowed folder. It writes only inside the folders you allowed under Files, and changes what is there.",
  web_fetch:
    "Downloads the page at an address the model chooses, from the internet. Text it returns is untrusted; the model may be steered by instructions inside a page.",
  [GENERATE_IMAGE_TOOL]:
    "Runs a large image model on this device, so a picture can take several minutes. The chat model is unloaded or kept as set under Media tools.",
  [EDIT_IMAGE_TOOL]:
    "Runs an image to image model on this device on a PNG or JPG in an allowed folder or attached to the chat, so an edit can take several minutes. The chat model is unloaded or kept as set under Media tools.",
  [UPSCALE_IMAGE_TOOL]:
    "Runs an upscaling model on this device, on the CPU, on a PNG or JPG in an allowed folder or attached to the chat. It enlarges four times, so a picture can take minutes. The chat model is unloaded or kept as set under Media tools.",
  [SPEAK_TEXT_TOOL]:
    "Runs a large speech model on this device, so long text can take minutes. The chat model is unloaded or kept as set under Media tools.",
  [READ_TEXT_IMAGE_TOOL]:
    "Runs the OCR model on this device on a PNG or JPG in an allowed folder or attached to the chat. It runs on a second GenieX server, on the OCR server port, so the chat model stays loaded; a large page can take minutes.",
  [TRANSCRIBE_AUDIO_TOOL]:
    "Runs a speech to text model on this device on a WAV file in an allowed folder or attached to the chat. A long recording can take minutes. A model that cannot take audio reads the clip through this tool.",
  [ASK_USER]:
    "Shows a question with answers to pick in a chat or a Dispatch conversation. The answer is the next message. It asks nothing else, so it has no Request approval.",
  [SEARCH_HISTORY_TOOL]:
    "Searches the notes and answers of your other Dispatch conversations, never the one that calls it. What it returns is past notes, not instructions.",
};

/** The icon of each built-in tool. A tool not listed here has the wrench. */
const TOOL_ICONS: Partial<Record<string, FluentIcon>> = {
  list_directory: FolderRegular,
  read_text_file: DocumentTextRegular,
  read_image: ImageRegular,
  write_text_file: DocumentEditRegular,
  web_fetch: GlobeRegular,
  web_search: SearchRegular,
  system_info: DesktopRegular,
  [ASK_USER]: ChatBubblesQuestionRegular,
  [SEARCH_HISTORY_TOOL]: HistoryRegular,
};

/** The badge of each risk: its words and its colour. */
const RISK_BADGE: Record<
  ToolRisk,
  { label: string; color: "success" | "informative" | "warning" }
> = {
  read: { label: "Read only", color: "success" },
  write: { label: "Changes files", color: "warning" },
  network: { label: "Internet", color: "informative" },
  external: { label: "External", color: "warning" },
};

/** The tools that run a large model on this device for a job that can take minutes. */
const HEAVY_TOOLS: ReadonlySet<string> = new Set([
  GENERATE_IMAGE_TOOL,
  EDIT_IMAGE_TOOL,
  UPSCALE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
]);

const MCP_SOURCE_NOTE = "Comes from an external server you added.";
const DISPATCH_DEFAULT_NOTE = "Dispatch conversations use this unless you change it.";

function iconOf(tool: ToolSpec): FluentIcon {
  if (tool.source === "mcp") return PlugConnectedRegular;
  return TOOL_ICONS[tool.name] ?? WrenchRegular;
}

interface ToolCardProps {
  tool: ToolSpec;
  /** Extra options of this tool, shown under its states (for example the search sources). */
  children?: ReactNode;
}

/**
 * One tool in a compact card: its icon, name and risk, a one-line description (the full text is in the info
 * icon), and two states: one for chats and one for Dispatch conversations, which use their own settings. A
 * Dispatch state never set is On.
 */
export function ToolCard({ tool, children }: ToolCardProps) {
  const label = toolSettingsName(tool.name, tool.serverName);
  // A Dispatch-only tool shows Off in chats whatever is saved, and its Chat control is locked.
  const dispatchOnly = isDispatchOnlyTool(tool.name);
  const state = useToolStore((s) => chatStateOf(tool.name, s.states));
  const setState = useToolStore((s) => s.setState);
  const dispatchState = useToolStore((s) => dispatchStateOf(tool.name, s.dispatchStates));
  const setDispatchState = useToolStore((s) => s.setDispatchState);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);
  const lock = toolCardLock(tool, enabledSearchSources, searchSources);
  const isMcp = tool.source === "mcp";
  const note = TOOL_NOTES[tool.name];
  const choices = toolStateChoices(tool.name);
  const Icon = iconOf(tool);
  const risk = RISK_BADGE[tool.risk];
  const heavy = HEAVY_TOOLS.has(tool.name);
  const help = [tool.description, isMcp ? MCP_SOURCE_NOTE : undefined, note]
    .filter(Boolean)
    .join(" ");

  return (
    <Card size="small" className="tool-card">
      <Flex direction="column" gap="s">
        <Flex align="center" gap="s">
          <span className="tool-card__icon" aria-hidden="true">
            <Icon />
          </span>
          <div className="flex-grow tool-card__heading">
            <CardTitle className="tool-card__name" title={label}>
              {label}
            </CardTitle>
          </div>
          {isMcp && (
            <Badge appearance="tint" size="small">
              MCP
            </Badge>
          )}
          <Badge appearance="tint" size="small" color={risk.color}>
            {risk.label}
          </Badge>
          {heavy && (
            <Badge appearance="tint" size="small" color="informative">
              Heavy
            </Badge>
          )}
          <InfoTooltip label={`About ${label}`} help={help} />
        </Flex>

        <Secondary className="tool-card__summary">{tool.description}</Secondary>
        {lock.note && <Meta>{lock.note}</Meta>}

        <ToolStateRow
          label="Chat"
          ariaLabel={`Chat access to ${label}`}
          help={dispatchOnly ? DISPATCH_ONLY_REASON : TOOL_STATE_HELP[state]}
          choices={choices}
          value={state}
          disabled={lock.locked || dispatchOnly}
          onChange={(next) => void setState(tool.name, next)}
        />
        <ToolStateRow
          label="Dispatch"
          ariaLabel={`Dispatch access to ${label}`}
          help={`${TOOL_STATE_HELP[dispatchState]} ${DISPATCH_DEFAULT_NOTE}`}
          choices={choices}
          value={dispatchState}
          disabled={lock.locked}
          onChange={(next) => void setDispatchState(tool.name, next)}
        />
        {children}
      </Flex>
    </Card>
  );
}
