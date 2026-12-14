import { Textarea } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useRef } from "react";
import { useFitTextarea } from "../../../hooks/useFitTextarea";
import { Flex } from "../../ui/Flex/Flex";
import "./ToolComposer.css";

/** The prompt box at the top of the composer. Left out by a tool with no prompt, such as upscaling. */
export interface ComposerPrompt {
  label: string;
  value: string;
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

/** The field grows from one row up to this many rows, then scrolls. */
const MAX_PROMPT_ROWS = 6;

interface ToolComposerProps {
  /** The first row: the input file's chip. The row is left out while there is no file. */
  files?: ReactNode;
  /** The attach button, first in the button row. Left out by a tool that takes no file, or while it cannot take one. */
  attach?: ReactNode;
  prompt?: ComposerPrompt;
  /** Left of the button row: the quick controls (size, scale, the result's facts). */
  quick: ReactNode;
  /** Right of the button row: the secondary actions that can be used now, then the primary action last. */
  actions: ReactNode;
}

/**
 * The composer of a Playground tool, docked at the bottom like the chat's. Its rows are the file, the prompt and one
 * button row, which starts with the attach button. The primary action always shows, disabled with its reason when it cannot run. A secondary action shows
 * only while it can be used, so the row holds only what the user can do now.
 */
export function ToolComposer({ files, attach, prompt, quick, actions }: ToolComposerProps) {
  const promptRef = useRef<HTMLTextAreaElement>(null);
  useFitTextarea(promptRef, prompt?.value ?? "", MAX_PROMPT_ROWS);

  return (
    <div className="tool-composer">
      {files && <div className="tool-composer__files">{files}</div>}
      {prompt && (
        <Textarea
          ref={promptRef}
          className="tool-composer__prompt"
          resize="none"
          rows={1}
          aria-label={prompt.label}
          placeholder={prompt.placeholder}
          value={prompt.value}
          disabled={prompt.disabled}
          onChange={(_, data) => prompt.onChange(data.value)}
        />
      )}
      <Flex justify="between" align="center" gap="m" wrap className="tool-composer__bar">
        <Flex gap="s" align="center" wrap>
          {attach}
          {quick}
        </Flex>
        <Flex gap="s" align="center" wrap>
          {actions}
        </Flex>
      </Flex>
    </div>
  );
}
