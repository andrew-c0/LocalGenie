import { SD_CPP_RUNTIME_ID } from "./playground";
import { GENIEX_RUNTIME_ID } from "./runtimeSpecifics";
import { SHERPA_RUNTIME_ID } from "./speech";

/** What an engine is for, in plain words, for the setup's engine cards. */
export interface RuntimeRole {
  /** The role name the card leads with, e.g. "Chat engine". */
  role: string;
  /** What it runs, one line. */
  runs: string;
  /** Needed by the next setup step. Only the chat engine is. */
  required: boolean;
}

/** The engines by runtime id, in the order the setup shows them. The chat engine comes first. */
const ENGINE_ROLES: readonly (RuntimeRole & { id: string })[] = [
  {
    id: GENIEX_RUNTIME_ID,
    role: "Chat engine",
    runs: "Chat models, Dispatch and the Playground OCR tab, on the CPU, GPU or NPU.",
    required: true,
  },
  {
    id: SD_CPP_RUNTIME_ID,
    role: "Image engine",
    runs: "Playground text to image, image to image and image upscaling, on the CPU.",
    required: false,
  },
  {
    id: SHERPA_RUNTIME_ID,
    role: "Speech engine",
    runs: "Playground speech to text, text to speech (with voice cloning) and audio clean-up, on the CPU.",
    required: false,
  },
];

/** The role of a runtime by its id, or null for a runtime the setup does not know. */
export function runtimeRoleOf(runtimeId: string): RuntimeRole | null {
  const engine = ENGINE_ROLES.find((entry) => entry.id === runtimeId);
  if (!engine) return null;
  return { role: engine.role, runs: engine.runs, required: engine.required };
}

/** The position of a runtime in the setup's engine order. Unknown runtimes sort after the known ones. */
export function engineOrderOf(runtimeId: string): number {
  const index = ENGINE_ROLES.findIndex((entry) => entry.id === runtimeId);
  return index === -1 ? ENGINE_ROLES.length : index;
}

/** The runtime ids in the setup's engine order: the known engines first, in their order, then any others as given. */
export function orderedEngineIds(runtimeIds: readonly string[]): string[] {
  return [...runtimeIds].sort((a, b) => engineOrderOf(a) - engineOrderOf(b));
}

/** Engines split into the one the next setup step needs and the optional ones, each in the setup's order. */
export function groupEngines<T extends { id: string }>(
  engines: readonly T[],
): {
  required: T[];
  optional: T[];
} {
  const ordered = [...engines].sort((a, b) => engineOrderOf(a.id) - engineOrderOf(b.id));
  return {
    required: ordered.filter((engine) => runtimeRoleOf(engine.id)?.required === true),
    optional: ordered.filter((engine) => runtimeRoleOf(engine.id)?.required !== true),
  };
}
