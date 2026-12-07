import { useState } from "react";
import { useContextWindow } from "../../../hooks/useContextWindow";
import { useDispatchSkillStore } from "../../../stores/dispatchSkillStore";
import type { AttachedSkill, DispatchSkill } from "../../../types";
import { canAttachSkill } from "../../../utils/dispatchSkillLimits";
import { pickedSkillsOf } from "../../../utils/dispatchSkills";

/** What the new-conversation picker shows and the skills it would attach. */
export interface SkillPicks {
  loaded: boolean;
  loadError: unknown;
  /** Reads the skill list again, after a failed read. */
  retry: () => Promise<void>;
  /** The skills that are on: the only ones the picker offers. */
  available: DispatchSkill[];
  /** The ids picked for the next conversation. */
  pickedIds: string[];
  /** Picks or unpicks a skill. Picking stops at the attach limit. */
  toggle: (id: string) => void;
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
  const windowTokens = useContextWindow("dispatch");
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  const available = skills.filter((skill) => skill.enabled);
  const attached = pickedSkillsOf(available, pickedIds);

  const toggle = (id: string) => {
    setPickedIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return canAttachSkill(attached.length) ? [...current, id] : current;
    });
  };

  return {
    loaded,
    loadError,
    retry: load,
    available,
    pickedIds,
    toggle,
    attached,
    windowTokens,
  };
}
