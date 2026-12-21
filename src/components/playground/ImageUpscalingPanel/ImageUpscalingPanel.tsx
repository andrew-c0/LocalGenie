import { Button } from "@fluentui/react-components";
import { AttachRegular } from "@fluentui/react-icons";
import { usePlaygroundStore } from "../../../stores/playgroundStore";
import {
  INPUT_DROP_LABEL,
  INPUT_ENLARGE_LABEL,
  INPUT_HINT_LABEL,
  INPUT_PICK_LABEL,
} from "../../../utils/imageToImageText";
import { SD_CPP_NAME, SD_CPP_RUNTIME_ID } from "../../../utils/playground";
import {
  compareReason,
  PICK_MODEL_MESSAGE,
  runtimeMissingMessage,
} from "../../../utils/playgroundText";
import { resultErrorMessage, resultForInput } from "../../../utils/resultStage";
import { buildToolNotices } from "../../../utils/toolNotices";
import {
  buildUpscaleRequest,
  jobOfKind,
  oversizedInputWarning,
  resultOfKind,
  UPSCALE_FACTOR,
  upscaleBlockedReason,
} from "../../../utils/upscale";
import {
  UPSCALE_ACTION_LABEL,
  UPSCALE_CLEAR_LABEL,
  UPSCALE_INPUT_ALT,
  UPSCALE_INPUT_HINT,
  UPSCALE_RESULT_COPY,
  UPSCALE_RUNTIME_PURPOSE,
  UPSCALE_STAGE_EMPTY_MESSAGE,
} from "../../../utils/upscaleText";
import { InfoTooltip } from "../../ui/InfoTooltip/InfoTooltip";
import { Body } from "../../ui/Typography/Typography";
import { CompareToggle } from "../CompareToggle/CompareToggle";
import { newImageJobId, useImageGeneration } from "../ImageGeneration/useImageGeneration";
import { ImagePowerNotice } from "../ImagePowerNotice/ImagePowerNotice";
import { useInputImagePicker } from "../ImageToImagePanel/InputImagePicker/useInputImagePicker";
import { InputChip } from "../InputChip/InputChip";
import { PictureStage } from "../PictureStage/PictureStage";
import { ResultButtons } from "../ResultButtons/ResultButtons";
import { RunButton } from "../RunButton/RunButton";
import { ToolComposer } from "../ToolComposer/ToolComposer";
import { ToolShell } from "../ToolShell/ToolShell";
import { useInputPicture } from "../useInputPicture";
import { useResultStage } from "../useResultStage";
import { useRuntimeCheck } from "../useRuntimeCheck";
import { UpscaleProgress } from "./UpscaleProgress/UpscaleProgress";
import { UpscaleResultBar } from "./UpscaleResultBar";
import { useUpscale } from "./useUpscale";

/**
 * Image upscaling (CPU only): the stage shows the picture, the upscaled result or the comparison. The picture is
 * attached in the composer or dropped on the stage. The upscaling model is picked in the header's selector.
 */
export default function ImageUpscalingPanel() {
  const runtime = useRuntimeCheck(SD_CPP_RUNTIME_ID);
  const upscale = useUpscale();
  const { cancel } = useImageGeneration();

  const models = usePlaygroundStore((s) => s.upscaleModels);
  const selectedModelId = usePlaygroundStore((s) => s.upscaleModelId);
  const input = usePlaygroundStore((s) => s.upscaleInput);
  const setInput = usePlaygroundStore((s) => s.setUpscaleInput);
  const setInputSize = usePlaygroundStore((s) => s.setUpscaleInputSize);
  const clearInput = usePlaygroundStore((s) => s.clearUpscaleInput);
  const anyJob = usePlaygroundStore((s) => s.job);
  const job = jobOfKind(anyJob, "upscale");
  const lastResult = resultOfKind(
    usePlaygroundStore((s) => s.result),
    "upscale",
  );
  const picker = useInputImagePicker(setInput);
  const inputPicture = useInputPicture(input);
  const stage = useResultStage(resultForInput(lastResult, input));

  const selected = models?.find((m) => m.id === selectedModelId) ?? null;
  const busy = job !== null;
  const blockedReason = upscaleBlockedReason({
    runtime: runtime.status,
    model: selected,
    inputPath: input?.path ?? null,
    inputSize: input?.sourceSize ?? null,
    jobRunning: anyJob !== null,
  });
  const shownResult = stage.pictureShown ? stage.result : null;
  const canClear = !busy && input !== null;
  const compareBlockedReason = compareReason(busy, stage.result !== null, stage.compareReady);

  const notices = buildToolNotices({
    runtimeMissing:
      runtime.status === "missing"
        ? runtimeMissingMessage(UPSCALE_RUNTIME_PURPOSE, SD_CPP_NAME)
        : null,
    runtimeError: runtime.error,
    pickModel: models !== null && selected === null ? PICK_MODEL_MESSAGE : null,
    warnings: [oversizedInputWarning(input?.sourceSize ?? null)],
    errors: [
      picker.error,
      inputPicture.error,
      busy ? null : resultErrorMessage(stage.result, stage.output.error, UPSCALE_RESULT_COPY),
    ],
  });

  const start = () => {
    if (!selected || !input) return;
    upscale(buildUpscaleRequest(newImageJobId(), selected, input.path), selected);
  };

  return (
    <ToolShell
      stage={
        <PictureStage
          stageInput={
            input
              ? {
                  input,
                  dataUrl: inputPicture.dataUrl,
                  error: inputPicture.error,
                  onSourceSize: setInputSize,
                  alt: UPSCALE_INPUT_ALT,
                  enlargeLabel: INPUT_ENLARGE_LABEL,
                }
              : null
          }
          jobRunning={busy}
          progress={job && <UpscaleProgress job={job} />}
          emptyMessage={UPSCALE_STAGE_EMPTY_MESSAGE}
          copy={UPSCALE_RESULT_COPY}
          stage={stage}
        />
      }
      notices={notices}
      drop={{ enabled: !busy, label: INPUT_DROP_LABEL, onDrop: picker.dropFiles }}
      composer={
        <>
          <ImagePowerNotice />
          <ToolComposer
            files={
              input && (
                <InputChip
                  input={input}
                  dataUrl={inputPicture.dataUrl}
                  canRemove={!busy}
                  onRemove={clearInput}
                />
              )
            }
            attach={
              !busy && (
                <Button
                  appearance="secondary"
                  icon={<AttachRegular />}
                  aria-label={INPUT_PICK_LABEL}
                  title={INPUT_PICK_LABEL}
                  onClick={picker.chooseFile}
                />
              )
            }
            quick={
              <>
                <Body>Scale {UPSCALE_FACTOR}x</Body>
                <InfoTooltip label={INPUT_HINT_LABEL} help={UPSCALE_INPUT_HINT} />
                {shownResult && <UpscaleResultBar result={shownResult} />}
              </>
            }
            actions={
              <>
                {compareBlockedReason === null && (
                  <CompareToggle checked={stage.comparing} onToggle={stage.toggleCompare} />
                )}
                <ResultButtons disabled={busy} savedPath={shownResult?.path ?? null} seed={null} />
                {canClear && (
                  <Button appearance="secondary" onClick={clearInput}>
                    {UPSCALE_CLEAR_LABEL}
                  </Button>
                )}
                <RunButton
                  label={UPSCALE_ACTION_LABEL}
                  blockedReason={blockedReason}
                  running={busy}
                  onRun={start}
                  onCancel={cancel}
                />
              </>
            }
          />
        </>
      }
    />
  );
}
