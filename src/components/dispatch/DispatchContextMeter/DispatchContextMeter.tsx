import { Button, Popover, PopoverSurface, PopoverTrigger } from "@fluentui/react-components";
import { useContextWindow } from "../../../hooks/useContextWindow";
import { useDispatchToolDefinitions } from "../../../hooks/useDispatchToolDefinitions";
import { useSessionMessages } from "../../../hooks/useSessionMessages";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import type { DispatchTask } from "../../../types";
import { contextMessagesOf } from "../../../utils/contextMessages";
import { dispatchContextBreakdown } from "../../../utils/dispatchContextBreakdown";
import { memoryInUse, memoryOnFor } from "../../../utils/dispatchMemory";
import { formatWhole } from "../../../utils/format";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import { ContextBreakdown } from "../ContextBreakdown/ContextBreakdown";
import { useSessionToolSwitches } from "../ConversationView/useSessionToolSwitches";
import { useModelPromptBlocks } from "./useModelPromptBlocks";

interface DispatchContextMeterProps {
  task: DispatchTask;
}

/**
 * The context use of an open Dispatch conversation, in the breadcrumb row: the share of the window the next request
 * fills. Its popover lists what fills it (the rules, the model's prompt, the tools, the skills, the notes and the
 * conversation) with a thin bar. Every figure is an estimate. Renders nothing when the window is not known.
 */
export function DispatchContextMeter({ task }: DispatchContextMeterProps) {
  const messages = useSessionMessages(task.sessionId);
  const windowTokens = useContextWindow("dispatch");
  const modelBlocks = useModelPromptBlocks(task.sessionId);
  const switches = useSessionToolSwitches(task.sessionId);
  const memoryEnabled = useDispatchMemoryStore((s) => s.enabled);
  const tools = useDispatchToolDefinitions(switches.disabled, memoryOnFor(task, memoryEnabled));

  if (windowTokens === null) return null;
  const breakdown = dispatchContextBreakdown({
    windowTokens,
    modelBlocks,
    tools,
    skills: task.skills,
    memory: memoryInUse(task, memoryEnabled),
    notes: task.notes,
    messages: contextMessagesOf(messages),
  });
  const label = `Context ${breakdown.percentUsed}% of ${formatWhole(windowTokens)} tokens`;

  return (
    <Popover positioning="below-end">
      <PopoverTrigger disableButtonEnhancement>
        <Button type="button" size="small" appearance="subtle" title={label} aria-label={label}>
          Context {breakdown.percentUsed}%
        </Button>
      </PopoverTrigger>
      <PopoverSurface>
        <Flex direction="column" gap="s">
          <BodyStrong>Context for the next request</BodyStrong>
          <Meta>
            Dispatch rules, the model's prompt, the tools, the skills, the memory, the notes and the
            conversation.
          </Meta>
          <ContextBreakdown breakdown={breakdown} />
        </Flex>
      </PopoverSurface>
    </Popover>
  );
}
