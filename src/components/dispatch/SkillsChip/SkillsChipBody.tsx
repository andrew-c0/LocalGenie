import { useNavigate } from "react-router-dom";
import { routeById } from "../../../navigation/routeUtils";
import { SKILLS_MAX_ATTACHED } from "../../../utils/dispatchSkillLimits";
import { skillPickerSummary } from "../../../utils/dispatchSkills";
import { errorMessage } from "../../../utils/errorMessage";
import { Flex } from "../../ui/Flex/Flex";
import { MultiSelectDropdown } from "../../ui/MultiSelectDropdown/MultiSelectDropdown";
import { Meta } from "../../ui/Typography/Typography";
import { SkillPickerNotice } from "../SkillPickerNotice/SkillPickerNotice";
import { ContextBudgetLine } from "./ContextBudgetLine";
import type { SkillPicks } from "./useSkillPicks";
import "./SkillsChipBody.css";

// Dispatch skills are edited on the Dispatch page of Inference & Sampling.
const DISPATCH_SETTINGS_PATH =
  routeById("settings-inference-dispatch")?.path ?? "/settings/inference/dispatch";

interface SkillsChipBodyProps {
  picks: SkillPicks;
  /** The tools switched off in the new conversation's draft, which the budget line leaves out. */
  switchedOff: readonly string[];
}

/**
 * The skills chip's panel: a multi-select of the skills that are on (at most 8), and the tokens they take with the
 * share of the window when it is known. A total over 15% of the window is warned about, not blocked here; the turn
 * then refuses to run (see `skillsBudgetReason`). Under them, the budget of the rules, the tools and the skills. A
 * failed read offers a retry, and no skill on links to Settings.
 */
export function SkillsChipBody({ picks, switchedOff }: SkillsChipBodyProps) {
  const navigate = useNavigate();

  if (!picks.loaded) {
    if (picks.loadError === null) return null;
    return (
      <SkillPickerNotice
        message="Could not load the Dispatch skills."
        detail={errorMessage(picks.loadError)}
        actionLabel="Try again"
        onAction={() => void picks.retry()}
      />
    );
  }

  if (picks.available.length === 0) {
    return (
      <SkillPickerNotice
        message="No Dispatch skills are on."
        actionLabel="Manage skills in Settings"
        actionAppearance="subtle"
        onAction={() => navigate(DISPATCH_SETTINGS_PATH)}
      />
    );
  }

  const summary = skillPickerSummary(picks.attached, picks.windowTokens);

  return (
    <Flex direction="column" gap="s">
      <Meta>Up to {SKILLS_MAX_ATTACHED} skills.</Meta>
      {/* Inline: the chip's popover would close on a click in a portal. */}
      <MultiSelectDropdown
        ariaLabel="Skills for this conversation"
        placeholder="Pick skills"
        options={picks.available.map((skill) => ({
          value: skill.id,
          label: skill.name,
          description: skill.description,
        }))}
        selected={picks.pickedIds}
        onChange={picks.setPickedIds}
        max={SKILLS_MAX_ATTACHED}
        inlinePopup
      />
      {picks.attached.length > 0 && (
        <Meta className={summary.overLimit ? "skills-chip-body__warning" : undefined}>
          {summary.text}
        </Meta>
      )}
      <ContextBudgetLine
        skills={picks.attached}
        switchedOff={switchedOff}
        windowTokens={picks.windowTokens}
      />
    </Flex>
  );
}
