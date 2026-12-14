import { formatBytes } from "./format";
import { diskTotalBytes } from "./modelSize";

/** The three lines of the Models landing's summary: what is installed, what is loaded, what is downloading. */
export interface ModelsSummaryLines {
  installed: string;
  loaded: string;
  downloads: string;
}

/** The loaded line: the first model by name, with a count of the others; a plain text when none is loaded. */
function loadedLineOf(loaded: string[]): string {
  const [first, ...rest] = loaded;
  if (first === undefined) return "No model is loaded on the server";
  if (rest.length === 0) return first;
  return `${first} and ${rest.length} more`;
}

/** The downloads line: the labels of the downloads in progress, or a text when none runs. */
function downloadsLineOf(labels: string[]): string {
  return labels.length === 0 ? "Nothing is downloading" : labels.join(", ");
}

/**
 * The summary lines on the Models landing. The disk use adds the sizes that can be read; when none can, it says the
 * size is unknown rather than showing zero.
 */
export function modelsSummaryOf(input: {
  installedSizes: string[];
  loaded: string[];
  downloadLabels: string[];
}): ModelsSummaryLines {
  const count = input.installedSizes.length;
  const bytes = diskTotalBytes(input.installedSizes);
  const disk = bytes > 0 ? `${formatBytes(bytes)} on disk` : "size unknown";
  return {
    installed: `${count} ${count === 1 ? "model" : "models"} · ${disk}`,
    loaded: loadedLineOf(input.loaded),
    downloads: downloadsLineOf(input.downloadLabels),
  };
}
