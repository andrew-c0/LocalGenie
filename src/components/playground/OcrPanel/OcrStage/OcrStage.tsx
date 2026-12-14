import { Spinner } from "@fluentui/react-components";
import type { ImageSize, InputImage, OcrJob, OcrResult } from "../../../../types";
import { ocrReadoutOf } from "../../../../utils/ocr";
import {
  OCR_CANCELLED_MESSAGE,
  OCR_INPUT_HINT,
  OCR_PLACEHOLDER_MESSAGE,
  OCR_RESULT_TITLE,
} from "../../../../utils/ocrText";
import { OPENING_IMAGE_MESSAGE } from "../../../../utils/playgroundText";
import { EnlargePicture } from "../../EnlargePicture/EnlargePicture";
import { revealSavedImage } from "../../revealSavedImage";
import { StageEmpty } from "../../StageEmpty/StageEmpty";
import { OcrProgress } from "../OcrProgress/OcrProgress";
import { OcrResultView } from "../OcrResultView/OcrResultView";
import "./OcrStage.css";

const INPUT_ALT = "Input picture";
const INPUT_ENLARGE_LABEL = "Enlarge input picture";
const INPUT_PANE_LABEL = "Input picture";

interface OcrStageProps {
  input: InputImage | null;
  /** The picture as a data URL, null while it loads. */
  dataUrl: string | null;
  /** Why the picture would not load. The notice place shows it; the pane shows nothing then. */
  inputError: string | null;
  onSourceSize: (size: ImageSize) => void;
  job: OcrJob | null;
  result: OcrResult | null;
  showMarkdown: boolean;
}

/**
 * The OCR content area: the input picture on the left and the running job, the recognised text or the placeholder on
 * the right. Side by side on a wide content area, stacked on a narrow one. Each pane keeps its own height and scrolls.
 */
export function OcrStage({
  input,
  dataUrl,
  inputError,
  onSourceSize,
  job,
  result,
  showMarkdown,
}: OcrStageProps) {
  const readout = ocrReadoutOf(job, result);

  return (
    <div className="ocr-stage">
      <div className="ocr-stage__panes">
        <section className="ocr-stage__pane" aria-label={INPUT_PANE_LABEL}>
          {input === null && <StageEmpty message={OCR_INPUT_HINT} />}
          {input !== null && dataUrl !== null && (
            <EnlargePicture
              title={input.name}
              src={dataUrl}
              alt={INPUT_ALT}
              enlargeLabel={INPUT_ENLARGE_LABEL}
              onOpenLocation={() => revealSavedImage(input.path)}
              onLoad={input.sourceSize ? undefined : onSourceSize}
            />
          )}
          {input !== null && dataUrl === null && inputError === null && (
            <Spinner label={OPENING_IMAGE_MESSAGE} />
          )}
        </section>
        <section className="ocr-stage__pane" aria-label={OCR_RESULT_TITLE}>
          {readout === "progress" && job && <OcrProgress job={job} />}
          {readout === "text" && result && (
            <OcrResultView result={result} showMarkdown={showMarkdown} />
          )}
          {readout === "cancelled" && <StageEmpty message={OCR_CANCELLED_MESSAGE} />}
          {readout === "placeholder" && <StageEmpty message={OCR_PLACEHOLDER_MESSAGE} />}
        </section>
      </div>
    </div>
  );
}
