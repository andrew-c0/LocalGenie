import { Button } from "@fluentui/react-components";
import { useState } from "react";
import { useDispatchSkillStore } from "../../../stores/dispatchSkillStore";
import type { DispatchSkill } from "../../../types";
import { canAddSkill, SKILLS_MAX_TOTAL } from "../../../utils/dispatchSkillLimits";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import { Meta } from "../../ui/Typography/Typography";
import { DispatchSkillDialog } from "../DispatchSkillDialog/DispatchSkillDialog";
import { DispatchSkillRow } from "../DispatchSkillRow/DispatchSkillRow";

/** What the edit dialog is open for: a new skill, or the skill being edited. Null when it is closed. */
type SkillEditTarget = DispatchSkill | "new";

/**
 * The Dispatch skills card: the list with an on switch, Edit and Delete per skill, and Add skill. A change is
 * saved as soon as it is made. The skills are attached to a conversation when it starts (see the new-conversation
 * picker), so the help line says so.
 */
export default function DispatchSkillsGroup() {
  const skills = useDispatchSkillStore((s) => s.skills);
  const loaded = useDispatchSkillStore((s) => s.loaded);
  const loadError = useDispatchSkillStore((s) => s.loadError);
  const load = useDispatchSkillStore((s) => s.load);
  const saveSkill = useDispatchSkillStore((s) => s.save);
  const removeSkill = useDispatchSkillStore((s) => s.remove);
  const [editing, setEditing] = useState<SkillEditTarget | null>(null);
  const [deleting, setDeleting] = useState<DispatchSkill | null>(null);

  const toggleSkill = async (skill: DispatchSkill, enabled: boolean) => {
    try {
      await saveSkill({
        id: skill.id,
        name: skill.name,
        description: skill.description,
        body: skill.body,
        enabled,
      });
    } catch (err) {
      toast.error(`Could not change ${skill.name}`, errorMessage(err));
    }
  };

  const confirmDelete = async (skill: DispatchSkill) => {
    setDeleting(null);
    try {
      await removeSkill(skill.id);
    } catch (err) {
      toast.error(`Could not delete ${skill.name}`, errorMessage(err));
    }
  };

  return (
    <SettingSection
      value="dispatch-skills"
      title="Dispatch skills"
      description="Text the model follows when you attach it to a conversation."
    >
      <Flex direction="column" gap="s">
        <Meta>
          Attach skills when you start a conversation. Keep them short, in numbered steps.
        </Meta>

        {loadError !== null && !loaded && (
          <Flex align="center" gap="s" wrap>
            <Meta title={errorMessage(loadError)}>Could not load the Dispatch skills.</Meta>
            <Button size="small" appearance="secondary" onClick={() => void load()}>
              Try again
            </Button>
          </Flex>
        )}

        {loaded && skills.length === 0 && (
          <Meta>No skills yet. Add one to attach it to a conversation.</Meta>
        )}

        {skills.map((skill) => (
          <DispatchSkillRow
            key={skill.id}
            skill={skill}
            onToggle={(enabled) => void toggleSkill(skill, enabled)}
            onEdit={() => setEditing(skill)}
            onDelete={() => setDeleting(skill)}
          />
        ))}

        <Flex direction="column" gap="xxs" align="start">
          <Button
            appearance="secondary"
            disabled={!loaded || !canAddSkill(skills.length)}
            onClick={() => setEditing("new")}
          >
            Add skill
          </Button>
          {!canAddSkill(skills.length) && (
            <Meta>
              Dispatch keeps at most {SKILLS_MAX_TOTAL} skills. Delete one before adding another.
            </Meta>
          )}
        </Flex>
      </Flex>

      {editing !== null && (
        <DispatchSkillDialog
          skill={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete skill"
          message={`Delete "${deleting.name}"? Conversations that already attached it keep their copy.`}
          confirmLabel="Delete"
          onConfirm={() => void confirmDelete(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </SettingSection>
  );
}
