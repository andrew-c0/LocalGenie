import { useState } from "react";
import { useContextWindowForScope } from "../../../hooks/useContextWindowForScope";
import { useDispatchSkillStore } from "../../../stores/dispatchSkillStore";
import type { AttachedSkill, DispatchSkill } from "../../../types";
import { SKILLS_MAX_ATTACHED } from "../../../utils/dispatchSkillLimits";
import { pickedSkillsOf } from "../../../utils/dispatchSkills";

/** What the new-conversation picker shows and the skills it would attach. */
export interface SkillPicks {
  loaded: boolean;
  loadError: unknown;
  /** Reads the skill list again, after a failed read. */
  retry: () => Promise<void>;
  /** Every saved skill, on or off: the picker lists them all, and the off ones cannot be picked. */
  skills: DispatchSkill[];
  /** The skills that are on: the only ones that can be attached. */
  available: DispatchSkill[];
  /** The ids picked for the next conversation. */
  pickedIds: string[];
  /** Replaces the picked ids. Ids past the attach limit are dropped. */
  setPickedIds: (ids: string[]) => void;
  /** The picked skills as the conversation keeps them (name and text). */
  attached: AttachedSkill[];
  /** The window the skills are measured against, in tokens: the Dispatch window, or the model's. Null when unknown. */
  windowTokens: number | null;
}

/**
 * The skill picks of a new conversation: the enabled skills, which of them are picked, and the window they are
 * measured against (the Dispatch window, as a conversation runs with it). Picks are a draft; they are copied into
 * the conversation when it is created.
 */
export function useSkillPicks(): SkillPicks {
  const skills = useDispatchSkillStore((s) => s.skills);
  const loaded = useDispatchSkillStore((s) => s.loaded);
  const loadError = useDispatchSkillStore((s) => s.loadError);
  const load = useDispatchSkillStore((s) => s.load);
  const windowTokens = useContextWindowForScope("dispatch");
  const [pickedIds, setDraftIds] = useState<string[]>([]);

  const available = skills.filter((skill) => skill.enabled);
  const attached = pickedSkillsOf(available, pickedIds);

  const setPickedIds = (ids: string[]) => setDraftIds(ids.slice(0, SKILLS_MAX_ATTACHED));

  return {
    loaded,
    loadError,
    retry: load,
    skills,
    available,
    pickedIds,
    setPickedIds,
    attached,
    windowTokens,
  };
}
