import { useCallback, useEffect, useState } from "react";
import { pickAttachment, readAttachment } from "../services/attachments";
import { stopSummary } from "../services/chatCompaction";
import { retryPrompt, submitPrompt, userPrompt } from "../services/chatSend";
import * as geniex from "../services/geniex";
import { abortToolLoop } from "../services/toolLoop";
import { useChatStore } from "../stores/chatStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useModelStore } from "../stores/modelStore";
import { useToolStore } from "../stores/toolStore";
import type { AttachmentKind, CapabilityEntry } from "../types";
import { TRANSCRIBE_AUDIO_TOOL } from "../utils/appTools";
import { MAX_ATTACHMENTS_PER_MESSAGE, type PendingAttachment } from "../utils/attachments";
import { canSubmitChat } from "../utils/chatSubmit";
import { replyBelongsTo, summaryBelongsTo } from "../utils/streamOwner";
import { toast } from "../utils/toast";
import { transcribeAvailable } from "../utils/transcribeInput";
import { useActiveModelEntries } from "./useActiveModelEntries";
import { useCliLock } from "./useCliLock";

/** What the chat's message field reads and does: the draft, its files, Send and Stop. */
export interface ChatSend {
  /** The open chat. Null when no conversation is open. */
  activeSessionId: string | null;
  text: string;
  setText: (text: string) => void;
  /** Files picked for the next message. Sent with it, then cleared. */
  pending: PendingAttachment[];
  /** The active model's scan results, which decide the attachment kinds it can take. */
  modelEntries: CapabilityEntry[] | null;
  /** The transcription tool is on for this chat: audio may be attached to a model that cannot take it. */
  transcribeOn: boolean;
  /** Picks a file of one kind from the attach menu and reads it for the next message. */
  attach: (kind: AttachmentKind) => Promise<void>;
  removePending: (id: string) => void;
  /** Sends the draft as a new message of the open chat. */
  send: () => Promise<void>;
  /** Stops the reply or the summary this chat owns. */
  stop: () => Promise<void>;
  /** Stop replaces Send: this chat owns a reply or a summary. */
  showStop: boolean;
  /** The owned work is a summary (Stop reads "Stop summarising"). */
  ownsSummary: boolean;
  /** A reply or a summary is in progress, in this chat or another. */
  busy: boolean;
  /** A Dispatch turn uses the model. */
  dispatchRunning: boolean;
  /** The input is off: busy, a Dispatch turn, no GenieX CLI, or the server is stopped. */
  locked: boolean;
  /** The reason the CLI is missing, or null when it is installed. */
  cliLock: string | null;
  serverRunning: boolean;
  /** Send is allowed now: there is text or a file, and nothing locks the field. */
  canSend: boolean;
}

/**
 * The chat's send, stop and retry logic. The composer renders from what it returns; the send path itself (history,
 * compaction, retry) is in `services/chatSend`, and a stop cancels only work this chat owns.
 */
export function useChatSend(): ChatSend {
  const [text, setText] = useState("");
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const compacting = useChatStore((s) => s.compacting);
  const activeStream = useChatStore((s) => s.activeStream);
  const toolRunSessionId = useChatStore((s) => s.toolRunSessionId);
  const compactingSessionId = useChatStore((s) => s.compactingSessionId);
  const retryFromMessageId = useChatStore((s) => s.retryFromMessageId);
  const setRetryFromMessageId = useChatStore((s) => s.setRetryFromMessageId);
  const serverStatus = useModelStore((s) => s.serverStatus);
  const activeModelId = useModelStore((s) => s.activeModelId);
  const modelEntries = useActiveModelEntries(activeModelId);
  const transcribeState = useToolStore((s) => s.states[TRANSCRIBE_AUDIO_TOOL] ?? "off");
  const transcribeSwitchedOn = useToolStore(
    (s) =>
      activeSessionId !== null && s.isToolEnabledInChat(activeSessionId, TRANSCRIBE_AUDIO_TOOL),
  );
  const transcribeOn = transcribeAvailable(transcribeState, transcribeSwitchedOn);
  /** Without the GenieX CLI nothing can be sent. The reason is shown under the field. */
  const cliLock = useCliLock();
  /** A reply or a summary is in progress, in this chat or another. The input waits. */
  const busy = isStreaming || compacting;
  /** A Dispatch turn uses the model. The input stays off until that turn ends. */
  const dispatchRunning = useDispatchStore((s) => s.runningTaskId !== null);
  const locked = busy || dispatchRunning;
  const submitReady = canSubmitChat({
    busy,
    dispatchRunning,
    cliLock,
    serverRunning: serverStatus.running,
  });
  /** Stop is offered only for work this chat owns: its reply (or its tool run) or its summary. */
  const ownsReply = replyBelongsTo(activeStream, toolRunSessionId, activeSessionId);
  const ownsSummary =
    activeSessionId !== null && summaryBelongsTo(compactingSessionId, activeSessionId);
  const showStop = ownsReply || ownsSummary;
  const canSend = (text.trim() !== "" || pending.length > 0) && submitReady;

  const attach = useCallback(
    async (kind: AttachmentKind) => {
      if (pending.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
        toast.info(
          "Attachment limit",
          `A message takes up to ${MAX_ATTACHMENTS_PER_MESSAGE} files. Remove one to add another.`,
        );
        return;
      }
      try {
        const path = await pickAttachment(kind);
        if (!path) return;
        const file = await readAttachment(path);
        setPending((files) => [...files, { ...file, id: crypto.randomUUID() }]);
      } catch (err) {
        toast.error("Attachment failed", String(err));
      }
    },
    [pending.length],
  );

  const removePending = useCallback((id: string) => {
    setPending((files) => files.filter((f) => f.id !== id));
  }, []);

  const send = useCallback(async () => {
    const content = text.trim();
    if ((!content && pending.length === 0) || !activeSessionId || !submitReady) return;
    await submitPrompt(activeSessionId, userPrompt(content, pending), pending, () => {
      setText("");
      setPending([]);
    });
  }, [text, pending, activeSessionId, submitReady]);

  /**
   * The ownership is read from the store now, so a stream of another conversation (a Dispatch turn, or another
   * chat) is never cancelled from here. A reply's tool loop stops too, so no further request or tool call runs.
   */
  const stop = useCallback(async () => {
    if (activeSessionId === null) return;
    const chat = useChatStore.getState();
    try {
      if (summaryBelongsTo(chat.compactingSessionId, activeSessionId)) {
        await stopSummary();
        return;
      }
      if (!replyBelongsTo(chat.activeStream, chat.toolRunSessionId, activeSessionId)) return;
      abortToolLoop(activeSessionId);
      await geniex.cancelChatCompletion();
    } catch (err) {
      console.error("Failed to stop generation:", err);
    }
  }, [activeSessionId]);

  /** Retry. The request is cleared at once, so it runs once. */
  useEffect(() => {
    if (!retryFromMessageId || !activeSessionId || locked) return;
    const messageId = retryFromMessageId;
    setRetryFromMessageId(null);
    void retryPrompt(activeSessionId, messageId);
  }, [retryFromMessageId, activeSessionId, locked, setRetryFromMessageId]);

  return {
    activeSessionId,
    text,
    setText,
    pending,
    modelEntries,
    transcribeOn,
    attach,
    removePending,
    send,
    stop,
    showStop,
    ownsSummary,
    busy,
    dispatchRunning,
    locked,
    cliLock,
    serverRunning: serverStatus.running,
    canSend,
  };
}
