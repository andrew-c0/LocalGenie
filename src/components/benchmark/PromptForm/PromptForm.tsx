import { Field, Input, Textarea } from "@fluentui/react-components";
import { useState } from "react";
import { saveBenchmarkPrompt } from "../../../services/benchmark";
import type { AttachmentKind, BenchmarkPrompt } from "../../../types";
import { isPromptDraftDirty, type PromptDraft, promptDraftOf } from "../../../utils/benchmarkDraft";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { FormDrawer } from "../../ui/FormDrawer/FormDrawer";
import { SegmentedControl } from "../../ui/SegmentedControl/SegmentedControl";
import { Meta } from "../../ui/Typography/Typography";
import { KeywordsField } from "../KeywordsField/KeywordsField";
import { LibraryFileButtons, LibraryFileList } from "../LibraryFiles/LibraryFiles";
import { useFileImports } from "../LibraryFiles/useFileImports";

/** Most files a prompt can carry. Matches the backend limit. */
const MAX_FILES = 10;

const RULE_OPTIONS = [
  { value: "any", label: "Any", title: "A reply needs at least one of the keywords." },
  { value: "all", label: "All", title: "A reply needs every keyword." },
] as const;

const RULE_HINT = {
  any: "A reply needs at least one of the keywords.",
  all: "A reply needs every keyword.",
} as const;

interface PromptFormProps {
  /** The drawer's title. */
  title: string;
  /** The saved prompt, or null for a new one. */
  initial: BenchmarkPrompt | null;
  onSaved: (prompt: BenchmarkPrompt) => void;
  /** Closes the drawer. Called after Cancel, the close button or Escape (once the user agrees to discard). */
  onClose: () => void;
}

/**
 * The drawer for one prompt: name, text, description, keywords with their rule, and files, one field per
 * row. Files are copied into the library as soon as they are picked; ones not saved are discarded when the
 * drawer closes. Rendered by the Prompt Library page, so it is mounted only while it is open.
 */
export function PromptForm({ title, initial, onSaved, onClose }: PromptFormProps) {
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const [draft, setDraft] = useState<PromptDraft>(() => promptDraftOf(initial));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const imports = useFileImports();

  const update = (patch: Partial<PromptDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const dirty = isPromptDraftDirty(draft, initial);

  const addFile = async (kind: AttachmentKind) => {
    setFormError(null);
    try {
      const file = await imports.importFile(kind);
      if (file) setDraft((current) => ({ ...current, files: [...current.files, file] }));
    } catch (e) {
      setFormError(errorMessage(e, "Could not add the file."));
    }
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setFormError("Give the prompt a name.");
      return;
    }
    if (!draft.text.trim()) {
      setFormError("Write the prompt text that is sent to the model.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const saved = await saveBenchmarkPrompt({
        id,
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        text: draft.text.trim(),
        matchRule: draft.matchRule,
        keywords: draft.keywords,
        fileIds: draft.files.map((f) => f.id),
      });
      imports.settle(saved.files.map((f) => f.id));
      toast.success("Prompt saved", saved.name);
      onSaved(saved);
    } catch (e) {
      setFormError(errorMessage(e, "Could not save the prompt."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title={title}
      dirty={dirty}
      submitLabel="Save prompt"
      submitting={saving}
      onSubmit={() => void handleSave()}
      onClose={onClose}
    >
      {initial && (
        <Meta>
          Run {initial.runCount} {initial.runCount === 1 ? "time" : "times"} since the last save
        </Meta>
      )}
      {formError && <ErrorBanner message={formError} />}

      <Field label="Name" required>
        <Input value={draft.name} onChange={(_, d) => update({ name: d.value })} maxLength={120} />
      </Field>

      <Field label="Prompt text" required hint="Sent to the model as the user message.">
        <Textarea
          value={draft.text}
          onChange={(_, d) => update({ text: d.value })}
          resize="vertical"
          rows={4}
        />
      </Field>

      <Field label="Description">
        <Textarea
          value={draft.description}
          onChange={(_, d) => update({ description: d.value })}
          resize="vertical"
          rows={2}
        />
      </Field>

      <KeywordsField keywords={draft.keywords} onChange={(keywords) => update({ keywords })} />

      <Field label="Keyword rule" hint={RULE_HINT[draft.matchRule]}>
        <SegmentedControl
          aria-label="Keyword rule"
          options={[...RULE_OPTIONS]}
          value={draft.matchRule}
          onChange={(matchRule) => update({ matchRule })}
        />
      </Field>

      <Field label={`Files (${draft.files.length} of ${MAX_FILES})`}>
        <LibraryFileButtons
          count={draft.files.length}
          max={MAX_FILES}
          onPick={(kind) => void addFile(kind)}
        />
      </Field>
      <LibraryFileList
        files={draft.files}
        label="Files"
        onRemove={(fileId) => update({ files: draft.files.filter((f) => f.id !== fileId) })}
      />
    </FormDrawer>
  );
}
