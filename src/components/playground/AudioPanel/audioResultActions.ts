import { revealAudio } from "../../../services/playground";
import { copyText } from "../../../utils/clipboard";
import { errorMessage } from "../../../utils/errorMessage";
import { REVEAL_FAILED_TITLE } from "../../../utils/playgroundText";
import { TRANSCRIPT_COPIED_TITLE } from "../../../utils/speechText";
import { toast } from "../../../utils/toast";

/** Opens the folder of a saved audio file, with a toast when Explorer cannot. */
export function revealAudioFile(path: string): void {
  revealAudio(path).catch((err: unknown) => {
    toast.error(REVEAL_FAILED_TITLE, errorMessage(err));
  });
}

/** Copies the transcript to the clipboard, with a toast either way. */
export function copyTranscript(text: string): void {
  copyText(text)
    .then(() => toast.success(TRANSCRIPT_COPIED_TITLE))
    .catch((err: unknown) => toast.error("Could not copy the transcript", errorMessage(err)));
}
