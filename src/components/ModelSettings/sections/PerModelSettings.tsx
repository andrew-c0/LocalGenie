import { MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import type { ModelCapabilities } from "../../../types";
import { capabilityMap } from "../../../utils/capabilityStatus";
import { settingWarnings } from "../../../utils/modelCapabilities";
import {
  draftModelDisabledReason,
  loadSettingDisabledReason,
  loadTimeLocks,
  type ModelEngine,
} from "../../../utils/modelSettings";
import type { SettingsButton } from "../../../utils/settingsButtons";
import { Flex } from "../../ui/Flex/Flex";
import { ModelProfileCard } from "../ModelProfileCard/ModelProfileCard";
import type { CapabilityScanState } from "../useCapabilityScan";
import { useModelSettingsForm } from "../useModelSettingsForm";
import AdvancedSection from "./AdvancedSection";
import GenerationSection from "./GenerationSection";
import LoadSection from "./LoadSection";
import ModelPickerDropdown from "./ModelPickerDropdown";
import ModelSettingsReset from "./ModelSettingsReset";
import SamplerSection from "./SamplerSection";
import SystemPromptSection from "./SystemPromptSection";
import type { ActionState, SettingReasons } from "./types";

interface Props {
  /** The downloaded models the picker lists. */
  modelNames: string[];
  /** The model shown and edited, with its `:precision` when it has one. */
  modelName: string;
  /** The model's settings key, under which its settings and scan results are kept. */
  settingsKey: string;
  /** The model's engine, which decides which load settings apply. */
  engine: ModelEngine;
  /** The size of the model's files on disk, or null when it is not known. */
  sizeOnDisk: string | null;
  /** The compute target chosen in the header. */
  compute: string | undefined;
  /** True when this model is the one loaded: its load-time settings are then locked. */
  isModelLoaded: boolean;
  onSelectModel: (name: string) => void;
  scan: CapabilityScanState;
  capabilities: ModelCapabilities | null;
  capabilitiesError: string | null;
  onRetryCapabilities: () => void;
  /** The scan buttons for this model: Scan capabilities or Reload & Scan, or Cancel scan while scanning. */
  scanButtons: SettingsButton[];
  actions: ActionState;
}

/**
 * The Per model view for one model. Each setting saves as it changes, so the form is keyed by the model in the
 * page: a switch to another model unmounts this one, which first writes any change still waiting.
 */
export default function PerModelSettings({
  modelNames,
  modelName,
  settingsKey,
  engine,
  sizeOnDisk,
  compute,
  isModelLoaded,
  onSelectModel,
  scan,
  capabilities,
  capabilitiesError,
  onRetryCapabilities,
  scanButtons,
  actions,
}: Props) {
  const form = useModelSettingsForm(settingsKey);
  const { settings } = form;
  const warnings = settingWarnings(engine, settings);
  const reasons: SettingReasons = {
    nctx: loadSettingDisabledReason("nctx", engine, compute),
    ngl: loadSettingDisabledReason("ngl", engine, compute),
    spec: loadSettingDisabledReason("spec", engine, compute),
    draftModel: draftModelDisabledReason(engine, settings.specType),
  };
  const locks = loadTimeLocks(isModelLoaded);
  const caps = capabilityMap(scan.entries);

  return (
    <Flex direction="column" gap="m">
      <ModelPickerDropdown
        modelNames={modelNames}
        displayModel={modelName}
        onSelectModel={onSelectModel}
      />
      {/* Cancel stays enabled during a scan; every other action waits for the one in progress. */}
      <ModelProfileCard
        modelName={modelName}
        settingsKey={settingsKey}
        engine={engine}
        compute={compute}
        sizeOnDisk={sizeOnDisk}
        settings={form.isReady ? settings : null}
        nativeContext={form.nativeContext}
        scan={scan}
        capabilities={capabilities}
        capabilitiesError={capabilitiesError}
        onRetryCapabilities={onRetryCapabilities}
        scanButtons={scanButtons}
        actions={actions}
      />

      {form.loadError !== null && (
        <MessageBar intent="error">
          <MessageBarBody>
            The settings for {modelName} could not be read. {form.loadError}
          </MessageBarBody>
        </MessageBar>
      )}
      {!form.isReady && form.loadError === null && (
        <Spinner size="tiny" label="Loading settings…" />
      )}

      {form.isReady && (
        <Flex direction="column" gap="xs">
          <LoadSection
            form={form}
            modelName={modelName}
            settingsKey={settingsKey}
            reasons={reasons}
            locks={locks}
            warnings={warnings}
          />
          <AdvancedSection form={form} reasons={reasons} locks={locks} warnings={warnings} />
          <SamplerSection form={form} caps={caps} />
          <GenerationSection form={form} caps={caps} capabilities={capabilities} />
          <SystemPromptSection form={form} />
          <ModelSettingsReset
            modelName={modelName}
            isModelLoaded={isModelLoaded}
            onReset={() => form.resetToDefaults(isModelLoaded)}
          />
        </Flex>
      )}
    </Flex>
  );
}
