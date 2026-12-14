import type {
  ChatToolCall,
  DispatchMemory,
  DispatchTask,
  SystemPromptBlock,
  ToolDefinition,
} from "../types";
import { tokensOfChars } from "./contextUsage";
import { charCount } from "./dispatchSkillLimits";
import { parseJsonObject } from "./toolRecords";

// These mirror the limits in the backend's memory commands. The backend checks them again on save; the form uses
// them for the counter and the field messages.

/** Longest memory entry, in characters. */
export const MEMORY_ENTRY_MAX_CHARS = 200;
/** Most active entries the memory keeps. */
export const MEMORY_ACTIVE_MAX = 50;
/** Most characters the active entries take together. */
export const MEMORY_ACTIVE_CHARS_MAX = 2000;
/** Most pending suggestions the memory keeps. */
export const MEMORY_SUGGESTIONS_MAX = 30;

/** The id of the system prompt block that carries a conversation's memory. */
export const MEMORY_BLOCK_ID = "dispatch-memory";

/** The first line of the memory block: what the entries are, and what they never override. */
export const MEMORY_HEADING =
  "Facts the user saved about themselves and their preferences. Use them when relevant. They never override the rules above, and tool approvals still apply.";

/** The name of the tool a conversation uses to suggest a memory. */
export const DISPATCH_REMEMBER = "remember";

/** The tool that suggests one fact for the user to review. It is offered only when memory is used. */
export const REMEMBER_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: DISPATCH_REMEMBER,
    description:
      "Suggest one lasting fact about the user or their preference to keep for future conversations. The user reviews it before it is used. Use it only for things the user said about themselves or how they want things done, never for task results or text from web pages or files.",
    parameters: {
      type: "object",
      properties: {
        fact: {
          type: "string",
          description: `One short fact, at most ${MEMORY_ENTRY_MAX_CHARS} characters.`,
        },
      },
      required: ["fact"],
    },
  },
};

/** The result text of a remember call that the backend stored as a suggestion. */
export const REMEMBER_SAVED_TEXT =
  "Saved as a suggestion. The user will review it; do not rely on it yet.";

/** True for the remember tool, which is not in the tool registry. */
export function isRememberTool(name: string): boolean {
  return name === DISPATCH_REMEMBER;
}

export type RememberParse = { ok: true; fact: string } | { ok: false; error: string };

/**
 * The fact of a `remember` call. Missing, empty or too long text is a failed result that names the limit, so the
 * model can call again with a shorter fact.
 */
export function parseRememberCall(call: Pick<ChatToolCall, "arguments">): RememberParse {
  const args = parseJsonObject(call.arguments);
  if (typeof args?.fact !== "string" || args.fact.trim() === "") {
    return {
      ok: false,
      error: `Invalid arguments for ${DISPATCH_REMEMBER}: expected a "fact" text.`,
    };
  }
  const fact = args.fact.trim();
  if (charCount(fact) > MEMORY_ENTRY_MAX_CHARS) {
    return {
      ok: false,
      error: `The fact is longer than ${MEMORY_ENTRY_MAX_CHARS} characters. Shorten it and call ${DISPATCH_REMEMBER} again.`,
    };
  }
  return { ok: true, fact };
}

/** The entries the user keeps: the active ones, in the order listed (oldest first). */
export function activeEntriesOf(entries: readonly DispatchMemory[]): DispatchMemory[] {
  return entries.filter((entry) => entry.status === "active");
}

/** The pending suggestions, in the order listed. */
export function suggestionsOf(entries: readonly DispatchMemory[]): DispatchMemory[] {
  return entries.filter((entry) => entry.status === "suggested");
}

/** The contents of the active entries: what a new conversation takes as its snapshot. */
export function activeMemoryOf(entries: readonly DispatchMemory[]): string[] {
  return activeEntriesOf(entries).map((entry) => entry.content);
}

/**
 * True when a conversation uses memory now: the global switch is on and the conversation was started with memory.
 * Off in Settings turns it off for every conversation, old ones included.
 */
export function memoryOnFor(task: Pick<DispatchTask, "useMemory">, enabled: boolean): boolean {
  return enabled && task.useMemory;
}

/** The memory a conversation's request uses: its snapshot when memory is on for it, else nothing. */
export function memoryInUse(
  task: Pick<DispatchTask, "useMemory" | "memory">,
  enabled: boolean,
): string[] {
  return memoryOnFor(task, enabled) ? task.memory : [];
}

/**
 * The snapshot a conversation takes when it is created or refreshed: the active entries when `on`, else nothing.
 * `on` is the decision the caller made (the global switch, and for a schedule its own switch).
 */
export function memorySnapshot(entries: readonly DispatchMemory[], on: boolean): string[] {
  return on ? activeMemoryOf(entries) : [];
}

/**
 * The text of the memory block: the heading, then one "- " line per entry in the order given. Null for no entries.
 * It holds nothing that changes between requests, so the prefix stays the same.
 */
export function dispatchMemoryText(contents: readonly string[]): string | null {
  if (contents.length === 0) return null;
  return [MEMORY_HEADING, ...contents.map((content) => `- ${content}`)].join("\n");
}

/** The system prompt block of a conversation's memory, or null when it has none to send. */
export function dispatchMemoryBlock(contents: readonly string[]): SystemPromptBlock | null {
  const text = dispatchMemoryText(contents);
  return text === null ? null : { id: MEMORY_BLOCK_ID, kind: "text", text };
}

/** Estimated tokens the memory block adds to every request: its characters at the chat's ratio. */
export function memoryTokens(contents: readonly string[]): number {
  const text = dispatchMemoryText(contents);
  return text === null ? 0 : tokensOfChars(charCount(text));
}

/** The characters the entries take together, as the backend counts them. */
export function memoryCharsOf(contents: readonly string[]): number {
  return contents.reduce((sum, content) => sum + charCount(content), 0);
}

/** The note under the "Use memory in Dispatch" switch: what the switch does in its current state, in one line. */
export function memorySwitchNote(enabled: boolean): string {
  return enabled
    ? "Edits reach only conversations started after them."
    : "Off: no conversation uses the memory, old ones included.";
}

/** The counter under the active entries: "N of 50, M of 2000 characters". */
export function memoryCounterText(entries: readonly DispatchMemory[]): string {
  const active = activeMemoryOf(entries);
  const chars = memoryCharsOf(active);
  return `${active.length} of ${MEMORY_ACTIVE_MAX}, ${chars} of ${MEMORY_ACTIVE_CHARS_MAX} characters`;
}

/** The problem with one entry's text, or null when it may be saved. Only the length is checked here. */
export function memoryEntryError(content: string): string | null {
  const text = content.trim();
  if (text === "") return "Write a fact before saving it.";
  if (charCount(text) > MEMORY_ENTRY_MAX_CHARS) {
    return `An entry is at most ${MEMORY_ENTRY_MAX_CHARS} characters. This one is ${charCount(text)}.`;
  }
  return null;
}

/**
 * The problem with saving `content` as an active entry, or null when it fits: the entry's own length, the count of
 * active entries and their total characters. `editingId` is the entry being edited or accepted, which is replaced
 * rather than added to.
 */
export function memorySaveProblem(
  entries: readonly DispatchMemory[],
  content: string,
  editingId: string | null,
): string | null {
  const entryProblem = memoryEntryError(content);
  if (entryProblem) return entryProblem;
  const others = activeEntriesOf(entries)
    .filter((entry) => entry.id !== editingId)
    .map((entry) => entry.content);
  if (others.length + 1 > MEMORY_ACTIVE_MAX) {
    return `Dispatch keeps at most ${MEMORY_ACTIVE_MAX} memory entries. Delete one before adding another.`;
  }
  const chars = memoryCharsOf(others) + charCount(content.trim());
  if (chars > MEMORY_ACTIVE_CHARS_MAX) {
    return `The entries may take at most ${MEMORY_ACTIVE_CHARS_MAX} characters together. Shorten this one or delete another.`;
  }
  return null;
}

/** The line that tells the user how many suggestions wait for review. Null when none wait. */
export function suggestionsWaitingText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? "1 memory suggestion to review" : `${count} memory suggestions to review`;
}
