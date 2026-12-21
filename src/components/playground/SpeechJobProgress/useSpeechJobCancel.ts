import { stopPageJob } from "../../../services/playgroundPageJob";
import { useSpeechStore } from "../../../stores/speechStore";

/**
 * Stop the running speech job. A job that waits its turn ends at once; a started one is cancelled by its wait. Progress
 * and the outcome come from the `PlaygroundRuntime` listeners, or from `runSpeechPageJob` for a job that never reports.
 */
export function useSpeechJobCancel(): () => void {
  return () => {
    const job = useSpeechStore.getState().job;
    if (job) stopPageJob(job.jobId);
  };
}
