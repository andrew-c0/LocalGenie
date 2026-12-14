import { useModelStore } from "../../stores/modelStore";
import { engineOf, modelSettingsKey, sameModel } from "../../utils/modelSettings";
import { settingsButtons } from "../../utils/settingsButtons";
import { diskSizeOf } from "../ui/ModelCard/modelCardData";
import { Body } from "../ui/Typography/Typography";
import PerModelSettings from "./sections/PerModelSettings";
import type { ActionState } from "./sections/types";
import { useCapabilityScan } from "./useCapabilityScan";
import { useDisplayedModel } from "./useDisplayedModel";
import { useModelCapabilities } from "./useModelCapabilities";
import "./ModelSettings.css";

/**
 * Settings > Inference & Sampling > Per model: the model picker and its scan, then the settings of the model shown.
 * The model shown starts as the loaded one (or the first downloaded), and stays where the user picks it.
 */
export default function PerModelPage() {
  const activeModelId = useModelStore((s) => s.activeModelId);
  const downloadedModels = useModelStore((s) => s.models);
  const compute = useModelStore((s) => s.compute);

  const { displayModel, selectModel } = useDisplayedModel(
    activeModelId,
    downloadedModels[0]?.name ?? null,
  );
  const settingsKey = displayModel ? modelSettingsKey(displayModel) : null;
  const scan = useCapabilityScan(settingsKey ?? "");
  const {
    capabilities,
    error: capabilitiesError,
    retry: retryCapabilities,
  } = useModelCapabilities(settingsKey);

  if (!displayModel || !settingsKey) {
    return <Body>Download a model to set its own settings.</Body>;
  }

  const model = downloadedModels.find((m) => modelSettingsKey(m.name) === settingsKey);
  const scanButtons = settingsButtons({
    loadedModel: activeModelId,
    selectedModel: displayModel,
    scanning: scan.phase === "scanning",
  });
  // Any scan waits while another one runs, including a scan of another model.
  const actions: ActionState = {
    blocked: scan.busy,
    runAction: {
      scan: scan.start,
      reloadAndScan: scan.reloadAndScan,
      cancelScan: scan.cancel,
    },
  };

  return (
    <PerModelSettings
      key={settingsKey}
      modelNames={downloadedModels.map((m) => m.name)}
      modelName={displayModel}
      settingsKey={settingsKey}
      engine={engineOf(model)}
      sizeOnDisk={model ? diskSizeOf(model.size) : null}
      compute={compute}
      isModelLoaded={activeModelId !== null && sameModel(activeModelId, displayModel)}
      onSelectModel={selectModel}
      scan={scan}
      capabilities={capabilities}
      capabilitiesError={capabilitiesError}
      onRetryCapabilities={retryCapabilities}
      scanButtons={scanButtons}
      actions={actions}
    />
  );
}
