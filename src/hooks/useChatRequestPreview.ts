import { useEffect, useState } from "react";
import { resolveModelRun } from "../services/chatRun";
import { toolsForRun } from "../services/toolLoop";
import { useModelStore } from "../stores/modelStore";
import { useToolStore } from "../stores/toolStore";
import type { SystemPromptBlock, ToolDefinition } from "../types";

/** What a chat's next request sends besides its messages: the model's system blocks and the tools the chat offers. */
export interface ChatRequestPreview {
  systemBlocks: SystemPromptBlock[];
  tools: ToolDefinition[];
}

const NOTHING_SENT: ChatRequestPreview = { systemBlocks: [], tools: [] };

/**
 * What a chat's next request sends besides its messages, read the way the send reads it (`resolveModelRun` and
 * `toolsForRun`). Empty while they load, when no model is loaded, and for another chat. Read again when the model or
 * the tool switches that decide the tools change.
 */
export function useChatRequestPreview(sessionId: string): ChatRequestPreview {
  const activeModelId = useModelStore((s) => s.activeModelId);
  const tools = useToolStore((s) => s.tools);
  const states = useToolStore((s) => s.states);
  const chatDisabled = useToolStore((s) => s.chatDisabled);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const searchSources = useToolStore((s) => s.searchSources);
  const allowedFolders = useToolStore((s) => s.allowedFolders);
  const [loaded, setLoaded] = useState<{ sessionId: string; preview: ChatRequestPreview } | null>(
    null,
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: the tool switches are the triggers, the values are read from the stores
  useEffect(() => {
    if (!activeModelId) return;
    let cancelled = false;
    resolveModelRun(sessionId)
      .then(async (run) => {
        const offered = (await toolsForRun(sessionId, run)) ?? [];
        return { systemBlocks: run.systemBlocks, tools: offered };
      })
      .then((preview) => {
        if (!cancelled) setLoaded({ sessionId, preview });
      })
      .catch((err: unknown) => {
        console.warn("[chat] Could not read what the next request sends:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [
    sessionId,
    activeModelId,
    tools,
    states,
    chatDisabled,
    enabledSearchSources,
    searchSources,
    allowedFolders,
  ]);

  if (!activeModelId || loaded?.sessionId !== sessionId) return NOTHING_SENT;
  return loaded.preview;
}
