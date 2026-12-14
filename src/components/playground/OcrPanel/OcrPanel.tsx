import { Button, Switch } from "@fluentui/react-components";
import { AttachRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useModelStore } from "../../../stores/modelStore";
import { useOcrStore } from "../../../stores/ocrStore";
import { formatDuration } from "../../../utils/format";
import { INPUT_DROP_LABEL, INPUT_PICK_LABEL } from "../../../utils/imageToImageText";
import {
  effectiveOcrMode,
  ocrBlockedReason,
  ocrFailureMessage,
  ocrModeChoices,
  ocrOversizedWarning,
  ocrResultText,
} from "../../../utils/ocr";
import {
  OCR_ACTION_LABEL,
  OCR_COPY_LABEL,
  OCR_MARKDOWN_LABEL,
  OCR_SAVE_LABEL,
  ocrTookLabel,
} from "../../../utils/ocrText";
import { PICK_MODEL_MESSAGE } from "../../../utils/playgroundText";
import { buildToolNotices } from "../../../utils/toolNotices";
import { Meta } from "../../ui/Typography/Typography";
import { useInputImagePicker } from "../ImageToImagePanel/InputImagePicker/useInputImagePicker";
import { InputChip } from "../InputChip/InputChip";
import { RunButton } from "../RunButton/RunButton";
import { ToolComposer } from "../ToolComposer/ToolComposer";
import { ToolShell } from "../ToolShell/ToolShell";
import { useInputPicture } from "../useInputPicture";
import { OcrModeControl } from "./OcrModeControl/OcrModeControl";
import { OcrStage } from "./OcrStage/OcrStage";
import { copyOcrText, saveOcrResultText } from "./ocrResultActions";
import { useOcr } from "./useOcr";

/**
 * OCR on the tool shell: the input picture and the recognised text side by side in the content area, the picture is
 * attached in the composer or dropped on the content. The model and where it runs are picked in the header's selector.
 */
export default function OcrPanel() {
  const { run, cancel } = useOcr();

  const models = useOcrStore((s) => s.models);
  const selectedModelId = useOcrStore((s) => s.selectedModelId);
  const serverRunning = useModelStore((s) => s.serverStatus.running);
  const serverStarting = useOcrStore((s) => s.serverStarting);
  const chosenMode = useOcrStore((s) => s.mode);
  const setMode = useOcrStore((s) => s.setMode);
  const input = useOcrStore((s) => s.input);
  const setInput = useOcrStore((s) => s.setInput);
  const clearInput = useOcrStore((s) => s.clearInput);
  const setInputSize = useOcrStore((s) => s.setInputSize);
  const job = useOcrStore((s) => s.job);
  const result = useOcrStore((s) => s.result);
  const picker = useInputImagePicker(setInput);
  const inputPicture = useInputPicture(input);
  const [showMarkdown, setShowMarkdown] = useState(false);

  const selected = models?.find((m) => m.id === selectedModelId) ?? null;
  const mode = effectiveOcrMode(selected, chosenMode);
  const busy = job !== null;
  const text = ocrResultText(result);
  const hasText = text !== "";
  const blockedReason = ocrBlockedReason({
    model: selected,
    inputPath: input?.path ?? null,
    serverRunning,
    serverStarting,
    jobRunning: busy,
  });

  const notices = buildToolNotices({
    runtimeMissing: null,
    runtimeError: null,
    pickModel: models !== null && selected === null ? PICK_MODEL_MESSAGE : null,
    warnings: [ocrOversizedWarning(input?.sourceSize ?? null)],
    errors: [picker.error, inputPicture.error, ocrFailureMessage(result, busy)],
  });

  const start = () => {
    if (!selected || !input) return;
    run(selected, input.path, input.name, mode);
  };

  return (
    <ToolShell
      stage={
        <OcrStage
          input={input}
          dataUrl={inputPicture.dataUrl}
          inputError={inputPicture.error}
          onSourceSize={setInputSize}
          job={job}
          result={result}
          showMarkdown={showMarkdown}
        />
      }
      notices={notices}
      drop={{ enabled: !busy, label: INPUT_DROP_LABEL, onDrop: picker.dropFiles }}
      composer={
        <ToolComposer
          files={
            <>
              {!busy && (
                <Button
                  appearance="secondary"
                  icon={<AttachRegular />}
                  aria-label={INPUT_PICK_LABEL}
                  title={INPUT_PICK_LABEL}
                  onClick={picker.chooseFile}
                />
              )}
              {input && (
                <InputChip
                  input={input}
                  dataUrl={inputPicture.dataUrl}
                  canRemove={!busy}
                  onRemove={clearInput}
                />
              )}
            </>
          }
          quick={
            <>
              <OcrModeControl
                choices={ocrModeChoices(selected?.modes ?? [])}
                mode={mode}
                disabled={busy || (selected?.modes.length ?? 0) <= 1}
                onModeChange={setMode}
              />
              <Switch
                label={OCR_MARKDOWN_LABEL}
                checked={showMarkdown}
                disabled={!hasText}
                onChange={(_, data) => setShowMarkdown(data.checked)}
              />
              {result?.status === "done" && result.seconds !== null && (
                <Meta>{ocrTookLabel(formatDuration(result.seconds * 1000))}</Meta>
              )}
            </>
          }
          actions={
            <>
              {result && hasText && (
                <Button appearance="secondary" onClick={() => copyOcrText(result)}>
                  {OCR_COPY_LABEL}
                </Button>
              )}
              {result && hasText && (
                <Button appearance="secondary" onClick={() => saveOcrResultText(result)}>
                  {OCR_SAVE_LABEL}
                </Button>
              )}
              <RunButton
                label={OCR_ACTION_LABEL}
                blockedReason={blockedReason}
                running={busy}
                onRun={start}
                onCancel={cancel}
              />
            </>
          }
        />
      }
    />
  );
}
