import type { AttachmentKind } from "../types";
import { kindsReadBy } from "./attachments";
import { conversationMayUse, dispatchStateOf } from "./dispatchTools";
import type { ToolState } from "./toolAccess";
import { transcribeAvailable } from "./transcribeInput";

/**
 * Which file-reading tools are on in a conversation, and so which kinds of file it can take. A chat reads its chat
 * states; a Dispatch conversation reads its Dispatch states. Pure: the services and the composer pass the settings in.
 */

/** The conversation a file is sent in: a chat, or a Dispatch conversation. Each reads its own tool states. */
export type ConversationScope = "chat" | "dispatch";

/** The saved tool states the file rules read: the chat's and Dispatch's. */
export interface FileToolSettings {
  states: Record<string, ToolState>;
  dispatchStates: Record<string, ToolState>;
}

/**
 * True when a tool is on in a conversation of the scope: its state there is On or Request approval, and the conversation
 * has it switched on (`switchedOff` lists the tools switched off there). A Dispatch tool with no state of its own uses
 * the Dispatch default.
 */
export function toolOnIn(
  scope: ConversationScope,
  toolName: string,
  settings: FileToolSettings,
  switchedOff: readonly string[],
): boolean {
  const switchedOn = !switchedOff.includes(toolName);
  if (scope === "dispatch") {
    return conversationMayUse(dispatchStateOf(toolName, settings.dispatchStates), switchedOn);
  }
  return transcribeAvailable(settings.states[toolName] ?? "off", switchedOn);
}

/** The kinds of file a conversation can take: each kind whose reader tool is on in it. */
export function readableKindsFor(
  scope: ConversationScope,
  settings: FileToolSettings,
  switchedOff: readonly string[],
): ReadonlySet<AttachmentKind> {
  return kindsReadBy((toolName) => toolOnIn(scope, toolName, settings, switchedOff));
}
