import { Button } from "@fluentui/react-components";
import { AttachRegular } from "@fluentui/react-icons";
import { usePlaygroundStore } from "../../../stores/playgroundStore";
import {
  buildEditRequest,
  EDIT_SIZE_STEP,
  editBlockedReason,
  editPromptLabel,
  imageToImageModels,
  inputFileName,
} from "../../../utils/imageToImage";
import {
  CLEAR_INPUT_LABEL,
  EDIT_BAR_COPY,
  EDIT_INPUT_ALT,
  EDIT_PROGRESS_LABEL,
  EDIT_RESULT_COPY,
  EDIT_SIZE_HINT,
  EDIT_STAGE_EMPTY_MESSAGE,
  EDIT_TIME_INFO_LABEL,
  EDIT_TIME_NOTE,
  INPUT_DROP_LABEL,
  INPUT_ENLARGE_LABEL,
  INPUT_PICK_LABEL,
  PROMPT_PLACEHOLDER_INIT,
  PROMPT_PLACEHOLDER_REFERENCE,
} from "../../../utils/imageToImageText";
import { SD_CPP_NAME, SD_CPP_RUNTIME_ID } from "../../../utils/playground";
import {
  compareReason,
  GENERATE_LABEL,
  PICK_MODEL_MESSAGE,
  runtimeMissingMessage,
} from "../../../utils/playgroundText";
import { resultErrorMessage, resultForInput } from "../../../utils/resultStage";
import { buildToolNotices } from "../../../utils/toolNotices";
import { imageSettingsSummary } from "../../../utils/toolSummary";
import { jobOfKind, resultOfKind } from "../../../utils/upscale";
import { InfoTooltip } from "../../ui/InfoTooltip/InfoTooltip";
import { CompareToggle } from "../CompareToggle/CompareToggle";
import { AdvancedSettings } from "../ImageGeneration/AdvancedSettings/AdvancedSettings";
import { GenerationResultBar } from "../ImageGeneration/GenerationResultBar/GenerationResultBar";
import { ImageJobProgress } from "../ImageGeneration/ImageJobProgress/ImageJobProgress";
import { newImageJobId, useImageGeneration } from "../ImageGeneration/useImageGeneration";
import { ImagePowerNotice } from "../ImagePowerNotice/ImagePowerNotice";
import { InputChip } from "../InputChip/InputChip";
import { PictureStage } from "../PictureStage/PictureStage";
import { ResolutionPopover } from "../ResolutionPopover/ResolutionPopover";
import { ResultButtons } from "../ResultButtons/ResultButtons";
import { RunButton } from "../RunButton/RunButton";
import { ToolComposer } from "../ToolComposer/ToolComposer";
import { ToolShell } from "../ToolShell/ToolShell";
import { useInputPicture } from "../useInputPicture";
import { useResultStage } from "../useResultStage";
import { useRuntimeCheck } from "../useRuntimeCheck";
import { useInputImagePicker } from "./InputImagePicker/useInputImagePicker";
import { StrengthSetting } from "./StrengthSetting/StrengthSetting";

/**
 * Image to image: the stage shows the input picture, the running edit or the result. The input picture is attached in
 * the composer, or dropped on the stage. The models that take a picture are picked in the header's selector.
 */
export default function ImageToImagePanel() {
  const runtime = useRuntimeCheck(SD_CPP_RUNTIME_ID);
  const { generate, cancel: cancelJob } = useImageGeneration();
  const setInputImage = usePlaygroundStore((s) => s.setInputImage);
  const clearInputImage = usePlaygroundStore((s) => s.clearInputImage);
  const inputPicker = useInputImagePicker(setInputImage);

  const models = usePlaygroundStore((s) => s.models);
  const devices = usePlaygroundStore((s) => s.devices);
  const selectedModelId = usePlaygroundStore((s) => s.selectedModelId);
  const form = usePlaygroundStore((s) => s.form);
  const setForm = usePlaygroundStore((s) => s.setForm);
  const applySeed = usePlaygroundStore((s) => s.applySeed);
  const inputImage = usePlaygroundStore((s) => s.inputImage);
  const setInputSourceSize = usePlaygroundStore((s) => s.setInputSourceSize);
  const strength = usePlaygroundStore((s) => s.strength);
  const setStrength = usePlaygroundStore((s) => s.setStrength);
  const job = jobOfKind(
    usePlaygroundStore((s) => s.job),
    "generate",
  );
  const lastResult = resultOfKind(
    usePlaygroundStore((s) => s.result),
    "generate",
  );
  const inputPicture = useInputPicture(inputImage);
  const stage = useResultStage(resultForInput(lastResult, inputImage));

  const editModels = models ? imageToImageModels(models) : null;
  const selected = editModels?.find((m) => m.id === selectedModelId) ?? null;
  const kind = selected?.imageInput ?? null;
  const busy = job !== null;
  const blockedReason = editBlockedReason({
    runtime: runtime.status,
    model: selected,
    inputPath: inputImage?.path ?? null,
    prompt: form.prompt,
    jobRunning: busy,
  });
  const shownResult = stage.pictureShown ? stage.result : null;
  const canClear = !busy && inputImage !== null;
  const compareBlockedReason = compareReason(busy, stage.result !== null, stage.compareReady);

  const notices = buildToolNotices({
    runtimeMissing:
      runtime.status === "missing" ? runtimeMissingMessage("Image editing", SD_CPP_NAME) : null,
    runtimeError: runtime.error,
    pickModel: editModels !== null && selected === null ? PICK_MODEL_MESSAGE : null,
    warnings: [],
    errors: [
      inputPicker.error,
      inputPicture.error,
      busy ? null : resultErrorMessage(stage.result, stage.output.error, EDIT_RESULT_COPY),
    ],
  });

  const startEdit = () => {
    if (!selected || !inputImage) return;
    const request = buildEditRequest(newImageJobId(), selected, form, inputImage.path, strength);
    generate(request, form, inputImage.path, selected);
  };

  const takeResultAsInput = (path: string) => {
    setInputImage({ path, name: inputFileName(path), sourceSize: null });
  };

  return (
    <ToolShell
      stage={
        <PictureStage
          stageInput={
            inputImage
              ? {
                  input: inputImage,
                  dataUrl: inputPicture.dataUrl,
                  error: inputPicture.error,
                  onSourceSize: setInputSourceSize,
                  alt: EDIT_INPUT_ALT,
                  enlargeLabel: INPUT_ENLARGE_LABEL,
                }
              : null
          }
          jobRunning={busy}
          progress={job && <ImageJobProgress job={job} label={EDIT_PROGRESS_LABEL} />}
          emptyMessage={EDIT_STAGE_EMPTY_MESSAGE}
          copy={EDIT_RESULT_COPY}
          stage={stage}
        />
      }
      advanced={{
        disabled: busy,
        summary: imageSettingsSummary(form, kind === "init" ? strength : null),
        settings: (
          <AdvancedSettings
            form={form}
            model={selected}
            onChange={setForm}
            extra={kind === "init" && <StrengthSetting value={strength} onChange={setStrength} />}
          />
        ),
      }}
      notices={notices}
      drop={{ enabled: !busy, label: INPUT_DROP_LABEL, onDrop: inputPicker.dropFiles }}
      composer={
        <>
          <ImagePowerNotice />
          <ToolComposer
            files={
              inputImage && (
                <InputChip
                  input={inputImage}
                  dataUrl={inputPicture.dataUrl}
                  canRemove={!busy}
                  onRemove={clearInputImage}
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
                  onClick={inputPicker.chooseFile}
                />
              )
            }
            prompt={{
              label: editPromptLabel(kind),
              value: form.prompt,
              placeholder:
                kind === "reference" ? PROMPT_PLACEHOLDER_REFERENCE : PROMPT_PLACEHOLDER_INIT,
              disabled: busy,
              onChange: (prompt) => setForm({ prompt }),
            }}
            quick={
              <>
                <ResolutionPopover
                  width={form.width}
                  height={form.height}
                  nativeSize={selected?.defaults ?? null}
                  onChange={setForm}
                  step={EDIT_SIZE_STEP}
                  hint={EDIT_SIZE_HINT}
                  disabled={busy}
                />
                <InfoTooltip label={EDIT_TIME_INFO_LABEL} help={EDIT_TIME_NOTE} />
                {shownResult && (
                  <GenerationResultBar
                    result={shownResult}
                    devices={devices}
                    copy={EDIT_BAR_COPY}
                  />
                )}
              </>
            }
            actions={
              <>
                {compareBlockedReason === null && (
                  <CompareToggle checked={stage.comparing} onToggle={stage.toggleCompare} />
                )}
                <ResultButtons
                  disabled={busy}
                  savedPath={shownResult?.path ?? null}
                  seed={shownResult?.seed ?? null}
                  onUseAsInput={takeResultAsInput}
                  onUseSeed={applySeed}
                />
                {canClear && (
                  <Button appearance="secondary" onClick={clearInputImage}>
                    {CLEAR_INPUT_LABEL}
                  </Button>
                )}
                <RunButton
                  label={GENERATE_LABEL}
                  blockedReason={blockedReason}
                  running={busy}
                  onRun={startEdit}
                  onCancel={cancelJob}
                />
              </>
            }
          />
        </>
      }
    />
  );
}
