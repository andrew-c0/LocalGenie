import { usePlaygroundStore } from "../../../stores/playgroundStore";
import { inputFileName } from "../../../utils/imageToImage";
import {
  buildImageRequest,
  generateBlockedReason,
  SD_CPP_NAME,
  SD_CPP_RUNTIME_ID,
} from "../../../utils/playground";
import {
  GENERATE_LABEL,
  GENERATE_PROGRESS_LABEL,
  GENERATE_PROMPT_LABEL,
  GENERATE_PROMPT_PLACEHOLDER,
  GENERATE_RESULT_BAR_COPY,
  GENERATE_RESULT_COPY,
  PICK_MODEL_MESSAGE,
  runtimeMissingMessage,
  TEXT_STAGE_EMPTY_MESSAGE,
} from "../../../utils/playgroundText";
import { resultErrorMessage, textResultOf } from "../../../utils/resultStage";
import { buildToolNotices } from "../../../utils/toolNotices";
import { imageSettingsSummary } from "../../../utils/toolSummary";
import { jobOfKind, resultOfKind } from "../../../utils/upscale";
import { AdvancedSettings } from "../ImageGeneration/AdvancedSettings/AdvancedSettings";
import { GenerationResultBar } from "../ImageGeneration/GenerationResultBar/GenerationResultBar";
import { ImageJobProgress } from "../ImageGeneration/ImageJobProgress/ImageJobProgress";
import { newImageJobId, useImageGeneration } from "../ImageGeneration/useImageGeneration";
import { ImagePowerNotice } from "../ImagePowerNotice/ImagePowerNotice";
import { PictureStage } from "../PictureStage/PictureStage";
import { ResolutionPopover } from "../ResolutionPopover/ResolutionPopover";
import { ResultButtons } from "../ResultButtons/ResultButtons";
import { RunButton } from "../RunButton/RunButton";
import { ToolComposer } from "../ToolComposer/ToolComposer";
import { ToolShell } from "../ToolShell/ToolShell";
import { useResultStage } from "../useResultStage";
import { useRuntimeCheck } from "../useRuntimeCheck";

interface TextToImagePanelProps {
  /** Opens the image to image tab, once a result has been sent there as its input. */
  onOpenImageToImage: () => void;
}

/**
 * Text to image: the picture stage fills the content area, the advanced settings and the notices sit above the
 * composer, and the composer holds the prompt, the size and the buttons. The model is picked in the header's selector.
 * Files are not dropped here: the tool takes none.
 */
export default function TextToImagePanel({ onOpenImageToImage }: TextToImagePanelProps) {
  const runtime = useRuntimeCheck(SD_CPP_RUNTIME_ID);
  const { generate, cancel: cancelJob } = useImageGeneration();

  const models = usePlaygroundStore((s) => s.models);
  const devices = usePlaygroundStore((s) => s.devices);
  const selectedModelId = usePlaygroundStore((s) => s.selectedModelId);
  const form = usePlaygroundStore((s) => s.form);
  const setForm = usePlaygroundStore((s) => s.setForm);
  const applySeed = usePlaygroundStore((s) => s.applySeed);
  const setInputImage = usePlaygroundStore((s) => s.setInputImage);
  const job = jobOfKind(
    usePlaygroundStore((s) => s.job),
    "generate",
  );
  const lastResult = resultOfKind(
    usePlaygroundStore((s) => s.result),
    "generate",
  );
  const stage = useResultStage(textResultOf(lastResult));

  const selected = models?.find((m) => m.id === selectedModelId) ?? null;
  const busy = job !== null;
  const blockedReason = generateBlockedReason({
    runtime: runtime.status,
    model: selected,
    prompt: form.prompt,
    jobRunning: busy,
  });
  const shownResult = stage.pictureShown ? stage.result : null;

  const notices = buildToolNotices({
    runtimeMissing:
      runtime.status === "missing" ? runtimeMissingMessage("Image generation", SD_CPP_NAME) : null,
    runtimeError: runtime.error,
    pickModel: models !== null && selected === null ? PICK_MODEL_MESSAGE : null,
    warnings: [],
    errors: [
      busy ? null : resultErrorMessage(stage.result, stage.output.error, GENERATE_RESULT_COPY),
    ],
  });

  const startGenerate = () => {
    if (selected)
      generate(buildImageRequest(newImageJobId(), selected, form), form, null, selected);
  };

  const takeResultAsInput = (path: string) => {
    setInputImage({ path, name: inputFileName(path), sourceSize: null });
    onOpenImageToImage();
  };

  return (
    <ToolShell
      stage={
        <PictureStage
          stageInput={null}
          jobRunning={busy}
          progress={job && <ImageJobProgress job={job} label={GENERATE_PROGRESS_LABEL} />}
          emptyMessage={TEXT_STAGE_EMPTY_MESSAGE}
          copy={GENERATE_RESULT_COPY}
          stage={stage}
        />
      }
      advanced={{
        disabled: busy,
        summary: imageSettingsSummary(form, null),
        settings: <AdvancedSettings form={form} model={selected} onChange={setForm} />,
      }}
      notices={notices}
      composer={
        <>
          <ImagePowerNotice />
          <ToolComposer
            prompt={{
              label: GENERATE_PROMPT_LABEL,
              value: form.prompt,
              placeholder: GENERATE_PROMPT_PLACEHOLDER,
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
                  disabled={busy}
                />
                {shownResult && (
                  <GenerationResultBar
                    result={shownResult}
                    devices={devices}
                    copy={GENERATE_RESULT_BAR_COPY}
                  />
                )}
              </>
            }
            actions={
              <>
                <ResultButtons
                  disabled={busy}
                  savedPath={shownResult?.path ?? null}
                  seed={shownResult?.seed ?? null}
                  onUseAsInput={takeResultAsInput}
                  onUseSeed={applySeed}
                />
                <RunButton
                  label={GENERATE_LABEL}
                  blockedReason={blockedReason}
                  running={busy}
                  onRun={startGenerate}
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
