import { Button } from "@fluentui/react-components";
import { MicRegular, StopRegular } from "@fluentui/react-icons";
import {
  RECORD_LABEL,
  SAVING_RECORDING_LABEL,
  STOP_RECORDING_LABEL,
} from "../../../utils/audioText";
import { formatElapsed } from "../../../utils/playground";
import { Meta } from "../../ui/Typography/Typography";
import { useNow } from "../useNow";
import type { MicrophoneRecording } from "./useMicrophoneRecording";

const CLOCK_TICK_MS = 1000;

interface RecordButtonProps {
  /** A recording can start now. */
  canStart: boolean;
  recording: MicrophoneRecording;
}

/**
 * Record, in the composer's button row. It becomes Stop with the elapsed time while a recording runs, because it is
 * the way out of it, and is otherwise shown only while a recording can start.
 */
export function RecordButton({ canStart, recording }: RecordButtonProps) {
  const now = useNow(CLOCK_TICK_MS);
  const { startedAt } = recording;

  return (
    <>
      {startedAt !== null ? (
        <Button appearance="secondary" icon={<StopRegular />} onClick={recording.stopRecording}>
          {`${STOP_RECORDING_LABEL} (${formatElapsed(now - startedAt)})`}
        </Button>
      ) : (
        canStart && (
          <Button appearance="secondary" icon={<MicRegular />} onClick={recording.startRecording}>
            {RECORD_LABEL}
          </Button>
        )
      )}
      {recording.isSaving && <Meta>{SAVING_RECORDING_LABEL}</Meta>}
    </>
  );
}
