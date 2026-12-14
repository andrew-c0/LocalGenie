import { useAppDetails } from "../../../hooks/useAppDetails";
import { useChatStore } from "../../../stores/chatStore";
import { useRamEstimateStore } from "../../../stores/ramEstimateStore";
import {
  benchmarkFigure,
  chatFigure,
  firstTokenText,
  type StatText,
  speedText,
} from "../../../utils/modelPerformance";
import { type MemoryText, memoryText } from "../../../utils/modelProfile";
import type { ModelEngine } from "../../../utils/modelSettings";
import { useContextMemory } from "../../shell/SystemUsage/useContextMemory";
import { useBenchmarkRead } from "./useBenchmarkRead";

/** The three stat tiles of the profile card. */
export interface ProfileFigures {
  speed: StatText;
  firstToken: StatText;
  memory: MemoryText;
}

/**
 * The figures the stat tiles show for one model. Speed and first token come from this model's benchmark, else its
 * newest chat reply. Memory is the stored RAM estimate for the window in the field.
 *
 * @param windowTokens the context window the model runs with, or null while it is not known
 */
export function useProfileFigures(
  modelName: string,
  settingsKey: string,
  engine: ModelEngine,
  compute: string | undefined,
  windowTokens: number | null,
): ProfileFigures {
  const { runs, read } = useBenchmarkRead();
  const sessions = useChatStore((s) => s.sessions);
  const stored = useRamEstimateStore((s) => s.ramByModel[settingsKey]);
  // A QAIRT bundle's window is fixed, so only the stored share is used for it.
  const kvBytes = useContextMemory(engine === "qairt" ? null : modelName, windowTokens, true);
  const totalBytes = useAppDetails().data?.platform.totalMemoryBytes ?? null;

  // Until the runs are read, the benchmark side is empty, so a chat reply can still show.
  const figure = benchmarkFigure(runs, settingsKey, compute) ?? chatFigure(sessions, settingsKey);

  return {
    speed: speedText(figure, read),
    firstToken: firstTokenText(figure, read),
    memory: memoryText(stored, kvBytes, totalBytes),
  };
}
