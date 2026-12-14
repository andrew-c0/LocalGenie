import { Field, Textarea } from "@fluentui/react-components";
import { useState } from "react";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import type { DispatchMemory } from "../../../types";
import { MEMORY_ENTRY_MAX_CHARS, memorySaveProblem } from "../../../utils/dispatchMemory";
import { charCount } from "../../../utils/dispatchSkillLimits";
import { errorMessage } from "../../../utils/errorMessage";
import { memoryDraftChanged } from "../../../utils/formDirty";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { FormDrawer } from "../../ui/FormDrawer/FormDrawer";
import { Meta } from "../../ui/Typography/Typography";

interface DispatchMemoryDrawerProps {
  /** The entry or suggestion being edited, or null for a new entry. */
  entry: DispatchMemory | null;
  /** Every entry and suggestion, for the count and the total length the save is checked against. */
  entries: readonly DispatchMemory[];
  /** Closes the drawer. Called after a save, and on Cancel or Escape (after asking, when the text changed). */
  onClose: () => void;
}

/**
 * The drawer to add or edit a memory entry. Saving a suggestion accepts it. The text is checked against the entry and
 * total limits before it is sent; a refused save shows the backend's reason and keeps the drawer open.
 */
export function DispatchMemoryDrawer({ entry, entries, onClose }: DispatchMemoryDrawerProps) {
  const saveMemory = useDispatchMemoryStore((s) => s.save);
  const [content, setContent] = useState(entry?.content ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isSuggestion = entry?.status === "suggested";
  const problem =
    content.trim() === "" ? null : memorySaveProblem(entries, content, entry?.id ?? null);
  const canSave = content.trim() !== "" && problem === null && !saving;
  const title = entry === null ? "Add memory" : isSuggestion ? "Edit suggestion" : "Edit memory";

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    try {
      await saveMemory({ id: entry?.id ?? null, content: content.trim() });
      onClose();
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title={title}
      dirty={memoryDraftChanged(entry?.content ?? "", content)}
      submitLabel="Save"
      submitting={saving}
      canSubmit={canSave}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      {saveError && <ErrorBanner message={saveError} />}
      <Field
        label="Fact"
        required
        hint={`${charCount(content.trim())} of ${MEMORY_ENTRY_MAX_CHARS} characters`}
        validationMessage={problem ?? undefined}
        validationState={problem ? "error" : "none"}
      >
        <Textarea
          autoFocus
          value={content}
          onChange={(_, data) => setContent(data.value)}
          resize="vertical"
          rows={3}
        />
      </Field>
      {isSuggestion && (
        <Meta>Saving accepts this suggestion: it is used in new conversations.</Meta>
      )}
    </FormDrawer>
  );
}
