import type { ToolFilter } from "./playgroundModelsCatalog";
import { isSpeechHubTool, SPEECH_TOOLS_SUBTITLE } from "./speechHub";

/**
 * The view of the Playground models page: the curated models with their installed state, or the Hugging Face
 * models of the tools that have them. It lives in the URL as `?source=huggingface`; no `source` is Recommended.
 */
export type PlaygroundModelsSource = "recommended" | "huggingface";

/** The view a `?source=` value names. Anything but `huggingface` is Recommended. */
export function playgroundModelsSourceOf(value: string | null): PlaygroundModelsSource {
  return value === "huggingface" ? "huggingface" : "recommended";
}

/**
 * The page's URL with one view or tool changed and the other kept. The default values (Recommended, All tools)
 * are left out of the URL.
 */
export function playgroundViewParams(
  current: URLSearchParams,
  change: { source?: PlaygroundModelsSource; tool?: ToolFilter },
): URLSearchParams {
  const next = new URLSearchParams(current);
  if (change.tool !== undefined) {
    if (change.tool === "all") next.delete("tool");
    else next.set("tool", change.tool);
  }
  if (change.source !== undefined) {
    if (change.source === "recommended") next.delete("source");
    else next.set("source", change.source);
  }
  return next;
}

/**
 * The name of the second view, the one not in Recommended: GitHub for the speech tabs, whose models come from the
 * sherpa-onnx releases, and Hugging Face for the others. The URL keeps `huggingface` either way.
 */
export function hubSourceLabelOf(tool: ToolFilter): string {
  return isSpeechHubTool(tool) ? "GitHub" : "Hugging Face";
}

/** The page's subtitle: the route's own on the other tabs, and one that names no Hugging Face on the speech tabs. */
export function playgroundSubtitleOf(tool: ToolFilter, routeDescription: string): string {
  return isSpeechHubTool(tool) ? SPEECH_TOOLS_SUBTITLE : routeDescription;
}
