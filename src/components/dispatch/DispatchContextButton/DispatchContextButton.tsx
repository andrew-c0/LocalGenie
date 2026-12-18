import { useContextWindowForScope } from "../../../hooks/useContextWindowForScope";
import { useMessagesLoaded } from "../../../hooks/useConversationMessages";
import { useDispatchToolDefinitions } from "../../../hooks/useDispatchToolDefinitions";
import { useSessionMessages } from "../../../hooks/useSessionMessages";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import type { DispatchTask } from "../../../types";
import { contextMessagesOf } from "../../../utils/contextMessages";
import { dispatchContextBreakdown } from "../../../utils/dispatchContextBreakdown";
import { memoryInUse, memoryOnFor } from "../../../utils/dispatchMemory";
import { ContextButton } from "../../ui/ContextButton/ContextButton";
import { useSessionToolSwitches } from "../ConversationView/useSessionToolSwitches";
import { useModelPromptBlocks } from "./useModelPromptBlocks";

interface DispatchContextButtonProps {
  task: DispatchTask;
}

/**
 * The context of an open Dispatch conversation's next request, as a button in the composer's row. Its popover lists
 * what fills it: the Dispatch rules, the model's prompt, the tools, the skills, the memory, the notes and the
 * conversation. Every figure is an estimate. The window may not be known yet, and the button still shows the tokens.
 */
export function DispatchContextButton({ task }: DispatchContextButtonProps) {
  const messages = useSessionMessages(task.sessionId);
  const messagesLoaded = useMessagesLoaded(task.sessionId);
  const windowTokens = useContextWindowForScope("dispatch");
  const modelBlocks = useModelPromptBlocks(task.sessionId);
  const switches = useSessionToolSwitches(task.sessionId);
  const memoryEnabled = useDispatchMemoryStore((s) => s.enabled);
  const tools = useDispatchToolDefinitions(switches.disabled, memoryOnFor(task, memoryEnabled));

  // The breakdown counts the conversation's messages, so it is shown once they are read.
  if (!messagesLoaded) return null;
  const breakdown = dispatchContextBreakdown({
    windowTokens,
    modelBlocks,
    tools,
    skills: task.skills,
    memory: memoryInUse(task, memoryEnabled),
    notes: task.notes,
    messages: contextMessagesOf(messages),
  });

  return (
    <ContextButton
      breakdown={breakdown}
      description="Dispatch rules, the model's prompt, the tools, the skills, the memory, the notes and the conversation."
    />
  );
}
