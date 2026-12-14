import type { StoredModelSettings, SystemPromptBlock } from "../types";

/** Inputs that change between sends. Passed in so composition stays testable. */
export interface PromptContext {
  readFile: (path: string) => Promise<string>;
}

export interface ComposedPrompt {
  /** The system prompt sent to the server. Empty when no block contributes text. */
  prompt: string;
  /** Names of attached files that could not be read. Those blocks are left out. */
  skipped: string[];
}

/** The block kinds this version knows. Any other kind (such as the removed date and platform blocks) is dropped. */
const KNOWN_BLOCK_KINDS: readonly string[] = ["text", "file"];

/** Rough token count from text length, about 4 characters per token. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Human-readable file size, for example "512 B" or "1.5 KB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Whether removing a block needs a confirmation: a file always does (it is detached from the prompt), and a text
 * block does when it holds text. An empty text block can be removed without asking.
 */
export function removalNeedsConfirm(block: SystemPromptBlock): boolean {
  return block.kind === "file" || block.text.trim() !== "";
}

function isKnownBlock(block: unknown): block is SystemPromptBlock {
  return (
    typeof block === "object" &&
    block !== null &&
    "kind" in block &&
    typeof block.kind === "string" &&
    KNOWN_BLOCK_KINDS.includes(block.kind)
  );
}

/**
 * The blocks this version can use. Saved settings may still hold blocks of a kind that was removed; they are
 * dropped here, so old prompts keep working without them and nothing is migrated in the database.
 */
export function knownBlocks(blocks: readonly unknown[]): SystemPromptBlock[] {
  return blocks.filter(isKnownBlock);
}

/** Wraps a file's contents with delimiters so the model can tell where the file starts and ends. */
export function fileSection(name: string, contents: string): string {
  return `--- file: ${name} ---\n${contents.trim()}\n--- end of file ---`;
}

/**
 * Builds the system prompt for one send. Blocks keep their order and are joined by a blank line.
 * Empty text blocks are skipped. A file that cannot be read is skipped and reported in `skipped`.
 */
export async function composeSystemPrompt(
  blocks: SystemPromptBlock[],
  ctx: PromptContext,
): Promise<ComposedPrompt> {
  const parts: string[] = [];
  const skipped: string[] = [];
  for (const block of knownBlocks(blocks)) {
    switch (block.kind) {
      case "text":
        if (block.text.trim()) parts.push(block.text.trim());
        break;
      case "file":
        try {
          parts.push(fileSection(block.name, await ctx.readFile(block.path)));
        } catch {
          skipped.push(block.name);
        }
        break;
    }
  }
  return { prompt: parts.join("\n\n"), skipped };
}

/**
 * The blocks a model's settings describe. Saved settings from before blocks existed hold one
 * `systemPrompt` string, which becomes a single text block. Blocks of a removed kind are dropped.
 */
export function blocksOf(settings: Pick<StoredModelSettings, "systemPrompt" | "systemBlocks">) {
  if (settings.systemBlocks) return knownBlocks(settings.systemBlocks);
  if (settings.systemPrompt?.trim()) {
    return [{ id: "legacy-text", kind: "text" as const, text: settings.systemPrompt }];
  }
  return [];
}

/**
 * Settings with `systemBlocks` filled in from the legacy `systemPrompt`. The legacy field is
 * dropped, so the next save writes blocks only.
 */
export function withSystemBlocks(settings: StoredModelSettings): StoredModelSettings {
  const { systemPrompt: _legacy, ...rest } = settings;
  return { ...rest, systemBlocks: blocksOf(settings) };
}
