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
import { useToolStore } from "../../../../stores/toolStore";
import type { ToolSpec } from "../../../../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "../../../../utils/appTools";
import { ASK_USER } from "../../../../utils/askUser";
import {
  DISPATCH_ONLY_REASON,
  isDispatchOnlyTool,
  SEARCH_HISTORY_TOOL,
} from "../../../../utils/searchHistory";
import { toolCardLock } from "../../../../utils/toolCardLock";
import type { ToolScope } from "../../../../utils/toolScope";
import { toolSettingsName } from "../../../../utils/toolSettingsNames";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { ToolBadges } from "./ToolBadges/ToolBadges";
import { ToolExtras } from "./ToolExtras";
import { ToolStateControl } from "./ToolStateControl";
import "./ToolRow.css";

/** The extra line a tool's row keeps in its info icon, beside the description. */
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

const MCP_SOURCE_NOTE = "Comes from an external server you added.";

function iconOf(tool: ToolSpec): FluentIcon {
  if (tool.source === "mcp") return PlugConnectedRegular;
  return TOOL_ICONS[tool.name] ?? WrenchRegular;
}

interface ToolRowProps {
  tool: ToolSpec;
  /** The conversations the row's control sets: chats or Dispatch. */
  scope: ToolScope;
}

/**
 * The info icon's text for a tool: what it does, then the notes that say what it touches or costs.
 */
function toolHelp(tool: ToolSpec): string {
  const parts = [
    tool.description,
    tool.source === "mcp" ? MCP_SOURCE_NOTE : undefined,
    TOOL_NOTES[tool.name],
  ];
  return parts.filter(Boolean).join(" ");
}

/**
 * One tool as a row: its icon, name, badges and what it does in the info icon, with its Off / Ask / On control
 * for the scope at the end. Its options (search sources, a model picker) sit in a nested group under it. A tool
 * whose settings cannot be offered now is locked, and its row says why; a Dispatch-only tool says so in chats.
 */
export function ToolRow({ tool, scope }: ToolRowProps) {
  const label = toolSettingsName(tool.name, tool.serverName);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);
  const lock = toolCardLock(tool, enabledSearchSources, searchSources);
  const dispatchOnlyInChats = scope === "chat" && isDispatchOnlyTool(tool.name);
  const Icon = iconOf(tool);

  return (
    <div>
      <SettingsRowCard
        title={label}
        help={toolHelp(tool)}
        icon={<Icon />}
        badges={<ToolBadges tool={tool} />}
        message={lock.note ?? (dispatchOnlyInChats ? DISPATCH_ONLY_REASON : null)}
        messageTone={lock.note ? "warning" : "neutral"}
      >
        <ToolStateControl
          tool={tool}
          label={label}
          scope={scope}
          disabled={lock.locked || dispatchOnlyInChats}
        />
      </SettingsRowCard>
      <ToolExtras tool={tool} />
    </div>
  );
}
