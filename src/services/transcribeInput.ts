import { useToolStore } from "../stores/toolStore";
import type { AttachmentKind, Message } from "../types";
import { referenceKindsFor } from "../utils/attachments";
import { type ConversationScope, readableKindsFor } from "../utils/fileTools";
import { WAV_INPUT_RULE } from "../utils/transcribeInput";
import type { HistoryOptions } from "./chatHistory";
import { loadModelCapabilities } from "./models";
import { checkInputFile, type InputFileCheck } from "./toolInputFile";

/** The file a `transcribe_audio` call reads, or the reason the model is told instead. */
export type TranscribeInput = InputFileCheck;

const NO_SWITCHES: readonly string[] = [];

/**
 * The file a `transcribe_audio` call reads: a WAV file, checked with the shared file rules (see `checkInputFile`).
 * Never rejects.
 */
export function checkTranscribeInput(
  path: string,
  messages: readonly Message[],
): Promise<TranscribeInput> {
  return checkInputFile(path, messages, WAV_INPUT_RULE);
}

/**
 * The kinds of file a conversation's file-reading tools read now: pictures while the OCR tool is on, audio while the
 * transcription tool is on. The scope picks the tool states (chat or Dispatch), and the conversation's switches apply.
 */
export function readableKindsIn(
  sessionId: string,
  scope: ConversationScope = "chat",
): ReadonlySet<AttachmentKind> {
  const tools = useToolStore.getState();
  return readableKindsFor(scope, tools, tools.chatDisabled[sessionId] ?? NO_SWITCHES);
}

/**
 * The history options of a conversation's request. Each kind its reader tool reads gets a line with its path. A kind the
 * model cannot take goes as that line only, not as content. Nothing changes when no reader tool is on.
 */
export async function historyOptionsFor(
  sessionId: string,
  modelId: string | null,
  scope: ConversationScope = "chat",
): Promise<HistoryOptions> {
  const readable = readableKindsIn(sessionId, scope);
  if (readable.size === 0) return {};
  const entries = modelId ? await loadModelCapabilities(modelId).catch(() => null) : null;
  return { pathLinesFor: readable, asReference: referenceKindsFor(readable, entries) };
}
