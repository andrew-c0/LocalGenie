import { create } from "zustand";
import {
  deleteDispatchSkill,
  listDispatchSkills,
  saveDispatchSkill,
} from "../services/dispatchSkills";
import type { DispatchSkill, DispatchSkillInput } from "../types";

interface DispatchSkillState {
  /** Every Dispatch skill, sorted by name. Empty until loaded. */
  skills: DispatchSkill[];
  /** True once the list has been read. */
  loaded: boolean;
  /** The load failure, kept as the raw error. Null when the last load worked or has not failed. */
  loadError: unknown;
  /** Reads the skill list. Safe to call again to retry. */
  load: () => Promise<void>;
  /** Creates or updates a skill and puts it into the list. Rejects with the backend's reason when it is not saved. */
  save: (input: DispatchSkillInput) => Promise<DispatchSkill>;
  /** Removes a skill from the list. Rejects when it cannot be removed. */
  remove: (id: string) => Promise<void>;
}

/** Sorts skills by name, as the backend lists them. */
function byName(a: DispatchSkill, b: DispatchSkill): number {
  return a.name.localeCompare(b.name);
}

/** The list with `skill` in place of the one with its id, or with it added when it is new. Sorted by name. */
export function withSkill(skills: readonly DispatchSkill[], skill: DispatchSkill): DispatchSkill[] {
  const others = skills.filter((item) => item.id !== skill.id);
  return [...others, skill].sort(byName);
}

/** The list without the skill with this id. */
export function withoutSkill(skills: readonly DispatchSkill[], id: string): DispatchSkill[] {
  return skills.filter((item) => item.id !== id);
}

/** The Dispatch skills Settings edits. Conversations copy the skills they attach, so this list is read by Settings and the picker only. */
export const useDispatchSkillStore = create<DispatchSkillState>((set, get) => ({
  skills: [],
  loaded: false,
  loadError: null,

  load: async () => {
    try {
      const skills = await listDispatchSkills();
      set({ skills: [...skills].sort(byName), loaded: true, loadError: null });
    } catch (err) {
      console.warn("[dispatch] Could not load the skills:", err);
      set({ loadError: err });
    }
  },

  save: async (input) => {
    const saved = await saveDispatchSkill(input);
    set({ skills: withSkill(get().skills, saved) });
    return saved;
  },

  remove: async (id) => {
    await deleteDispatchSkill(id);
    set({ skills: withoutSkill(get().skills, id) });
  },
}));
