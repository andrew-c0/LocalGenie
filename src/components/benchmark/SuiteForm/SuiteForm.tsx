import { Button, Field, Input, SpinButton, Textarea } from "@fluentui/react-components";
import { AddRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { saveBenchmarkSuite } from "../../../services/benchmark";
import type {
  AttachmentKind,
  BenchmarkPrompt,
  BenchmarkSuite,
  BenchmarkSuiteMode,
} from "../../../types";
import {
  isSuiteDraftDirty,
  moveItem,
  type SuiteDraft,
  type SuiteStepDraft,
  suiteDraftOf,
} from "../../../utils/benchmarkDraft";
import { errorMessage } from "../../../utils/errorMessage";
import { spinNumber } from "../../../utils/spinValue";
import { toast } from "../../../utils/toast";
import { ErrorBanner } from "../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../ui/Flex/Flex";
import { FormDrawer } from "../../ui/FormDrawer/FormDrawer";
import { SegmentedControl } from "../../ui/SegmentedControl/SegmentedControl";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import { useFileImports } from "../LibraryFiles/useFileImports";
import { SuiteStepCard } from "../SuiteStepCard/SuiteStepCard";
import "./SuiteForm.css";

const MAX_STEPS = 50;
const MAX_WARMUP_RUNS = 10;
const MAX_REPETITIONS = 20;

const MODE_OPTIONS: { value: BenchmarkSuiteMode; label: string; title: string }[] = [
  {
    value: "conversation",
    label: "Conversation",
    title: "Steps share one chat history, as a real chat does.",
  },
  { value: "independent", label: "Independent", title: "Each step is a fresh request." },
];

const MODE_HINT: Record<BenchmarkSuiteMode, string> = {
  conversation: "Steps share one chat history, as a real chat does.",
  independent: "Each step is a fresh request.",
};

interface SuiteFormProps {
  /** The drawer's title. */
  title: string;
  /** The saved suite, or null for a new one. */
  initial: BenchmarkSuite | null;
  /** The prompt library, for the step pickers. Null while it loads. */
  prompts: BenchmarkPrompt[] | null;
  onSaved: (suite: BenchmarkSuite) => void;
  /** Closes the drawer. Called after Cancel, the close button or Escape (once the user agrees to discard). */
  onClose: () => void;
}

/**
 * The drawer for one suite (a test run definition): name, description, how the steps run, warmup and
 * repetitions, and the ordered steps. Each step is a prompt plus optional extra files. Rendered by the
 * Test Runs page, so it is mounted only while it is open.
 */
export function SuiteForm({ title, initial, prompts, onSaved, onClose }: SuiteFormProps) {
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const [draft, setDraft] = useState<SuiteDraft>(() => suiteDraftOf(initial));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const imports = useFileImports();

  const library = prompts ?? [];
  const dirty = isSuiteDraftDirty(draft, initial);

  const update = (patch: Partial<SuiteDraft>) => setDraft((current) => ({ ...current, ...patch }));

  /** Changes one step by its position. The updater reads the latest steps, so async file picks never lose one. */
  const changeStep = (index: number, change: (step: SuiteStepDraft) => SuiteStepDraft) => {
    setDraft((current) => ({
      ...current,
      steps: current.steps.map((step, i) => (i === index ? change(step) : step)),
    }));
  };

  const addStep = () => {
    setFormError(null);
    setDraft((current) => ({
      ...current,
      steps: [
        ...current.steps,
        { id: crypto.randomUUID(), promptId: library[0]?.id ?? "", files: [] },
      ],
    }));
  };

  const addStepFile = async (index: number, kind: AttachmentKind) => {
    setFormError(null);
    try {
      const file = await imports.importFile(kind);
      if (file) changeStep(index, (step) => ({ ...step, files: [...step.files, file] }));
    } catch (e) {
      setFormError(errorMessage(e, "Could not add the file."));
    }
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setFormError("Give the suite a name.");
      return;
    }
    if (draft.steps.length === 0) {
      setFormError("Add at least one step.");
      return;
    }
    if (draft.steps.some((step) => !step.promptId)) {
      setFormError("Choose a prompt for every step.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const saved = await saveBenchmarkSuite({
        id,
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        mode: draft.mode,
        warmupRuns: draft.warmupRuns,
        repetitions: draft.repetitions,
        steps: draft.steps.map((step) => ({
          id: step.id,
          promptId: step.promptId,
          fileIds: step.files.map((f) => f.id),
        })),
      });
      imports.settle(saved.steps.flatMap((step) => step.files.map((f) => f.id)));
      toast.success("Suite saved", saved.name);
      onSaved(saved);
    } catch (e) {
      setFormError(errorMessage(e, "Could not save the suite."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title={title}
      dirty={dirty}
      submitLabel="Save suite"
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

      <Field label="Description">
        <Textarea
          value={draft.description}
          onChange={(_, d) => update({ description: d.value })}
          resize="vertical"
          rows={2}
        />
      </Field>

      <Field label="How the steps run" hint={MODE_HINT[draft.mode]}>
        <SegmentedControl
          aria-label="How the steps run"
          options={MODE_OPTIONS}
          value={draft.mode}
          onChange={(mode) => update({ mode })}
        />
      </Field>

      <Field label="Warmup runs" hint="Full passes before the timed ones. Not counted.">
        <SpinButton
          min={0}
          max={MAX_WARMUP_RUNS}
          value={draft.warmupRuns}
          onChange={(_, d) => update({ warmupRuns: spinNumber(d, 0, MAX_WARMUP_RUNS) ?? 0 })}
        />
      </Field>

      <Field label="Repetitions" hint="Timed passes. Compare shows their mean.">
        <SpinButton
          min={1}
          max={MAX_REPETITIONS}
          value={draft.repetitions}
          onChange={(_, d) => update({ repetitions: spinNumber(d, 1, MAX_REPETITIONS) ?? 1 })}
        />
      </Field>

      <Flex direction="column" gap="s">
        <Flex align="center" justify="between" gap="s">
          <BodyStrong>Steps</BodyStrong>
          <Button
            appearance="secondary"
            icon={<AddRegular />}
            onClick={addStep}
            disabled={library.length === 0 || draft.steps.length >= MAX_STEPS}
          >
            Add step
          </Button>
        </Flex>
        {prompts === null && <Meta>Loading the prompts.</Meta>}
        {prompts !== null && library.length === 0 && (
          <Meta>Create prompts in the Prompt Library before building a suite.</Meta>
        )}
        {draft.steps.length === 0 && <Meta>No steps yet.</Meta>}

        <ol className="suite-form__steps">
          {draft.steps.map((step, index) => (
            <SuiteStepCard
              key={step.id}
              index={index}
              count={draft.steps.length}
              step={step}
              prompts={library}
              onMove={(delta) => update({ steps: moveItem(draft.steps, index, delta) })}
              onRemove={() => update({ steps: draft.steps.filter((_, i) => i !== index) })}
              onPromptChange={(promptId) => changeStep(index, (s) => ({ ...s, promptId }))}
              onAddFile={(kind) => void addStepFile(index, kind)}
              onRemoveFile={(fileId) =>
                changeStep(index, (s) => ({ ...s, files: s.files.filter((f) => f.id !== fileId) }))
              }
            />
          ))}
        </ol>
      </Flex>
    </FormDrawer>
  );
}
