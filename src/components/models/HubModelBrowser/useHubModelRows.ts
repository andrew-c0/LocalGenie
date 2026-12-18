import { useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useSystemMemory } from "../../../hooks/useSystemMemory";
import type { HubModel } from "../../../services/hubApi";
import { isDownloadActive, useDownloadStore } from "../../../stores/downloadStore";
import { useModelStore } from "../../../stores/modelStore";
import {
  hubRowData,
  isLoadedModel,
  isSameInstalledName,
  type ModelListRowData,
} from "../../../utils/modelListRow";

/**
 * The row of a Hugging Face model as every Hub list shows it: installed on this device, downloading, or
 * loaded on the server, with its RAM fit. The system memory is read once here, not per row. The row function keeps
 * its identity while the download progress moves, so the rows do not re-render on every progress write.
 */
export function useHubModelRows(): (model: HubModel) => ModelListRowData {
  const systemMemory = useSystemMemory();
  const installedModels = useModelStore((st) => st.models);
  const loadedNames = useModelStore((st) => st.serverStatus.models);
  // The ids of the active downloads, compared by value: a progress write leaves them unchanged.
  const activeDownloadIds = useDownloadStore(
    useShallow((s) => s.downloads.filter((d) => isDownloadActive(d.status)).map((d) => d.id)),
  );
  const downloadingIds = useMemo(() => new Set(activeDownloadIds), [activeDownloadIds]);

  return useCallback(
    (model: HubModel) =>
      hubRowData(model, systemMemory, {
        installed: installedModels.some((local) => isSameInstalledName(local.name, model.id)),
        downloading: downloadingIds.has(model.id),
        loaded: isLoadedModel(loadedNames, model.id),
      }),
    [systemMemory, installedModels, loadedNames, downloadingIds],
  );
}
