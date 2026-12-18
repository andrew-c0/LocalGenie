import { useCallback, useEffect, useState } from "react";
import type { ToolSwitches } from "../components/ChatInput/ToolsChip/ToolsChipPanel/ToolsChipPanel";
import { stopSummary } from "../services/chatCompaction";
import { retryPrompt, submitPrompt, userPrompt } from "../services/chatSend";
import * as geniex from "../services/geniex";
import { abortToolLoop } from "../services/toolLoop";
import { useChatStore } from "../stores/chatStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useModelStore } from "../stores/modelStore";
import { useToolStore } from "../stores/toolStore";
import { canSubmitChat, messagesNote } from "../utils/chatSubmit";
import { replyBelongsTo, summaryBelongsTo } from "../utils/streamOwner";
import { useCliLock } from "./useCliLock";
import { useConversationMessages } from "./useConversationMessages";
import { type FileInput, useFileInput } from "./useFileInput";

const NO_SWITCHES: readonly string[] = [];

/** What the chat's message field reads and does: the draft, its files, Send and Stop. */
interface ChatSend {
  /** The open chat. Null when no conversation is open. */
  activeSessionId: string | null;
  text: string;
  setText: (text: string) => void;
  /** The files of the next message, and the attach menu that picks them. */
  files: FileInput;
  /** The open chat's tool switches, for the tools popup. */
  toolSwitches: ToolSwitches;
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
  /** The input is off: a reply or summary is in progress, or a Dispatch turn runs. */
  locked: boolean;
  /** The reason the CLI is missing, or null when it is installed. */
  cliLock: string | null;
  serverRunning: boolean;
  /** Send is allowed now: there is text or a file, and nothing locks the field. */
  canSend: boolean;
  /** Why the messages are not ready (loading, or the read failed). Null once they are loaded. */
  loadNote: string | null;
}

/**
 * The chat's send, stop and retry logic. The composer renders from what it returns; the send path itself (history,
 * compaction, retry) is in `services/chatSend`, and a stop cancels only work this chat owns.
 */
export function useChatSend(): ChatSend {
  const [text, setText] = useState("");
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const compacting = useChatStore((s) => s.compacting);
  const activeStream = useChatStore((s) => s.activeStream);
  const toolRunSessionId = useChatStore((s) => s.toolRunSessionId);
  const compactingSessionId = useChatStore((s) => s.compactingSessionId);
  const retryFromMessageId = useChatStore((s) => s.retryFromMessageId);
  const setRetryFromMessageId = useChatStore((s) => s.setRetryFromMessageId);
  const serverStatus = useModelStore((s) => s.serverStatus);
  const switchedOff =
    useToolStore((s) => (activeSessionId ? s.chatDisabled[activeSessionId] : undefined)) ??
    NO_SWITCHES;
  const setChatToolEnabled = useToolStore((s) => s.setChatToolEnabled);
  const toolSwitches: ToolSwitches = {
    sessionId: activeSessionId,
    disabled: switchedOff,
    onToggle: (toolName, enabled) => {
      if (activeSessionId) setChatToolEnabled(activeSessionId, toolName, enabled);
    },
  };
  const files = useFileInput("chat", switchedOff);
  const { pending, clearPending } = files;
  /** Nothing is sent before the conversation's messages are read: a send writes onto them. */
  const messageLoad = useConversationMessages(activeSessionId);
  const messagesReady = messageLoad.status === "loaded";
  /** Without the GenieX CLI nothing can be sent. The reason is shown in the Send tooltip. */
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
  const canSend = (text.trim() !== "" || pending.length > 0) && submitReady && messagesReady;

  const send = useCallback(async () => {
    const content = text.trim();
    if ((!content && pending.length === 0) || !activeSessionId || !submitReady || !messagesReady) {
      return;
    }
    await submitPrompt(activeSessionId, userPrompt(content, pending), pending, () => {
      setText("");
      clearPending();
    });
  }, [text, pending, clearPending, activeSessionId, submitReady, messagesReady]);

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
    files,
    toolSwitches,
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
    loadNote: messagesNote(messageLoad.status),
  };
}
