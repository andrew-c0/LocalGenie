import { invoke } from "@tauri-apps/api/core";
import type {
  SearchSourceInfo,
  ToolResult,
  ToolResultAttachment,
  ToolSpec,
  WatchRun,
} from "../types";

/** Every tool the registry knows, with its risk and source. The only wrapper of the tool commands. */
export async function listTools(): Promise<ToolSpec[]> {
  return invoke("tool_list");
}

/** Every web search source the backend knows, in its order. The source list is local; no network call. */
export async function listSearchSources(): Promise<SearchSourceInfo[]> {
  return invoke("web_search_sources");
}

/**
 * Run one tool call. `args` is the raw JSON string the model sent. `allowedFolders` limits the file
 * tools to the folders the user allowed; `enabledSearchSources` limits `web_search` to the sources the
 * user turned on (null when not given). `resultMaxChars` (optional) caps the result's length; it is sent only when
 * given, so the backend default applies otherwise. `renderPages` (optional) says whether `web_fetch` may render a
 * JavaScript page in a hidden window; it is sent only when given, so the backend default (on) applies otherwise.
 * `ignoreRobots` (optional) tells `web_fetch` to read a page without checking its robots.txt; it is sent only when
 * given (missing means false in the backend). `watch` (optional) names the scheduled Dispatch run the call belongs to, so
 * `web_fetch` can report what changed since the previous run; it is sent as `watchScope` and `watchRun` only when given.
 * A failed call comes back as `ok: false`, not as a rejection.
 */
export async function executeTool(
  name: string,
  args: string,
  allowedFolders: string[],
  enabledSearchSources: string[] | null = null,
  resultMaxChars?: number,
  renderPages?: boolean,
  ignoreRobots?: boolean,
  watch?: WatchRun,
): Promise<ToolResult> {
  const raw: RawToolResult = await invoke("tool_execute", {
    name,
    arguments: args,
    allowedFolders,
    options: {
      enabledSearchSources,
      ...(resultMaxChars === undefined ? {} : { resultMaxChars }),
      ...(renderPages === undefined ? {} : { renderPages }),
      ...(ignoreRobots === undefined ? {} : { ignoreRobots }),
      ...(watch === undefined ? {} : { watchScope: watch.scope, watchRun: watch.run }),
    },
  });
  return toToolResult(raw);
}

/** A result as the backend sends it. Its attachment is not checked yet. */
type RawToolResult = Omit<ToolResult, "attachment"> & { attachment?: unknown };

/** True for an attachment with the path, name and MIME type the chat needs to read the file again. */
function isToolResultAttachment(value: unknown): value is ToolResultAttachment {
  return (
    typeof value === "object" &&
    value !== null &&
    "path" in value &&
    typeof value.path === "string" &&
    value.path !== "" &&
    "name" in value &&
    typeof value.name === "string" &&
    "mime" in value &&
    typeof value.mime === "string"
  );
}

/** The result as the app uses it. An attachment that is not a complete file reference is dropped. */
export function toToolResult(raw: RawToolResult): ToolResult {
  const { attachment, ...rest } = raw;
  return isToolResultAttachment(attachment) ? { ...rest, attachment } : rest;
}

/**
 * Checks that a file a model names may be read by a tool: inside the folders the user allowed for file tools.
 * Resolves with the checked full path. Rejects with a readable reason (outside the folders, no folders allowed,
 * or the file is gone); the caller shows it to the model.
 */
export async function checkToolInputFile(path: string): Promise<string> {
  return invoke<string>("tool_check_input_file", { path });
}

/**
 * Open a file the write tool wrote, in its default app. Rejects with the reason (for example a program, which
 * LocalGenie does not open); the caller shows it.
 */
export async function openWrittenFile(path: string): Promise<void> {
  return invoke("tool_open_written_file", { path });
}

/** Show a file the write tool wrote in Explorer, with the file selected. Rejects when the file is gone. */
export async function revealWrittenFile(path: string): Promise<void> {
  return invoke("tool_reveal_written_file", { path });
}
