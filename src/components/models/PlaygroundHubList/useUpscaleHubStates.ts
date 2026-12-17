import { activePlaygroundModelIds, useDownloadStore } from "../../../stores/downloadStore";
import { usePlaygroundStore } from "../../../stores/playgroundStore";
import type { UpscaleHubModel, UpscaleModel } from "../../../types";
import { type UpscaleHubState, upscaleHubStateOf } from "../../../utils/upscaleHub";

/** No models yet. One constant, so the selector returns the same reference on every read. */
const NO_MODELS: UpscaleModel[] = [];

/**
 * Each repo file's download state, read from the upscaling catalog and the running Playground downloads. An upscaling
 * file is not a GenieX model, so the GenieX models are not counted.
 */
export function useUpscaleHubStates(): (model: UpscaleHubModel) => UpscaleHubState {
  const models = usePlaygroundStore((s) => s.upscaleModels ?? NO_MODELS);
  const downloads = useDownloadStore((s) => s.downloads);
  const activeIds = activePlaygroundModelIds(downloads);
  return (model) => upscaleHubStateOf(model, models, activeIds);
}
