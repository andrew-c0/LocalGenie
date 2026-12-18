import { messagesOf } from "../stores/chatStore";
import { useToolStore } from "../stores/toolStore";
import type { ChatToolCall, ToolApproval } from "../types";
import { attachmentGate } from "../utils/attachments";
import { errorMessage } from "../utils/errorMessage";
import {
  failedCallOutcome,
  noVisionOutcome,
  resultOutcome,
  type ToolOutcome,
  toolImageRef,
} from "../utils/toolLoop";
import { activeSourceIds } from "../utils/webSearchSources";
import { conversationImageResult } from "./conversationImage";
import { loadModelCapabilities } from "./models";
import type { RunRules } from "./toolRunRules";
import { executeTool } from "./tools";

// Runs one allowed tool call through the backend, with its result shaped into a chat outcome (including images).

/**
 * Runs a call with the saved folders. A `read_image` of a picture the conversation holds is read from its stored
 * path instead (see `conversationImageResult`). A thrown error becomes an error outcome, so the model still gets a
 * result. A successful image result is kept only when the model may receive images. The result is capped at
 * `resultMaxChars` when the run sets a budget (a Dispatch conversation); a chat passes none. The saved
 * "Read pages that need JavaScript" setting goes with every call, for both chats and Dispatch; only `web_fetch` reads it.
 * `ignoreRobots` and `watch` go with every call too: set by a Dispatch run, undefined (not sent) for a chat.
 */
export async function runCall(
  call: ChatToolCall,
  approval: ToolApproval,
  modelId: string | null,
  rules: RunRules,
): Promise<ToolOutcome> {
  try {
    const tools = useToolStore.getState();
    const result =
      (await conversationImageResult(call.name, call.arguments, messagesOf(rules.sessionId))) ??
      (await executeTool(
        call.name,
        call.arguments,
        tools.allowedFolders,
        activeSourceIds(tools.enabledSearchSources, tools.searchSources),
        rules.resultMaxChars,
        tools.renderPages,
        rules.ignoreRobots,
        rules.watch,
      ));
    const { attachment } = result;
    if (!result.ok || attachment === undefined) return resultOutcome(result, approval);
    if (!(await mayReceiveImages(modelId))) return noVisionOutcome(result, approval);
    return {
      ...resultOutcome(result, approval),
      attachments: [toolImageRef(attachment, crypto.randomUUID())],
    };
  } catch (err) {
    return failedCallOutcome(errorMessage(err), approval);
  }
}

/** True when the model's settings scan confirms it can view images. No model, or no readable scan, means no. */
export async function mayReceiveImages(modelId: string | null): Promise<boolean> {
  if (!modelId) return false;
  const entries = await loadModelCapabilities(modelId).catch(() => null);
  return attachmentGate("image", entries).allowed;
}
