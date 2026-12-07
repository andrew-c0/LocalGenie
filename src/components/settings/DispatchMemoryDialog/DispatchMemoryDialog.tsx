import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Textarea,
} from "@fluentui/react-components";
import { useState } from "react";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import type { DispatchMemory } from "../../../types";
import { MEMORY_ENTRY_MAX_CHARS, memorySaveProblem } from "../../../utils/dispatchMemory";
import { charCount } from "../../../utils/dispatchSkillLimits";
import { errorMessage } from "../../../utils/errorMessage";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface DispatchMemoryDialogProps {
  /** The entry or suggestion being edited, or null for a new entry. */
  entry: DispatchMemory | null;
  /** Every entry and suggestion, for the count and the total length the save is checked against. */
  entries: readonly DispatchMemory[];
  /** Closes the dialog. Called after a save, and on Cancel or Escape. */
  onClose: () => void;
}

/**
 * The form to add or edit a memory entry. Saving a suggestion accepts it. The text is checked against the entry and
 * total limits before it is sent; a refused save shows the backend's reason and keeps the form open.
 */
export function DispatchMemoryDialog({ entry, entries, onClose }: DispatchMemoryDialogProps) {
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
            void save();
          }}
        >
          <DialogBody>
            <DialogTitle>{title}</DialogTitle>
            <DialogContent>
              <Flex direction="column" gap="m">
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
