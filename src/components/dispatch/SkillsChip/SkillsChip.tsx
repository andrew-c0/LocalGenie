import { BookRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { routeById } from "../../../navigation/routeUtils";
import { SKILLS_MAX_ATTACHED } from "../../../utils/dispatchSkillLimits";
import { skillPickerSummary, skillsChipLabel } from "../../../utils/dispatchSkills";
import { errorMessage } from "../../../utils/errorMessage";
import { countInUse } from "../../../utils/pickList";
import { skillPickItems } from "../../../utils/skillPickItems";
import { ChipPopover } from "../../ui/ChipPopover/ChipPopover";
import { PickList } from "../../ui/PickList/PickList";
import { Meta } from "../../ui/Typography/Typography";
import { SkillPickerNotice } from "../SkillPickerNotice/SkillPickerNotice";
import { ContextBudgetLine } from "./ContextBudgetLine";
import type { SkillPicks } from "./useSkillPicks";
import "./SkillsChip.css";

// Dispatch skills are edited on the Dispatch page of Inference & Sampling.
const DISPATCH_SETTINGS_PATH =
  routeById("settings-inference-dispatch")?.path ?? "/settings/inference/dispatch";

interface SkillsChipProps {
  picks: SkillPicks;
  /** The tools switched off in the new conversation's draft. */
  switchedOff: readonly string[];
}

/**
 * The skills chip under a new conversation's field: "Skills" with the count attached, and a popup with the shared pick
 * list (at most 8 picked), the skills that are off in Settings under Unavailable, and the budget of the rules, the tools
 * and the skills. A total over 15% of the window is warned about, not blocked here; the turn then refuses to run (see
 * `skillsBudgetReason`). A failed read offers a retry. The picked skills are attached when the conversation starts.
 */
export function SkillsChip({ picks, switchedOff }: SkillsChipProps) {
  const navigate = useNavigate();
  const items = skillPickItems(picks.skills, picks.pickedIds);
  const label = skillsChipLabel(countInUse(items));
  const failed = !picks.loaded && picks.loadError !== null;
  const summary = skillPickerSummary(picks.attached, picks.windowTokens);

  const togglePick = (id: string, checked: boolean) => {
    const others = picks.pickedIds.filter((pickedId) => pickedId !== id);
    picks.setPickedIds(checked ? [...others, id] : others);
  };

  return (
    <ChipPopover
      icon={<BookRegular />}
      text={label}
      label={label}
      heading="Skills for this conversation"
    >
      {failed ? (
        <SkillPickerNotice
          message="Could not load the Dispatch skills."
          detail={errorMessage(picks.loadError)}
          actionLabel="Try again"
          onAction={() => void picks.retry()}
        />
      ) : (
        <PickList
          ariaLabel="Skills for this conversation"
          items={items}
          onToggle={togglePick}
          limit={SKILLS_MAX_ATTACHED}
          notices={
            picks.attached.length > 0 && (
              <Meta className={summary.overLimit ? "skills-chip__warning" : undefined}>
                {summary.text}
              </Meta>
            )
          }
          details={
            <ContextBudgetLine
              skills={picks.attached}
              switchedOff={switchedOff}
              windowTokens={picks.windowTokens}
            />
          }
          emptyText={picks.loaded ? "No Dispatch skills yet." : "Loading skills…"}
          settingsLabel="Manage skills"
          onOpenSettings={() => navigate(DISPATCH_SETTINGS_PATH)}
        />
      )}
    </ChipPopover>
  );
}
