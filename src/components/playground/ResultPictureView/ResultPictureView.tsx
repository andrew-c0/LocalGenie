import { Spinner } from "@fluentui/react-components";
import type { ImageResult } from "../../../types";
import { inputFileName } from "../../../utils/imageToImage";
import type { ResultCopy } from "../../../utils/playgroundText";
import { OPENING_IMAGE_MESSAGE } from "../../../utils/playgroundText";
import { Body } from "../../ui/Typography/Typography";
import { EnlargePicture } from "../EnlargePicture/EnlargePicture";
import { ImageCompare } from "../ImageCompare/ImageCompare";
import { revealSavedImage } from "../revealSavedImage";

interface ResultPictureViewProps {
  result: ImageResult;
  output: { dataUrl: string | null; error: string | null };
  /** The input picture, the left side of the comparison. */
  inputDataUrl: string | null;
  comparing: boolean;
  copy: ResultCopy;
}

/**
 * The stage content for a job's result: the result picture, or the comparison with the input. A failed or unsaved
 * result shows nothing here; its reason is in the tool's notice place. A cancelled job says so.
 */
export function ResultPictureView({
  result,
  output,
  inputDataUrl,
  comparing,
  copy,
}: ResultPictureViewProps) {
  if (result.status === "cancelled") return <Body>{copy.cancelledMessage}</Body>;
  if (result.status === "error" || result.path === null) return null;

  const compareCopy = copy.compare;
  if (comparing && compareCopy && inputDataUrl && output.dataUrl) {
    return <ImageCompare before={inputDataUrl} after={output.dataUrl} copy={compareCopy} />;
  }
  if (output.dataUrl) {
    const path = result.path;
    return (
      <EnlargePicture
        title={inputFileName(path)}
        src={output.dataUrl}
        alt={copy.outputAlt}
        enlargeLabel={copy.enlargeLabel}
        onOpenLocation={() => revealSavedImage(path)}
      />
    );
  }
  return output.error ? null : <Spinner label={OPENING_IMAGE_MESSAGE} />;
}
