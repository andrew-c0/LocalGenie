import { invoke } from "@tauri-apps/api/core";
import type { DispatchSkill, DispatchSkillInput } from "../types";

/** Every Dispatch skill, sorted by name. */
export function listDispatchSkills(): Promise<DispatchSkill[]> {
  return invoke("dispatch_skill_list");
}

/** Creates a skill (a null id) or updates the one with the id. Resolves with the saved skill; rejects with the reason. */
export function saveDispatchSkill(skill: DispatchSkillInput): Promise<DispatchSkill> {
  return invoke("dispatch_skill_save", { skill });
}

/** Removes a skill. Conversations that already attached it keep their copy. */
export function deleteDispatchSkill(id: string): Promise<void> {
  return invoke("dispatch_skill_delete", { id });
}
