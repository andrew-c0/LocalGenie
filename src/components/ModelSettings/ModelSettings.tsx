import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useModelStore } from "../../stores/modelStore";
import { engineOf, modelSettingsKey } from "../../utils/modelSettings";
import { type SettingsAction, settingsButtons } from "../../utils/settingsButtons";
import {
  SETTINGS_SCOPE_OPTIONS,
  type SettingsScope,
  scopeDescription,
  scopeFromState,
} from "../../utils/settingsScope";
import { ChipRow } from "../ui/ChipRow/ChipRow";
import { Flex } from "../ui/Flex/Flex";
import { Body, Meta } from "../ui/Typography/Typography";
import AllModelsSaveBar from "./sections/AllModelsSaveBar";
import AllModelsSettings from "./sections/AllModelsSettings";
import DispatchSaveBar from "./sections/DispatchSaveBar";
import DispatchSettings from "./sections/DispatchSettings";
import PerModelSaveBar from "./sections/PerModelSaveBar";
import PerModelSettings from "./sections/PerModelSettings";
import type { ActionState } from "./sections/types";
import { useAllModelsDrafts } from "./sections/useAllModelsDrafts";
import { useDispatchDrafts } from "./sections/useDispatchDrafts";
import { useCapabilityScan } from "./useCapabilityScan";
import { useDisplayedModel } from "./useDisplayedModel";
import { useModelCapabilities } from "./useModelCapabilities";
import { useModelSettingsForm } from "./useModelSettingsForm";
import "./ModelSettings.css";

/**
 * Inference settings, in three views: the settings for all models, the settings of one model, or the
 * settings of Dispatch. One view shows at a time, with its own save bar at the bottom. The drafts live
 * here, so they survive a switch between the views.
 */
export default function ModelSettings() {
  const activeModelId = useModelStore((s) => s.activeModelId);
  const downloadedModels = useModelStore((s) => s.models);
  const compute = useModelStore((s) => s.compute);

  const location = useLocation();
  const [scope, setScope] = useState<SettingsScope>(() => scopeFromState(location.state));
  const allDrafts = useAllModelsDrafts();
  const dispatchDrafts = useDispatchDrafts();
  const { displayModel, selectModel } = useDisplayedModel(
    activeModelId,
    downloadedModels[0]?.name ?? null,
  );
  const settingsKey = displayModel ? modelSettingsKey(displayModel) : null;
  const form = useModelSettingsForm(displayModel ?? "", settingsKey ?? "");
  const scan = useCapabilityScan(settingsKey ?? "");
  const { capabilities, error: capabilitiesError } = useModelCapabilities(settingsKey);

  const model = downloadedModels.find((m) => modelSettingsKey(m.name) === settingsKey);
  const buttons = settingsButtons({
    loadedModel: activeModelId,
    selectedModel: displayModel ?? "",
    scanning: scan.phase === "scanning",
  });
  // Any save or scan waits while another one runs, including a scan of another model.
  const blocked = form.pending !== null || scan.busy;
  const actions: ActionState = {
    pending: form.pending,
    blocked,
    runAction: {
      save: () => form.save(),
      saveAndLoad: () => form.saveAndLoad(),
      scan: () => scan.start(),
      reloadAndScan: () => scan.reloadAndScan(),
      cancelScan: scan.cancel,
    },
  };
  const isSave = (action: SettingsAction) => action === "save" || action === "saveAndLoad";
  const saveButtons = buttons.filter((b) => isSave(b.action));
  // The scan button reads "Scan capabilities"; Reload & Scan and Cancel scan keep their own labels.
  const scanButtons = buttons
    .filter((b) => !isSave(b.action))
    .map((b) => (b.action === "scan" ? { ...b, label: "Scan capabilities" } : b));

  return (
    <div className="model-settings__root">
      <Flex direction="column" gap="xs" align="start">
        <ChipRow<SettingsScope>
          ariaLabel="Settings to show"
          options={SETTINGS_SCOPE_OPTIONS}
          value={scope}
          onChange={setScope}
        />
        <Meta>{scopeDescription(scope)}</Meta>
      </Flex>

      {scope === "all" && (
        <>
          <AllModelsSettings drafts={allDrafts} />
          <AllModelsSaveBar drafts={allDrafts} />
        </>
      )}

      {scope === "dispatch" && (
        <>
          <DispatchSettings drafts={dispatchDrafts} />
          <DispatchSaveBar drafts={dispatchDrafts} />
        </>
      )}

      {scope === "perModel" &&
        (displayModel && settingsKey ? (
          <>
            <PerModelSettings
              modelNames={downloadedModels.map((m) => m.name)}
              modelName={displayModel}
              settingsKey={settingsKey}
              engine={engineOf(model)}
              compute={compute}
              onSelectModel={selectModel}
              form={form}
              scan={scan}
              capabilities={capabilities}
              capabilitiesError={capabilitiesError}
              scanButtons={scanButtons}
              actions={actions}
            />
            <PerModelSaveBar
              modelName={displayModel}
              dirty={form.dirty}
              saveButtons={saveButtons}
              actions={actions}
              onReset={() => void form.reset()}
            />
          </>
        ) : (
          <Body>Download a model to set its own settings.</Body>
        ))}
    </div>
  );
}
