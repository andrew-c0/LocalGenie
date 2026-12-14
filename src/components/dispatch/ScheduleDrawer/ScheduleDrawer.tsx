import { Field, Input, Textarea } from "@fluentui/react-components";
import type { DispatchSchedule } from "../../../types";
import {
  SCHEDULE_GOAL_MAX_CHARS,
  SCHEDULE_NAME_MAX_CHARS,
} from "../../../utils/dispatchScheduleLimits";
import { charCount } from "../../../utils/dispatchSkillLimits";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { FormDrawer } from "../../ui/FormDrawer/FormDrawer";
import { Meta } from "../../ui/Typography/Typography";
import { RecurrenceFields } from "./RecurrenceFields";
import { RunHistoryFields } from "./RunHistoryFields";
import { ScheduleMemoryField } from "./ScheduleMemoryField";
import { ScheduleModelField } from "./ScheduleModelField";
import { ScheduleSkillsField } from "./ScheduleSkillsField";
import { useScheduleForm } from "./useScheduleForm";

interface ScheduleDrawerProps {
  /** The schedule being edited, or null for a new one. */
  schedule: DispatchSchedule | null;
  /** Closes the drawer. Called after a save, and on Cancel or Escape (after a confirmation when there are changes). */
  onClose: () => void;
}

/**
 * The drawer to add or edit a schedule: one field to a row. Each field shows its problem under it; a refused save shows
 * the backend's reason and keeps the drawer open. Closing with unsaved changes asks first. Rendered by the caller only
 * while it should be shown.
 */
export function ScheduleDrawer({ schedule, onClose }: ScheduleDrawerProps) {
  const form = useScheduleForm(schedule, onClose);
  const { draft, errors } = form;

  return (
    <FormDrawer
      title={schedule ? "Edit schedule" : "New schedule"}
      dirty={form.dirty}
      submitLabel="Save"
      submitting={form.saving}
      canSubmit={form.canSave}
      onSubmit={() => void form.save()}
      onClose={onClose}
    >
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
        Tools set to Request approval wait for you; they use the tool states in Settings &gt; Tools
        for Dispatch.
      </Meta>
      <Meta>Scheduled runs are told what changed on pages since the last run.</Meta>
    </FormDrawer>
  );
}
