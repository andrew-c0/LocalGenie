import { Button } from "@fluentui/react-components";
import { IMAGE_USE_AS_INPUT_LABEL } from "../../../utils/imageToImageText";
import { SHOW_IN_FOLDER_LABEL, USE_SEED_LABEL } from "../../../utils/playgroundText";
import { revealSavedImage } from "../revealSavedImage";

interface ResultButtonsProps {
  /** A job runs: none of the result's actions can be used then, so none is shown. */
  disabled: boolean;
  /** The saved picture of the result on the stage, or null. Show in folder and Use as input need it. */
  savedPath: string | null;
  seed: number | null;
  /** Given by a tool whose result can be the next input picture. */
  onUseAsInput?: (path: string) => void;
  /** Given by a tool that takes a seed. */
  onUseSeed?: (seed: number) => void;
}

/**
 * The result's secondary actions for a tool's button row: Show in folder, then Use as input and Use seed where the
 * tool has them. Each is shown only while it can be used: Show in folder and Use as input need a saved picture, Use
 * seed needs a seed, and none shows while a job runs.
 */
export function ResultButtons({
  disabled,
  savedPath,
  seed,
  onUseAsInput,
  onUseSeed,
}: ResultButtonsProps) {
  return (
    <>
      {!disabled && savedPath !== null && (
        <Button appearance="secondary" onClick={() => revealSavedImage(savedPath)}>
          {SHOW_IN_FOLDER_LABEL}
        </Button>
      )}
      {!disabled && savedPath !== null && onUseAsInput && (
        <Button appearance="secondary" onClick={() => onUseAsInput(savedPath)}>
          {IMAGE_USE_AS_INPUT_LABEL}
        </Button>
      )}
      {!disabled && seed !== null && onUseSeed && (
        <Button appearance="secondary" onClick={() => onUseSeed(seed)}>
          {USE_SEED_LABEL}
        </Button>
      )}
    </>
  );
}
