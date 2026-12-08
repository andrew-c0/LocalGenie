import type { ChatToolCall, ToolDefinition, ToolSpec } from "../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "./appTools";
import { SEARCH_HISTORY_TOOL } from "./searchHistory";
import { readsPrivateData, type ToolState } from "./toolAccess";
import { parseJsonObject } from "./toolRecords";

export const DISPATCH_NOTES = "dispatch_notes";

/** The notes a conversation keeps, in characters. A longer text is cut. */
export const NOTES_MAX_CHARS = 1500;

/** The one tool a Dispatch turn adds to the registry tools. It is not in the registry. */
export const NOTES_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: DISPATCH_NOTES,
    description:
      "Replace your notes for this conversation with this text: your plan, findings, and anything the user asks you to remember or compare later. Keep it short; you see it at every turn. In a scheduled task the notes are kept for the next run.",
    parameters: {
      type: "object",
      properties: { text: { type: "string", description: "The whole notes text." } },
      required: ["text"],
    },
  },
};

/** True for the Dispatch tool, which is not in the tool registry. */
export function isDispatchTool(name: string): boolean {
  return name === DISPATCH_NOTES;
}

export type NotesParse = { ok: true; text: string } | { ok: false; error: string };

/**
 * The text of a `dispatch_notes` call. Missing or wrong arguments are a failed result that names what was
 * expected, so the model can call again.
 */
export function parseNotesCall(call: Pick<ChatToolCall, "arguments">): NotesParse {
  const args = parseJsonObject(call.arguments);
  if (typeof args?.text === "string") return { ok: true, text: args.text };
  return { ok: false, error: `Invalid arguments for ${DISPATCH_NOTES}: expected a "text" text.` };
}

/** The notes text as stored: the first NOTES_MAX_CHARS characters. */
export function cutNotes(text: string): string {
  return Array.from(text).slice(0, NOTES_MAX_CHARS).join("");
}

/** The result text of a `dispatch_notes` call that succeeded. */
export const NOTES_SAVED_TEXT = "Notes saved.";

/** The note under an Off tool's switch in a Dispatch conversation. */
export const DISPATCH_OFF_REASON = "Off in the Dispatch settings. Change it in Settings > Tools";

/** The note under a Request approval tool's switch in a Dispatch conversation. */
export const ASKS_BEFORE_USE_NOTE = "Asks before each use";

/**
 * The note a Dispatch conversation shows under a tool's switch, by the tool's Dispatch state: Off says how
 * to turn it on, Request approval says it asks, On has no note.
 */
export function dispatchToolNote(state: ToolState): string | null {
  if (state === "off") return DISPATCH_OFF_REASON;
  if (state === "ask") return ASKS_BEFORE_USE_NOTE;
  return null;
}

/** The Dispatch state of a tool the user has not set in Settings > Tools. Dispatch tools are On by default. */
export const DISPATCH_DEFAULT_STATE: ToolState = "on";

/**
 * Tools whose Dispatch default is not On. A tool that changes files, runs a model for a long job, or reads past
 * conversations starts Off in Dispatch until the user turns it on.
 */
const DISPATCH_DEFAULT_STATES: Record<string, ToolState> = {
  write_text_file: "off",
  [SEARCH_HISTORY_TOOL]: "off",
  [GENERATE_IMAGE_TOOL]: "off",
  [EDIT_IMAGE_TOOL]: "off",
  [UPSCALE_IMAGE_TOOL]: "off",
  [SPEAK_TEXT_TOOL]: "off",
  [TRANSCRIBE_AUDIO_TOOL]: "off",
  [READ_TEXT_IMAGE_TOOL]: "off",
};

/** The Dispatch state of a tool with nothing saved: its entry in `DISPATCH_DEFAULT_STATES`, else On. */
export function dispatchDefaultState(name: string): ToolState {
  return DISPATCH_DEFAULT_STATES[name] ?? DISPATCH_DEFAULT_STATE;
}

/**
 * The state a tool has in Dispatch: the Dispatch state the user set in Settings > Tools, else its default (On,
 * or Off for the tools in `DISPATCH_DEFAULT_STATES`). A tool added later, and an MCP tool, is On until the user
 * sets it.
 */
export function dispatchStateOf(
  name: string,
  dispatchStates: Record<string, ToolState>,
): ToolState {
  return dispatchStates[name] ?? dispatchDefaultState(name);
}

/** The Dispatch state of every listed tool, with the default applied. Used where a whole map is read. */
export function effectiveDispatchStates(
  names: readonly string[],
  dispatchStates: Record<string, ToolState>,
): Record<string, ToolState> {
  return Object.fromEntries(names.map((name) => [name, dispatchStateOf(name, dispatchStates)]));
}

/** Shown when a read tool and a network tool can both run: a page could make the conversation send what it read. */
export const RISK_WARNING =
  "This conversation can read files or past conversations, and reach the internet. A page it opens could try to make it send what it read. Switch one off if you do not need both.";

/**
 * True when a registry tool is offered to a conversation: its Dispatch state is On or Request approval, and the
 * conversation has it switched on. An Off tool is never offered. `state` is the tool's Dispatch state.
 */
export function conversationMayUse(state: ToolState, switchedOnHere: boolean): boolean {
  return state !== "off" && switchedOnHere;
}

/**
 * The names a conversation is recorded with at creation: the tools whose Dispatch state is On or Request
 * approval, not switched off in the draft. `states` is the Dispatch state of each tool.
 */
export function allowedToolNames(
  tools: readonly ToolSpec[],
  states: Record<string, ToolState>,
  switchedOff: readonly string[],
): string[] {
  return tools
    .filter((tool) => (states[tool.name] ?? "off") !== "off" && !switchedOff.includes(tool.name))
    .map((tool) => tool.name);
}

/** Shown when a write tool can run: a page could make the conversation change files it should not. */
export const WRITE_WARNING =
  "This conversation can change files in the folders you allowed. Switch Write file off if you do not need it.";

/**
 * True when the names include a tool that reads the user's files or past conversations (see `readsPrivateData`) and a
 * network tool. The conversation then shows the warning. A "read" tool with no private data (system info, say) does
 * not count.
 */
export function riskWarning(tools: readonly ToolSpec[], offered: readonly string[]): boolean {
  const offeredTools = tools.filter((tool) => offered.includes(tool.name));
  const readsPrivate = offeredTools.some(readsPrivateData);
  const reachesNetwork = offeredTools.some((tool) => tool.risk === "network");
  return readsPrivate && reachesNetwork;
}

/**
 * The warning texts a conversation shows for its offered tools, joined: the read-and-network warning, and the
 * write warning when a tool that writes files is offered. Null when none applies.
 */
export function riskWarningText(
  tools: readonly ToolSpec[],
  offered: readonly string[],
): string | null {
  const offeredTools = tools.filter((tool) => offered.includes(tool.name));
  const texts: string[] = [];
  if (riskWarning(tools, offered)) texts.push(RISK_WARNING);
  if (offeredTools.some((tool) => tool.risk === "write")) texts.push(WRITE_WARNING);
  return texts.length > 0 ? texts.join(" ") : null;
}

/** The tools popup's title count, for example "Tools for this conversation, 3 active". */
export function conversationToolsLabel(activeCount: number): string {
  return `Tools for this conversation, ${activeCount} active`;
}
