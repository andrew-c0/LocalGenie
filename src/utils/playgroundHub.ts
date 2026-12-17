import type { ModelListRowData } from "./modelListRow";
import { recommendationDetail } from "./modelRecommendations";
import type { ToolFilter } from "./playgroundModelsCatalog";

/**
 * The Playground tools whose models come from a hub: the two image tools, OCR and upscaling (Hugging Face repos), and
 * the three speech tools (the sherpa-onnx GitHub releases). The Hugging Face view of the Playground models page lists
 * them; every other tool shows "not available yet".
 */
const HUB_TOOLS = [
  "imageGeneration",
  "imageToImage",
  "ocr",
  "stt",
  "tts",
  "audioToAudio",
  "upscale",
] as const;

export type HubTool = (typeof HUB_TOOLS)[number];

/** The id prefix of a Playground model added from a hub: `hub:` then the repo and file, or the release asset. */
export const HUB_MODEL_PREFIX = "hub:";

/** The reason a Hugging Face repo cannot be used before its access is approved. */
export const NEEDS_ACCESS_REASON = "Needs access approval on Hugging Face";

/** True for a tool whose models can come from Hugging Face. */
export function isHubTool(tool: ToolFilter): tool is HubTool {
  return HUB_TOOLS.some((hubTool) => hubTool === tool);
}

/**
 * The tool the Hugging Face view opens on. A tool named in the URL is kept. Without one (All tools, which that view
 * does not show), the first hub tool that has results is taken; the first one when none has results yet.
 */
export function hubToolOf(
  requested: ToolFilter,
  resultCounts: Record<HubTool, number>,
): ToolFilter {
  if (requested !== "all") return requested;
  return HUB_TOOLS.find((tool) => resultCounts[tool] > 0) ?? HUB_TOOLS[0];
}

/** The Hugging Face view of the Playground models page on a tool's tab (its URL, kept in the page's params). */
export function hubViewPathOf(tool: ToolFilter): string {
  return `/models/playground?source=huggingface&tool=${tool}`;
}

/**
 * The address of a Hugging Face repo's detail page in a tool. The repo is encoded, so its slash stays in one
 * segment: `/models/playground/<tool>/hub/<owner%2Fname>`.
 */
export function hubPlaygroundPathOf(tool: ToolFilter, repo: string): string {
  return `/models/playground/${tool}/hub/${encodeURIComponent(repo)}`;
}

/** The reason a repo cannot run in its tool, shown at the front of its row, and the row greyed. The row can still be opened. */
export function withSupportReason(row: ModelListRowData, reason: string | null): ModelListRowData {
  if (!reason) return row;
  return { ...row, facts: recommendationDetail([reason, row.facts]), unavailable: true };
}
