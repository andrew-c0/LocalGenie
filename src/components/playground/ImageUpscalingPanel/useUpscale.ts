import * as playground from "../../../services/playground";
import { usePlaygroundStore } from "../../../stores/playgroundStore";
import type { UpscaleModel, UpscaleRequest } from "../../../types";
import { DEVICE_AUTO } from "../../../utils/playground";
import { runImagePageJob } from "../ImageGeneration/useImageGeneration";

/**
 * Start an upscale job. It waits its turn and frees the chat model when it needs the memory (see `runImagePageJob`).
 * Progress and the result come from the `PlaygroundRuntime` listeners, and cancel is the image cancel
 * (`useImageGeneration`).
 */
export function useUpscale() {
  const startJob = usePlaygroundStore((s) => s.startJob);

  return (request: UpscaleRequest, model: UpscaleModel) => {
    startJob({
      jobId: request.jobId,
      kind: "upscale",
      modelId: request.modelId,
      device: DEVICE_AUTO,
      inputPath: request.inputPath,
      startedAt: Date.now(),
      phase: "loading",
      step: 0,
      steps: 0,
      secondsPerStep: null,
    });
    runImagePageJob({
      jobId: request.jobId,
      label: "upscaling",
      modelName: model.name,
      modelBytes: model.sizeBytes,
      start: () => playground.upscaleImage(request),
    });
  };
}
