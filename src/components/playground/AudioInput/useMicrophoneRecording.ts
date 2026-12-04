import { useEffect, useRef, useState } from "react";
import { type MicrophoneCapture, startMicrophoneCapture } from "../../../services/microphone";
import { storeAudio } from "../../../services/playground";
import { useSpeechStore } from "../../../stores/speechStore";
import type { AudioTask } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import { recordingName, recordingSampleRate } from "../../../utils/speech";
import { EMPTY_RECORDING_MESSAGE, microphoneErrorMessage } from "../../../utils/speechText";
import { encodeResampledWav } from "../../../utils/wav";

export interface MicrophoneRecording {
  /** When the recording started, or null when none runs. */
  startedAt: number | null;
  /** The recording is being encoded and saved. */
  isSaving: boolean;
  error: string | null;
  startRecording: () => void;
  /** Stop, and save the recording as the speech input. */
  stopRecording: () => void;
}

/**
 * Records from the microphone and saves the recording as a WAV, which becomes the input of the task given.
 * The saved rate depends on the task (see `recordingSampleRate`).
 * The task is the one that was open when the recording stopped, so a switch while it saves does not move it.
 * Leaving the tab stops a recording still running, so the microphone is released.
 */
export function useMicrophoneRecording(task: AudioTask): MicrophoneRecording {
  const setAudio = useSpeechStore((s) => s.setAudio);
  const captureRef = useRef<MicrophoneCapture | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      captureRef.current?.stop();
      captureRef.current = null;
    };
  }, []);

  const startRecording = () => {
    if (captureRef.current) return;
    setError(null);
    startMicrophoneCapture()
      .then((capture) => {
        captureRef.current = capture;
        setStartedAt(Date.now());
      })
      .catch((err: unknown) => setError(microphoneErrorMessage(err)));
  };

  const stopRecording = () => {
    const capture = captureRef.current;
    if (!capture || startedAt === null) return;
    captureRef.current = null;
    const seconds = (Date.now() - startedAt) / 1000;
    setStartedAt(null);

    const recorded = capture.stop();
    if (recorded.samples.length === 0) {
      setError(EMPTY_RECORDING_MESSAGE);
      return;
    }
    const targetRate = recordingSampleRate(task, recorded.sampleRate);
    const wav = encodeResampledWav(recorded.samples, recorded.sampleRate, targetRate);

    setIsSaving(true);
    storeAudio(Array.from(wav), "wav")
      .then((audioPath) => setAudio(task, { audioPath, audioName: recordingName(seconds) }))
      .catch((err: unknown) => setError(errorMessage(err, "Could not save the recording.")))
      .finally(() => setIsSaving(false));
  };

  return { startedAt, isSaving, error, startRecording, stopRecording };
}
