import { useEffect, useState } from "react";
import { resolveModelRun } from "../../../services/chatRun";
import { useModelStore } from "../../../stores/modelStore";
import type { SystemPromptBlock } from "../../../types";

/**
 * The loaded model's own system blocks, as a conversation's requests send them (read the way its turn reads them,
 * see `resolveModelRun`). Empty while they load and when no model is loaded. Read again when the loaded model changes.
 */
export function useModelPromptBlocks(sessionId: string): SystemPromptBlock[] {
  const activeModelId = useModelStore((s) => s.activeModelId);
  const [loaded, setLoaded] = useState<{ sessionId: string; blocks: SystemPromptBlock[] } | null>(
    null,
  );

  useEffect(() => {
    if (!activeModelId) return;
    let cancelled = false;
    resolveModelRun(sessionId)
      .then((run) => {
        if (!cancelled) setLoaded({ sessionId, blocks: run.systemBlocks });
      })
      .catch((err: unknown) => {
        console.warn("[dispatch] Could not read the model's system prompt:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, activeModelId]);

  if (!activeModelId || loaded?.sessionId !== sessionId) return [];
  return loaded.blocks;
}
