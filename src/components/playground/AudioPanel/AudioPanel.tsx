import { audioInputBlockedReason } from "../../../utils/audioInput";
import { savedPathOf, taskTakesAudio, transcriptText } from "../../../utils/audioTask";
import {
  AUDIO_CARD_TITLE,
  AUDIO_DROP_LABEL,
  AUDIO_TASK_LABEL,
  AUDIO_TASK_OPTIONS,
  audioEmptyMessage,
  SPEAK_TEXT_LABEL,
  SPEAK_TEXT_PLACEHOLDER,
} from "../../../utils/audioText";
import { PICK_MODEL_MESSAGE, runtimeMissingMessage } from "../../../utils/playgroundText";
import { SHERPA_NAME } from "../../../utils/speech";
import { buildToolNotices } from "../../../utils/toolNotices";
import { ChipRow } from "../../ui/ChipRow/ChipRow";
import { Flex } from "../../ui/Flex/Flex";
import { AudioAttachButton } from "../AudioInput/AudioAttachButton";
import { AudioChip } from "../AudioInput/AudioChip/AudioChip";
import { RecordButton } from "../AudioInput/RecordButton";
import { useAudioFilePicker } from "../AudioInput/useAudioFilePicker";
import { useMicrophoneRecording } from "../AudioInput/useMicrophoneRecording";
import { ToolComposer } from "../ToolComposer/ToolComposer";
import { ToolShell } from "../ToolShell/ToolShell";
import { AudioActions } from "./AudioActions";
import { AudioResultSummary } from "./AudioResultSummary";
import { AudioSettings } from "./AudioSettings";
import { AudioStage } from "./AudioStage/AudioStage";
import { copyTranscript, revealAudioFile } from "./audioResultActions";
import { useAudioEntryTask } from "./useAudioEntryTask";
import { useAudioPanel } from "./useAudioPanel";
import "./AudioPanel.css";

/**
 * The Audio tool on the tool shell. The task switch sits on top in the same place for every task. The content shows the
 * input clip and the result; the composer holds the clip's chip, the text to speak, the quick controls and the buttons.
 */
export default function AudioPanel() {
  useAudioEntryTask();
  const panel = useAudioPanel();
  const { task, enhanceKind, job, shownResult } = panel;
  const takesAudio = taskTakesAudio(task, panel.needsReference);
  const picker = useAudioFilePicker(task, takesAudio);
  const recording = useMicrophoneRecording(task);
  const busy = job !== null;
  const clip = takesAudio ? panel.audio : null;
  const stageClip = recording.startedAt === null && !recording.isSaving ? clip : null;
  const savedPath = savedPathOf(shownResult);
  // Choosing a file and starting a recording are allowed at the same times.
  const canAddAudio =
    audioInputBlockedReason({
      takesAudio,
      jobRunning: busy,
      recording: recording.startedAt !== null,
      saving: recording.isSaving,
    }) === null;

  const notices = buildToolNotices({
    runtimeMissing:
      panel.runtime.status === "missing"
        ? runtimeMissingMessage(AUDIO_CARD_TITLE, SHERPA_NAME)
        : null,
    runtimeError: panel.runtime.error,
    pickModel: panel.models !== null && panel.selected === null ? PICK_MODEL_MESSAGE : null,
    warnings: [],
    errors: [picker.error, recording.error, panel.failureMessage],
  });

  return (
    <div className="audio-panel">
      <Flex justify="end">
        <ChipRow
          ariaLabel={AUDIO_TASK_LABEL}
          options={AUDIO_TASK_OPTIONS}
          value={task}
          onChange={panel.setAudioTask}
        />
      </Flex>
      <ToolShell
        stage={
          <AudioStage
            task={task}
            clip={stageClip}
            emptyMessage={audioEmptyMessage(task, panel.needsReference)}
            job={job}
            result={shownResult}
            onUseAsInput={panel.takeAsInput}
          />
        }
        notices={notices}
        drop={{ enabled: !busy, label: AUDIO_DROP_LABEL, onDrop: picker.dropFiles }}
        composer={
          <ToolComposer
            files={
              takesAudio && recording.startedAt === null && clip ? (
                <AudioChip clip={clip} canRemove={!busy} onRemove={panel.clearAudio} />
              ) : undefined
            }
            attach={
              takesAudio && canAddAudio ? (
                <AudioAttachButton onChoose={picker.chooseFile} />
              ) : undefined
            }
            prompt={
              task === "speak"
                ? {
                    label: SPEAK_TEXT_LABEL,
                    value: panel.form.text,
                    placeholder: SPEAK_TEXT_PLACEHOLDER,
                    disabled: busy,
                    onChange: (text) => panel.setForm({ text }),
                  }
                : undefined
            }
            quick={
              <>
                {takesAudio && <RecordButton canStart={canAddAudio} recording={recording} />}
                <AudioSettings
                  task={task}
                  form={panel.form}
                  onFormChange={panel.setForm}
                  voices={panel.voices}
                  voiceId={panel.voiceId}
                  needsReference={panel.needsReference}
                  enhanceKind={enhanceKind}
                  onEnhanceKindChange={panel.setEnhanceKind}
                />
                {shownResult && <AudioResultSummary result={shownResult} savedPath={savedPath} />}
              </>
            }
            actions={
              <AudioActions
                task={task}
                enhanceKind={enhanceKind}
                savedPath={savedPath}
                transcript={transcriptText(shownResult)}
                jobRunning={busy}
                blockedReason={panel.blockedReason}
                onRun={panel.run}
                onCancel={panel.cancel}
                onReveal={revealAudioFile}
                onCopy={copyTranscript}
                onUseAsInput={(path) => panel.takeAsInput(path, "transcribe")}
              />
            }
          />
        }
      />
    </div>
  );
}
