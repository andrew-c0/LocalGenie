import { Spinner } from "@fluentui/react-components";
import type { ReactNode } from "react";
import type { ImageSize, InputImage } from "../../../types";
import { inputFileName } from "../../../utils/imageToImage";
import type { ResultCopy } from "../../../utils/playgroundText";
import { OPENING_IMAGE_MESSAGE } from "../../../utils/playgroundText";
import { Secondary } from "../../ui/Typography/Typography";
import { EnlargePicture } from "../EnlargePicture/EnlargePicture";
import { ResultPictureView } from "../ResultPictureView/ResultPictureView";
import { revealSavedImage } from "../revealSavedImage";
import type { ResultStageState } from "../useResultStage";
import "./PictureStage.css";

/** The input picture for a tool that takes one, with its loaded picture and its size report. */
export interface StageInput {
  input: InputImage;
  dataUrl: string | null;
  /** Its load error. The tool's notice place shows it; the stage shows nothing here. */
  error: string | null;
  /** Reports the picture's pixel size on the first load, so the size can follow it. */
  onSourceSize: (size: ImageSize) => void;
  alt: string;
  enlargeLabel: string;
}

interface PictureStageProps {
  /** The input picture. Null for a tool with no input picture, such as text to image. */
  stageInput: StageInput | null;
  /** A job runs for this tool. The input is hidden while it does. */
  jobRunning: boolean;
  /** What the running job shows, e.g. its progress. Null when no job runs. */
  progress: ReactNode;
  emptyMessage: string;
  copy: ResultCopy;
  stage: ResultStageState;
}

/**
 * The content of an image tool's stage. It fills the stage: one of the empty prompt, the input picture, the running
 * job or the result. The picture is scaled to fit inside it; no picture sets the stage's size.
 */
export function PictureStage({
  stageInput,
  jobRunning,
  progress,
  emptyMessage,
  copy,
  stage,
}: PictureStageProps) {
  const resultToShow =
    stage.result !== null && stage.result.status !== "error" ? stage.result : null;
  const showInput = stageInput !== null && !jobRunning && !stage.pictureShown;
  const showEmpty = !jobRunning && !showInput && resultToShow === null;

  return (
    <div className="picture-stage">
      {jobRunning && progress}
      {showEmpty && (
        <div className="picture-stage__empty">
          <Secondary>{emptyMessage}</Secondary>
        </div>
      )}
      {showInput && stageInput.dataUrl && (
        <EnlargePicture
          title={inputFileName(stageInput.input.path)}
          src={stageInput.dataUrl}
          alt={stageInput.alt}
          enlargeLabel={stageInput.enlargeLabel}
          onOpenLocation={() => revealSavedImage(stageInput.input.path)}
          onLoad={stageInput.input.sourceSize ? undefined : stageInput.onSourceSize}
        />
      )}
      {showInput && !stageInput.dataUrl && !stageInput.error && (
        <Spinner label={OPENING_IMAGE_MESSAGE} />
      )}
      {!jobRunning && resultToShow && (
        <ResultPictureView
          key={resultToShow.jobId}
          result={resultToShow}
          output={stage.output}
          inputDataUrl={stage.inputDataUrl}
          comparing={stage.comparing}
          copy={copy}
        />
      )}
    </div>
  );
}
