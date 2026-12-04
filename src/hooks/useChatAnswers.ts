import { useCallback } from "react";
import { submitPrompt, userPrompt } from "../services/chatSend";
import { useChatStore } from "../stores/chatStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useModelStore } from "../stores/modelStore";
import { canSubmitChat } from "../utils/chatSubmit";
import { useCliLock } from "./useCliLock";

/** The chat's quick replies: whether an answer to a question can be sent now, and the send itself. */
export interface ChatAnswers {
  canAnswer: boolean;
  onAnswer: (text: string) => Promise<boolean>;
}

/**
 * An answer to a question the model asked in the open chat. It is sent as the composer sends a typed message, with the
 * same history and no files, and only when the composer can send now. The composer's draft is left as it is.
 */
export function useChatAnswers(): ChatAnswers {
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const compacting = useChatStore((s) => s.compacting);
  const dispatchRunning = useDispatchStore((s) => s.runningTaskId !== null);
  const serverRunning = useModelStore((s) => s.serverStatus.running);
  const cliLock = useCliLock();
  const canAnswer =
    activeSessionId !== null &&
    canSubmitChat({ busy: isStreaming || compacting, dispatchRunning, cliLock, serverRunning });

  const onAnswer = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (activeSessionId === null || !canAnswer || content === "") return false;
      return submitPrompt(activeSessionId, userPrompt(content, []), []);
    },
    [activeSessionId, canAnswer],
  );

  return { canAnswer, onAnswer };
}
