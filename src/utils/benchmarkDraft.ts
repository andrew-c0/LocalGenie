import type {
  BenchmarkFile,
  BenchmarkMatchRule,
  BenchmarkPrompt,
  BenchmarkSuite,
  BenchmarkSuiteMode,
} from "../types";

/** What the prompt form holds. A new prompt starts from `promptDraftOf(null)`. */
export interface PromptDraft {
  name: string;
  description: string;
  text: string;
  matchRule: BenchmarkMatchRule;
  keywords: string[];
  files: BenchmarkFile[];
}

/** One step of a suite as the form holds it. */
export interface SuiteStepDraft {
  id: string;
  promptId: string;
  /** Extra files for this step. The prompt's own files are shown separately. */
  files: BenchmarkFile[];
}

/** What the suite form holds. A new suite starts from `suiteDraftOf(null)`. */
export interface SuiteDraft {
  name: string;
  description: string;
  mode: BenchmarkSuiteMode;
  warmupRuns: number;
  repetitions: number;
  steps: SuiteStepDraft[];
}

export function promptDraftOf(prompt: BenchmarkPrompt | null): PromptDraft {
  return {
    name: prompt?.name ?? "",
    description: prompt?.description ?? "",
    text: prompt?.text ?? "",
    matchRule: prompt?.matchRule ?? "any",
    keywords: prompt?.keywords ?? [],
    files: prompt?.files ?? [],
  };
}

export function suiteDraftOf(suite: BenchmarkSuite | null): SuiteDraft {
  return {
    name: suite?.name ?? "",
    description: suite?.description ?? "",
    mode: suite?.mode ?? "conversation",
    warmupRuns: suite?.warmupRuns ?? 1,
    repetitions: suite?.repetitions ?? 3,
    steps: (suite?.steps ?? []).map((step) => ({
      id: step.id,
      promptId: step.promptId,
      files: step.files,
    })),
  };
}

function sameStrings(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function fileIds(files: readonly BenchmarkFile[]): string[] {
  return files.map((file) => file.id);
}

/** True when the prompt form differs from the saved prompt (or from an empty prompt, for a new one). */
export function isPromptDraftDirty(draft: PromptDraft, saved: BenchmarkPrompt | null): boolean {
  const base = promptDraftOf(saved);
  return (
    draft.name !== base.name ||
    draft.description !== base.description ||
    draft.text !== base.text ||
    draft.matchRule !== base.matchRule ||
    !sameStrings(draft.keywords, base.keywords) ||
    !sameStrings(fileIds(draft.files), fileIds(base.files))
  );
}

function sameStep(a: SuiteStepDraft, b: SuiteStepDraft): boolean {
  return (
    a.id === b.id && a.promptId === b.promptId && sameStrings(fileIds(a.files), fileIds(b.files))
  );
}

/** True when the suite form differs from the saved suite (or from an empty suite, for a new one). */
export function isSuiteDraftDirty(draft: SuiteDraft, saved: BenchmarkSuite | null): boolean {
  const base = suiteDraftOf(saved);
  return (
    draft.name !== base.name ||
    draft.description !== base.description ||
    draft.mode !== base.mode ||
    draft.warmupRuns !== base.warmupRuns ||
    draft.repetitions !== base.repetitions ||
    draft.steps.length !== base.steps.length ||
    draft.steps.some((step, index) => {
      const other = base.steps[index];
      return other === undefined || !sameStep(step, other);
    })
  );
}

/**
 * The keyword list with one more keyword. A blank entry, or one that matches a keyword already there
 * (ignoring case), leaves the list as it is. Always returns a new array.
 */
export function addKeyword(keywords: readonly string[], entry: string): string[] {
  const keyword = entry.trim();
  if (!keyword) return [...keywords];
  const lower = keyword.toLowerCase();
  if (keywords.some((existing) => existing.toLowerCase() === lower)) return [...keywords];
  return [...keywords, keyword];
}

/** The list with the item at `index` moved by `delta` places. Moving past either end leaves the order as it is. */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const next = [...list];
  const target = index + delta;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
