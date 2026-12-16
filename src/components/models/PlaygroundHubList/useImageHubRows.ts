import type { HubModel } from "../../../services/hubApi";
import { activePlaygroundModelIds, useDownloadStore } from "../../../stores/downloadStore";
import { usePlaygroundStore } from "../../../stores/playgroundStore";
import { imageHubRowData, imageRepoStateOf } from "../../../utils/imageHub";
import type { ModelListRowData } from "../../../utils/modelListRow";

/**
 * The row decoration of an image tool's Hugging Face list. A repo's state (downloaded, downloading) comes from the
 * image catalog and the running Playground downloads, not from the GenieX models.
 */
export function useImageHubRows(): (model: HubModel, row: ModelListRowData) => ModelListRowData {
  const models = usePlaygroundStore((s) => s.models);
  const downloads = useDownloadStore((s) => s.downloads);
  const activeIds = activePlaygroundModelIds(downloads);
  return (model, row) =>
    imageHubRowData(model, row, imageRepoStateOf(model.id, models ?? [], activeIds));
}
