import type { ModelLoadParams } from "./models";

// Settings shapes: sampling settings, system prompt blocks, chat settings and background behaviour.

/** Per-request sampling settings, sent with each chat completion. */
export interface GenerationSettings {
  temperature?: number;
  topP?: number;
  topK?: number;
  minP?: number;
  repetitionPenalty?: number;
  presencePenalty?: number;
  frequencyPenalty?: number;
  maxTokens?: number;
  seed?: number;
  /** Thinking mode, sent as `enable_think`. Thinking stays inline in the reply text. */
  think?: boolean;
  /** GBNF grammar for constrained output. Empty means unconstrained. */
  grammarString?: string;
  /** Legacy single-text system prompt. Read as one text block, never written back. */
  systemPrompt?: string;
  /** Ordered system prompt blocks. Resolved into `systemPrompt` on every send. */
  systemBlocks?: SystemPromptBlock[];
}

/** One part of a system prompt. File blocks are read at send time. */
export type SystemPromptBlock =
  | { id: string; kind: "text"; text: string }
  | { id: string; kind: "file"; path: string; name: string; size?: number };

/** Settings for one chat request: sampling plus the load parameters the server keys its cache on. */
export type ChatSettings = GenerationSettings & ModelLoadParams;

/** Background behaviour: whether closing the window keeps the app in the tray, and whether it starts with Windows. */
export interface BackgroundSettings {
  keepRunningInTray: boolean;
  startWithWindows: boolean;
}
