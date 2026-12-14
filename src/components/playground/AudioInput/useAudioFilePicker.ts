import { useState } from "react";
import { pickAttachment } from "../../../services/attachments";
import { useSpeechStore } from "../../../stores/speechStore";
import type { AudioTask } from "../../../types";
import { audioDropOutcome } from "../../../utils/audioInput";
import { errorMessage } from "../../../utils/errorMessage";
import { fileNameOf, isWavPath } from "../../../utils/speech";
import { NOT_WAV_MESSAGE } from "../../../utils/speechText";

export interface AudioFilePicker {
  /** Open the file dialog. A WAV file becomes the input clip of the task; another file is refused. Does nothing when the task takes no audio. */
  chooseFile: () => void;
  /** Takes the paths of a drop as the input clip, under the same rule as the dialog. */
  dropFiles: (paths: string[]) => void;
  error: string | null;
}

/**
 * Picks a WAV file for one task's input clip, with the app's audio file dialog or a drop on the Audio stage. A task that
 * takes no audio refuses both.
 */
export function useAudioFilePicker(task: AudioTask, takesAudio: boolean): AudioFilePicker {
  const setAudio = useSpeechStore((s) => s.setAudio);
  const [error, setError] = useState<string | null>(null);

  const attach = (path: string) => setAudio(task, { audioPath: path, audioName: fileNameOf(path) });

  const chooseFile = () => {
    if (!takesAudio) return;
    setError(null);
    pickAttachment("audio", ["wav"])
      .then((path) => {
        if (!path) return;
        if (!isWavPath(path)) {
          setError(NOT_WAV_MESSAGE);
          return;
        }
        attach(path);
      })
      .catch((err: unknown) => setError(errorMessage(err, "Could not open the file dialog.")));
  };

  const dropFiles = (paths: string[]) => {
    setError(null);
    const outcome = audioDropOutcome(paths, takesAudio);
    if (outcome.kind === "accept") attach(outcome.path);
    else if (outcome.kind === "reject") setError(outcome.message);
  };

  return { chooseFile, dropFiles, error };
}
