import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  Textarea,
} from "@fluentui/react-components";
import { useState } from "react";
import { useDispatchSkillStore } from "../../../stores/dispatchSkillStore";
import type { DispatchSkill } from "../../../types";
import { tokensOfChars } from "../../../utils/contextUsage";
import {
  charCount,
  SKILL_BODY_MAX_CHARS,
  SKILL_DESCRIPTION_MAX_CHARS,
  SKILL_NAME_MAX_CHARS,
  skillFieldErrors,
  skillFormIsValid,
} from "../../../utils/dispatchSkillLimits";
import { errorMessage } from "../../../utils/errorMessage";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../ui/Flex/Flex";

interface DispatchSkillDialogProps {
  /** The skill being edited, or null for a new one. */
  skill: DispatchSkill | null;
  /** Closes the dialog. Called after a save, and on Cancel or Escape. */
  onClose: () => void;
}

/**
 * The form to add or edit a Dispatch skill: name, description and the text (the steps). Each field has a live
 * counter; the text's counter also shows the estimated tokens. A failed save shows the backend's reason and keeps
 * the form open. Rendered by the caller only while it should be shown.
 */
export function DispatchSkillDialog({ skill, onClose }: DispatchSkillDialogProps) {
  const saveSkill = useDispatchSkillStore((s) => s.save);
  const savedSkills = useDispatchSkillStore((s) => s.skills);
  const [name, setName] = useState(skill?.name ?? "");
  const [description, setDescription] = useState(skill?.description ?? "");
  const [body, setBody] = useState(skill?.body ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const errors = skillFieldErrors({ name, description, body }, savedSkills, skill?.id ?? null);
  const canSave = skillFormIsValid(errors) && !saving;
  const bodyChars = charCount(body.trim());

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    try {
      await saveSkill({
        id: skill?.id ?? null,
        name: name.trim(),
        description: description.trim(),
        body: body.trim(),
        // A new skill starts on; an edit keeps the switch's state.
        enabled: skill?.enabled ?? true,
      });
      onClose();
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(_, data) => {
        if (!data.open && !saving) onClose();
      }}
    >
      <DialogSurface>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
        >
          <DialogBody>
            <DialogTitle>{skill ? "Edit skill" : "Add skill"}</DialogTitle>
            <DialogContent>
              <Flex direction="column" gap="m">
                {saveError && <ErrorBanner message={saveError} />}

                <Field
                  label="Name"
                  required
                  hint={`${charCount(name.trim())} of ${SKILL_NAME_MAX_CHARS} characters`}
                  validationMessage={errors.name}
                  validationState={errors.name ? "error" : "none"}
                >
                  <Input autoFocus value={name} onChange={(_, data) => setName(data.value)} />
                </Field>

                <Field
                  label="Description"
                  hint={`Optional, one line. ${charCount(description.trim())} of ${SKILL_DESCRIPTION_MAX_CHARS} characters`}
                  validationMessage={errors.description}
                  validationState={errors.description ? "error" : "none"}
                >
                  <Input value={description} onChange={(_, data) => setDescription(data.value)} />
                </Field>

                <Field
                  label="Steps"
                  required
                  hint={`${bodyChars} of ${SKILL_BODY_MAX_CHARS} characters, about ${tokensOfChars(bodyChars)} tokens. Short numbered steps work best.`}
                  validationMessage={errors.body}
                  validationState={errors.body ? "error" : "none"}
                >
                  <Textarea
                    value={body}
                    onChange={(_, data) => setBody(data.value)}
                    resize="vertical"
                    rows={8}
                  />
                </Field>
              </Flex>
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" appearance="primary" disabled={!canSave}>
                Save
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
