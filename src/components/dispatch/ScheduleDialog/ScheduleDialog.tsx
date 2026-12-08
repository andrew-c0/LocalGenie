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
import type { DispatchSchedule } from "../../../types";
import {
  SCHEDULE_GOAL_MAX_CHARS,
  SCHEDULE_NAME_MAX_CHARS,
} from "../../../utils/dispatchScheduleLimits";
import { charCount } from "../../../utils/dispatchSkillLimits";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import { RecurrenceFields } from "./RecurrenceFields";
import { RunHistoryFields } from "./RunHistoryFields";
import { ScheduleMemoryField } from "./ScheduleMemoryField";
import { ScheduleModelField } from "./ScheduleModelField";
import { ScheduleSkillsField } from "./ScheduleSkillsField";
import { useScheduleForm } from "./useScheduleForm";

interface ScheduleDialogProps {
  /** The schedule being edited, or null for a new one. */
  schedule: DispatchSchedule | null;
  /** Closes the dialog. Called after a save, and on Cancel or Escape. */
  onClose: () => void;
}

/**
 * The form to add or edit a schedule: name, goal, how it repeats, its skills and its model. Each field has its problem
 * shown under it; a refused save shows the backend's reason and keeps the form open. Rendered by the caller only while
 * it should be shown.
 */
export function ScheduleDialog({ schedule, onClose }: ScheduleDialogProps) {
  const form = useScheduleForm(schedule, onClose);
  const { draft, errors } = form;

  return (
    <Dialog
      open
      onOpenChange={(_, data) => {
        if (!data.open && !form.saving) onClose();
      }}
    >
      <DialogSurface>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.save();
          }}
        >
          <DialogBody>
            <DialogTitle>{schedule ? "Edit schedule" : "New schedule"}</DialogTitle>
            <DialogContent>
              <Flex direction="column" gap="m">
                {form.saveError && <ErrorBanner message={form.saveError} />}
                <Field
                  label="Name"
                  required
                  hint={`${charCount(draft.name.trim())} of ${SCHEDULE_NAME_MAX_CHARS} characters`}
                  validationMessage={errors.name}
                  validationState={errors.name ? "error" : "none"}
                >
                  <Input
                    autoFocus
                    value={draft.name}
                    onChange={(_, data) => form.update({ name: data.value })}
                  />
                </Field>

                <Field
                  label="Goal"
                  required
                  hint={`The message each conversation starts with. ${charCount(draft.goal.trim())} of ${SCHEDULE_GOAL_MAX_CHARS} characters`}
                  validationMessage={errors.goal}
                  validationState={errors.goal ? "error" : "none"}
                >
                  <Textarea
                    value={draft.goal}
                    onChange={(_, data) => form.update({ goal: data.value })}
                    resize="vertical"
                    rows={4}
                  />
                </Field>

                <RecurrenceFields draft={draft} onChange={form.update} error={errors.recurrence} />

                <ScheduleSkillsField
                  skills={form.enabledSkills}
                  selectedIds={draft.skillIds}
                  onChange={(skillIds) => form.update({ skillIds })}
                  error={errors.skills}
                />

                <ScheduleModelField
                  modelId={draft.modelId}
                  onChange={(modelId) => form.update({ modelId })}
                />

                <RunHistoryFields
                  sameConversation={draft.sameConversation}
                  useHistory={draft.useHistory}
                  onChange={form.update}
                />

                <ScheduleMemoryField
                  useMemory={draft.useMemory}
                  onChange={(useMemory) => form.update({ useMemory })}
                />

                <Meta>
                  Tools set to Request approval wait for you; they use the tool states in Settings
                  &gt; Tools for Dispatch.
                </Meta>
                <Meta>Scheduled runs are told what changed on pages since the last run.</Meta>
              </Flex>
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={onClose} disabled={form.saving}>
                Cancel
              </Button>
              <Button type="submit" appearance="primary" disabled={!form.canSave}>
                Save
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
