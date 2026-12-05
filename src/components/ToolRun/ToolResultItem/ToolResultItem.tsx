import { Button, Spinner } from "@fluentui/react-components";
import { FolderOpenRegular } from "@fluentui/react-icons";
import { type ReactNode, useCallback } from "react";
import {
  readToolAudio,
  readToolImage,
  revealToolAudio,
  revealToolImage,
} from "../../../services/toolResultFiles";
import type { AttachmentRef } from "../../../types";
import { OPENING_AUDIO_FAILED_MESSAGE, OPENING_AUDIO_LABEL } from "../../../utils/audioText";
import { errorMessage } from "../../../utils/errorMessage";
import { OPENING_IMAGE_MESSAGE, REVEAL_FAILED_TITLE } from "../../../utils/playgroundText";
import { toast } from "../../../utils/toast";
import { AudioWaveformPlayer } from "../../playground/AudioWaveformPlayer/AudioWaveformPlayer";
import { useSavedDataUrl } from "../../playground/useSavedDataUrl";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import { ToolResultPicture } from "./ToolResultPicture";
import "./ToolResultItem.css";

/** Shown when a file a tool made is no longer on the device. The technical reason is in its title. */
const MISSING_TEXT = "The file is no longer there";
const OPENING_PICTURE_FAILED_MESSAGE = "Could not open the picture.";
const NO_PATH_TEXT = "No path was kept for this file.";

interface ToolResultItemProps {
  /** A picture or speech clip a tool made for the user to see or play. Never sent to the model. */
  file: AttachmentRef;
}

/**
 * A picture or speech clip a tool call made, shown under its row: the picture at most 320px wide (a click enlarges
 * it), the clip in the Playground's player. "Show in folder" opens its folder. The file is read when this mounts;
 * a file that is gone shows a short note instead.
 */
export function ToolResultItem({ file }: ToolResultItemProps) {
  const isImage = file.kind === "image";
  const path = file.path ?? null;
  const saved = useSavedDataUrl(
    path,
    isImage ? readToolImage : readToolAudio,
    isImage ? OPENING_PICTURE_FAILED_MESSAGE : OPENING_AUDIO_FAILED_MESSAGE,
  );
  // The player reads the clip already loaded above, so the file is not read a second time.
  const readLoadedClip = useCallback(() => Promise.resolve(saved.dataUrl ?? ""), [saved.dataUrl]);

  const canReveal = path !== null && saved.error === null;
  const showInFolder = () => {
    if (!path) return;
    const reveal = isImage ? revealToolImage : revealToolAudio;
    reveal(path).catch((err: unknown) => toast.error(REVEAL_FAILED_TITLE, errorMessage(err)));
  };

  let content: ReactNode;
  if (!path) {
    content = <MissingNote technical={NO_PATH_TEXT} />;
  } else if (saved.error) {
    content = <MissingNote technical={saved.error} />;
  } else if (!saved.dataUrl) {
    content = <Spinner size="tiny" label={isImage ? OPENING_IMAGE_MESSAGE : OPENING_AUDIO_LABEL} />;
  } else if (isImage) {
    content = (
      <ToolResultPicture name={file.name} dataUrl={saved.dataUrl} onOpenLocation={showInFolder} />
    );
  } else {
    content = <AudioWaveformPlayer path={path} read={readLoadedClip} />;
  }

  return (
    <Flex direction="column" gap="xs" className="tool-result-item">
      {content}
      {canReveal && (
        <Flex gap="xs" wrap>
          <Button
            size="small"
            appearance="subtle"
            icon={<FolderOpenRegular />}
            onClick={showInFolder}
          >
            Show in folder
          </Button>
        </Flex>
      )}
    </Flex>
  );
}

/** The missing-file note. The technical reason sits in the title, so it is not lost. */
function MissingNote({ technical }: { technical: string }) {
  return (
    <Meta className="tool-result-item__missing" title={technical}>
      {MISSING_TEXT}
    </Meta>
  );
}
