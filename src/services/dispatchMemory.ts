import { invoke } from "@tauri-apps/api/core";
import type { DispatchMemory, DispatchMemoryInput } from "../types";
import { getPreference, setPreference } from "./database";

/** The saved "Use memory in Dispatch" switch. Missing reads as on, the default. */
export const DISPATCH_MEMORY_ENABLED_KEY = "dispatch_memory_enabled";

/** Every memory entry and suggestion, oldest first. */
export function listDispatchMemory(): Promise<DispatchMemory[]> {
  return invoke("dispatch_memory_list");
}

/** Adds an entry (a null id) or edits the one with the id. Saving a suggestion accepts it. Resolves with the saved entry. */
export function saveDispatchMemory(memory: DispatchMemoryInput): Promise<DispatchMemory> {
  return invoke("dispatch_memory_save", { memory });
}

/**
 * Suggests a fact a conversation noticed. Returns the suggestion, or the existing entry when the same fact is already
 * there. Rejects with the backend's reason (for example, too many suggestions).
 */
export function suggestDispatchMemory(
  content: string,
  sourceTaskId: string,
): Promise<DispatchMemory> {
  return invoke("dispatch_memory_suggest", { content, sourceTaskId });
}

/** Removes an entry, or rejects a suggestion. */
export function deleteDispatchMemory(id: string): Promise<void> {
  return invoke("dispatch_memory_delete", { id });
}

/** The saved switch. Null when it was never set; the store reads null as on. */
export function loadDispatchMemoryEnabled(): Promise<boolean | null> {
  return getPreference<boolean>(DISPATCH_MEMORY_ENABLED_KEY);
}

/** Saves the switch as a preference. */
export function saveDispatchMemoryEnabled(enabled: boolean): Promise<void> {
  return setPreference(DISPATCH_MEMORY_ENABLED_KEY, enabled, "boolean");
}
