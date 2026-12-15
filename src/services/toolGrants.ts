import { invoke } from "@tauri-apps/api/core";
import type { ToolGrant, ToolGrantKey } from "../types";

/** Every saved tool grant, of every conversation. The only wrapper of the tool grant commands. */
export async function listToolGrants(): Promise<ToolGrant[]> {
  return invoke("tool_grant_list_all");
}

/** Saves a grant. Saving the same grant twice is harmless. */
export async function addToolGrant(grant: ToolGrantKey): Promise<void> {
  await invoke("tool_grant_add", {
    sessionId: grant.sessionId,
    toolName: grant.toolName,
    target: grant.target,
  });
}

/** Removes a grant. Removing one that is not saved is harmless. */
export async function removeToolGrant(grant: ToolGrantKey): Promise<void> {
  await invoke("tool_grant_remove", {
    sessionId: grant.sessionId,
    toolName: grant.toolName,
    target: grant.target,
  });
}
