import { cancelSpeech, PLAYGROUND_SPEECH_DONE_EVENT } from "../../../services/playground";
import {
  type PageJob,
  type PageJobEnd,
  runPlaygroundPageJob,
} from "../../../services/playgroundPageJob";
import { useSpeechStore } from "../../../stores/speechStore";
import type { SpeechKind } from "../../../types";
import { cancelledSpeechResult, failedSpeechResult } from "../../../utils/speech";
import { speechFailedTitle } from "../../../utils/speechText";
import { toast } from "../../../utils/toast";

/** A speech job the Audio tool starts: its kind, and the page job it runs as. */
export interface SpeechPageJob extends Omit<PageJob, "doneEvent" | "cancel"> {
  kind: SpeechKind;
}

/**
 * Runs a speech job (speech to text, text to speech, audio to audio) through the swap manager. The page's listeners store
 * its progress and its end report. A job that never reports is recorded as the job's result here: a stopped one as
 * cancelled, a refused or blocked one as failed, with its reason raised as a toast.
 */
export function runSpeechPageJob(job: SpeechPageJob): void {
  void runPlaygroundPageJob({
    ...job,
    doneEvent: PLAYGROUND_SPEECH_DONE_EVENT,
    cancel: () => cancelSpeech(job.jobId),
  }).then((end) => finishUnreportedSpeechJob(job, end));
}

function finishUnreportedSpeechJob(job: SpeechPageJob, end: PageJobEnd): void {
  if (end.kind === "reported") return;
  const finishJob = useSpeechStore.getState().finishJob;
  if (end.kind === "stopped") {
    finishJob(cancelledSpeechResult(job.jobId, job.kind));
    return;
  }
  finishJob(failedSpeechResult(job.jobId, job.kind, end.message));
  toast.error(speechFailedTitle(job.kind), end.message);
}
