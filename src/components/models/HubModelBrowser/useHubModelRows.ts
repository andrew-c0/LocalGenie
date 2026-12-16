import { useSystemMemory } from "../../../hooks/useSystemMemory";
import type { HubModel } from "../../../services/hubApi";
import { isDownloadActive, useDownloadStore } from "../../../stores/downloadStore";
import { useModelStore } from "../../../stores/modelStore";
import {
  hubRowData,
  isLoadedModel,
  isSameModel,
  type ModelListRowData,
} from "../../../utils/modelListRow";

/**
 * The row of a Hugging Face model as every Hub list shows it: installed on this device, downloading, or
 * loaded on the server, with its RAM fit. The system memory is read once here, not per row.
 */
export function useHubModelRows(): (model: HubModel) => ModelListRowData {
  const systemMemory = useSystemMemory();
  const installedModels = useModelStore((st) => st.models);
  const loadedNames = useModelStore((st) => st.serverStatus.models);
  const downloads = useDownloadStore((s) => s.downloads);
  const activeIds = new Set(downloads.filter((d) => isDownloadActive(d.status)).map((d) => d.id));

  return (model: HubModel) =>
    hubRowData(model, systemMemory, {
      installed: installedModels.some((local) => isSameModel(local.name, model.id)),
      downloading: activeIds.has(model.id),
      loaded: isLoadedModel(loadedNames, model.id),
    });
}
