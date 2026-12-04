import { Accordion } from "@fluentui/react-components";
import type { ModelCapabilities } from "../../../types";
import { capabilityMap } from "../../../utils/capabilityStatus";
import { settingWarnings } from "../../../utils/modelCapabilities";
import {
  draftModelDisabledReason,
  loadSettingDisabledReason,
  type ModelEngine,
} from "../../../utils/modelSettings";
import type { SettingsButton } from "../../../utils/settingsButtons";
import { Flex } from "../../ui/Flex/Flex";
import type { CapabilityScanState } from "../useCapabilityScan";
import type { ModelSettingsForm } from "../useModelSettingsForm";
import GenerationSection from "./GenerationSection";
import LoadSection from "./LoadSection";
import ModelPickerRow from "./ModelPickerRow";
import ModelSummary from "./ModelSummary";
import SamplerSection from "./SamplerSection";
import ScanSection from "./ScanSection";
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
  /** The compute target chosen in the header. */
  compute: string | undefined;
  onSelectModel: (name: string) => void;
  form: ModelSettingsForm;
  scan: CapabilityScanState;
  capabilities: ModelCapabilities | null;
  capabilitiesError: string | null;
  /** The scan buttons for this model: Scan capabilities or Reload & Scan, or Cancel scan while scanning. */
  scanButtons: SettingsButton[];
  actions: ActionState;
}

/**
 * The Per model view: the picker, the model's facts and scan status as a plain block, then one card
 * per section of the model's settings.
 */
export default function PerModelSettings({
  modelNames,
  modelName,
  settingsKey,
  engine,
  compute,
  onSelectModel,
  form,
  scan,
  capabilities,
  capabilitiesError,
  scanButtons,
  actions,
}: Props) {
  const { settings } = form;
  const warnings = settingWarnings(engine, settings);
  const reasons: SettingReasons = {
    nctx: loadSettingDisabledReason("nctx", engine, compute),
    ngl: loadSettingDisabledReason("ngl", engine, compute),
    spec: loadSettingDisabledReason("spec", engine, compute),
    draftModel: draftModelDisabledReason(engine, settings.specType),
  };
  const caps = capabilityMap(scan.entries);

  return (
    <>
      <Flex direction="column" gap="s">
        {/* Cancel stays enabled during a scan; every other action waits for the one in progress. */}
        <ModelPickerRow
          modelNames={modelNames}
          displayModel={modelName}
          onSelectModel={onSelectModel}
          scanButtons={scanButtons}
          actions={actions}
        />
        <ModelSummary
          capabilities={capabilities}
          capabilitiesError={capabilitiesError}
          caps={caps}
          entries={scan.entries}
        />
        <ScanSection scan={scan} />
      </Flex>

      <Accordion multiple collapsible defaultOpenItems={["load"]}>
        <LoadSection
          form={form}
          modelName={modelName}
          settingsKey={settingsKey}
          reasons={reasons}
          warnings={warnings}
        />
        <SamplerSection form={form} caps={caps} />
        <GenerationSection form={form} caps={caps} capabilities={capabilities} />
        <SystemPromptSection form={form} />
      </Accordion>
    </>
  );
}
