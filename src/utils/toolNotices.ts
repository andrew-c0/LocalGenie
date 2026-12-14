/** How serious a notice is. Each maps to a Fluent message bar intent of the same name. */
export type ToolNoticeIntent = "info" | "warning" | "error";

/** A line in a tool's one notice place. `open-runtimes` adds a button to Settings > Runtimes. */
export interface ToolNotice {
  intent: ToolNoticeIntent;
  message: string;
  action: "open-runtimes" | null;
}

/** What a tool reports to its notice place. Null entries are skipped. */
export interface ToolNoticeSource {
  /** The runtime is not installed: the message says what to install. */
  runtimeMissing: string | null;
  /** The runtime check itself failed. */
  runtimeError: string | null;
  /** Shown while no model is chosen. */
  pickModel: string | null;
  /** Things the user should know that do not stop the tool, e.g. a picture that is too large. */
  warnings: (string | null)[];
  /** Things that went wrong: a picker or drop refusal, a picture that would not load, a failed job. */
  errors: (string | null)[];
}

function present(values: (string | null)[], intent: ToolNoticeIntent): ToolNotice[] {
  return values
    .filter((message): message is string => message !== null && message !== "")
    .map((message) => ({ intent, message, action: null }));
}

/**
 * The lines of a tool's notice place, in the order the user should read them: a missing runtime first (it blocks
 * everything), then errors, warnings, and the hint to pick a model last.
 */
export function buildToolNotices(source: ToolNoticeSource): ToolNotice[] {
  const runtime: ToolNotice[] = source.runtimeMissing
    ? [{ intent: "warning", message: source.runtimeMissing, action: "open-runtimes" }]
    : [];
  return [
    ...runtime,
    ...present([source.runtimeError], "error"),
    ...present(source.errors, "error"),
    ...present(source.warnings, "warning"),
    ...present([source.pickModel], "info"),
  ];
}
