import type { ToolSpec } from "../types";
import { ASK_MAX_OPTIONS, ASK_MIN_OPTIONS, ASK_USER } from "./askUser";

/**
 * The tools the app itself provides. They join the registry list from the backend and are run in the app: the
 * backend never sees their calls. A tool the registry already lists keeps its registry entry.
 */
export const ASK_USER_SPEC: ToolSpec = {
  id: ASK_USER,
  name: ASK_USER,
  description:
    "Ask the user a question and show 2 to 4 answers as buttons they can click. Use it instead of writing a question in your reply whenever you need the user's decision, preference, confirmation or a fact you do not have: for example which option to pick, whether to go ahead, or a missing detail such as a place, a date or a format. Ask before you do work that depends on the answer; do not guess. Do not use it for questions a tool can answer. The user may also type their own answer. Your reply ends when you call this, and the answer comes as the user's next message.",
  parameters: {
    type: "object",
    properties: {
      question: {
        type: "string",
        description: "The question, in full, as you would ask it in your reply.",
      },
      options: {
        type: "array",
        items: { type: "string" },
        minItems: ASK_MIN_OPTIONS,
        maxItems: ASK_MAX_OPTIONS,
        description:
          "2 to 4 short, distinct answers the user is likely to pick, most likely first.",
      },
    },
    required: ["question", "options"],
  },
  risk: "read",
  source: "native",
};

/** The app's own tools, in the order they are listed. */
export const APP_TOOLS: readonly ToolSpec[] = [ASK_USER_SPEC];

/** The registry list with the app's own tools added after it. A tool the registry already lists is not added twice. */
export function withAppTools(registry: ToolSpec[]): ToolSpec[] {
  const listed = new Set(registry.map((tool) => tool.name));
  return [...registry, ...APP_TOOLS.filter((tool) => !listed.has(tool.name))];
}
