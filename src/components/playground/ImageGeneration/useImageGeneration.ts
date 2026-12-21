import * as playground from "../../../services/playground";
import {
  type PageJob,
  type PageJobEnd,
  runPlaygroundPageJob,
  stopPageJob,
} from "../../../services/playgroundPageJob";
import { usePlaygroundStore } from "../../../stores/playgroundStore";
import type { ImageForm, ImageGenerateRequest, ImageModel } from "../../../types";

/** A new id for an image job. The request and the job share it. */
export function newImageJobId(): string {
  return `img-${Date.now()}`;
}

/**
 * Runs an image job (generation, editing, upscaling) through the swap manager. The page's listeners store its progress
 * and its end report. A job that never reports (stopped before it started, refused, blocked by memory) is recorded as
 * the job's result here, so the page does not stay busy.
 */
export function runImagePageJob(job: Omit<PageJob, "doneEvent" | "cancel">): void {
  void runPlaygroundPageJob({
    ...job,
    doneEvent: playground.PLAYGROUND_IMAGE_DONE_EVENT,
    cancel: () => playground.cancelImage(job.jobId),
  }).then((end) => finishUnreportedImageJob(job.jobId, end));
}

function finishUnreportedImageJob(jobId: string, end: PageJobEnd): void {
  if (end.kind === "reported") return;
  usePlaygroundStore.getState().finishJob({
    jobId,
    status: end.kind === "stopped" ? "cancelled" : "error",
    path: null,
    error: end.kind === "failed" ? end.message : null,
    seed: null,
    seconds: null,
  });
}

/**
 * Start and stop an image generation, for text to image and image to image alike. Progress and the result come from
 * the `PlaygroundRuntime` listeners. The job waits its turn behind the tool jobs and frees the chat model when it needs
 * the memory (see `runPlaygroundPageJob`).
 */
export function useImageGeneration() {
  const startJob = usePlaygroundStore((s) => s.startJob);

  /**
   * Start the job a request describes. `form` gives the compute choice; `inputPath` is the picture an
   * edit works on, or null for text to image; `model` is the image model the request runs on.
   */
  const generate = (
    request: ImageGenerateRequest,
    form: ImageForm,
    inputPath: string | null,
    model: ImageModel,
  ) => {
    startJob({
      jobId: request.jobId,
      kind: "generate",
      modelId: request.modelId,
      device: form.device,
      inputPath,
      startedAt: Date.now(),
      phase: "loading",
      step: 0,
      steps: request.steps,
      secondsPerStep: null,
    });
    runImagePageJob({
      jobId: request.jobId,
      label: inputPath === null ? "image generation" : "image editing",
      modelName: model.name,
      modelBytes: model.totalBytes,
      start: () => playground.generateImage(request),
    });
  };

  /** Stops the running image job: at once when it waits its turn, else through its wait, which cancels it. */
  const cancel = () => {
    const job = usePlaygroundStore.getState().job;
    if (job) stopPageJob(job.jobId);
  };

  return { generate, cancel };
}
