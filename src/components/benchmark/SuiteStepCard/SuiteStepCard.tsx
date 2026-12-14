import { Field } from "@fluentui/react-components";
import { ArrowDownRegular, ArrowUpRegular, DismissRegular } from "@fluentui/react-icons";
import type { AttachmentKind, BenchmarkPrompt } from "../../../types";
import type { SuiteStepDraft } from "../../../utils/benchmarkDraft";
import { Flex } from "../../ui/Flex/Flex";
import { IconButton } from "../../ui/IconButton/IconButton";
import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";
import { BodyStrong } from "../../ui/Typography/Typography";
import { LibraryFileButtons, LibraryFileList } from "../LibraryFiles/LibraryFiles";
import "./SuiteStepCard.css";

/** Most extra files one step can carry. Matches the backend limit. */
export const MAX_FILES_PER_STEP = 10;

interface SuiteStepCardProps {
  /** Position of the step, from 0. */
  index: number;
  /** Steps in the suite, for the move buttons at the ends. */
  count: number;
  step: SuiteStepDraft;
  prompts: BenchmarkPrompt[];
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onPromptChange: (promptId: string) => void;
  onAddFile: (kind: AttachmentKind) => void;
  onRemoveFile: (fileId: string) => void;
}

/**
 * One step of a suite: its place in the order (move up, move down, remove), the prompt it sends, the
 * prompt's own files, and extra files for this step only.
 */
export function SuiteStepCard({
  index,
  count,
  step,
  prompts,
  onMove,
  onRemove,
  onPromptChange,
  onAddFile,
  onRemoveFile,
}: SuiteStepCardProps) {
  const number = index + 1;
  const prompt = prompts.find((p) => p.id === step.promptId);

  return (
    <li className="suite-step-card">
      <Flex align="center" justify="between" gap="s">
        <BodyStrong>Step {number}</BodyStrong>
        <Flex align="center" gap="xs">
          <IconButton
            icon={<ArrowUpRegular />}
            label={`Move step ${number} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          />
          <IconButton
            icon={<ArrowDownRegular />}
            label={`Move step ${number} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          />
          <IconButton
            icon={<DismissRegular />}
            label={`Remove step ${number}`}
            onClick={onRemove}
          />
        </Flex>
      </Flex>

      <OptionDropdown
        label="Prompt"
        ariaLabel={`Prompt for step ${number}`}
        placeholder="Choose a prompt"
        fullWidth
        options={prompts.map((p) => ({ value: p.id, label: p.name }))}
        value={step.promptId || null}
        onChange={onPromptChange}
      />

      {prompt && prompt.files.length > 0 && (
        <Field label="From the prompt">
          <LibraryFileList files={prompt.files} label={`Files of step ${number}'s prompt`} />
        </Field>
      )}

      <Field label={`Extra files for this step (${step.files.length} of ${MAX_FILES_PER_STEP})`}>
        <LibraryFileButtons count={step.files.length} max={MAX_FILES_PER_STEP} onPick={onAddFile} />
      </Field>
      <LibraryFileList
        files={step.files}
        label={`Extra files for step ${number}`}
        onRemove={onRemoveFile}
      />
    </li>
  );
}
