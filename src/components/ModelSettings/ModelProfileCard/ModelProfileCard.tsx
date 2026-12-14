import type { ModelCapabilities, StoredModelSettings } from "../../../types";
import { profileContextWindow, profileFactsLine } from "../../../utils/modelProfile";
import type { ModelEngine } from "../../../utils/modelSettings";
import type { SettingsButton } from "../../../utils/settingsButtons";
import { Flex } from "../../ui/Flex/Flex";
import ScanSection from "../sections/ScanSection";
import type { ActionState } from "../sections/types";
import type { CapabilityScanState } from "../useCapabilityScan";
import { ProfileBars } from "./ProfileBars";
import { ProfileCapabilities } from "./ProfileCapabilities";
import { ProfileHeader } from "./ProfileHeader";
import { ProfileStats } from "./ProfileStats";
import { useProfileFigures } from "./useProfileFigures";
import "./ModelProfileCard.css";

interface ModelProfileCardProps {
  /** The model shown, with its `:precision` when it has one. */
  modelName: string;
  /** The model's settings key, under which its settings and scan results are kept. */
  settingsKey: string;
  engine: ModelEngine;
  /** The compute target chosen in the header. */
  compute: string | undefined;
  /** The size of the downloaded files, or null when it is not known. */
  sizeOnDisk: string | null;
  /** The settings shown, or null until they are read. The bars wait for them. */
  settings: StoredModelSettings | null;
  nativeContext: number | null;
  scan: CapabilityScanState;
  capabilities: ModelCapabilities | null;
  capabilitiesError: string | null;
  onRetryCapabilities: () => void;
  scanButtons: SettingsButton[];
  actions: ActionState;
}

/**
 * The profile of the model shown on Per model: its name and scan, its capabilities, the speed and memory figures,
 * and the context and reply limits. Each part states its own loading and error, and the settings-driven bars update
 * as the settings change.
 */
export function ModelProfileCard({
  modelName,
  settingsKey,
  engine,
  compute,
  sizeOnDisk,
  settings,
  nativeContext,
  scan,
  capabilities,
  capabilitiesError,
  onRetryCapabilities,
  scanButtons,
  actions,
}: ModelProfileCardProps) {
  const windowTokens = settings ? profileContextWindow(engine, settings, nativeContext) : null;
  const figures = useProfileFigures(modelName, settingsKey, engine, compute, windowTokens);
  const facts = profileFactsLine({
    quantisation: capabilities?.quantisation ?? null,
    engine,
    sizeOnDisk,
    entries: scan.entries,
  });

  // The scan's own button and progress are kept with the card: Cancel stays enabled during a scan.
  return (
    <Flex direction="column" gap="m" className="model-profile-card">
      <ProfileHeader title={modelName} facts={facts} scanButtons={scanButtons} actions={actions} />
      <ScanSection scan={scan} />
      <ProfileCapabilities
        capabilities={capabilities}
        capabilitiesError={capabilitiesError}
        entries={scan.entries}
        onRetry={onRetryCapabilities}
      />
      <ProfileStats figures={figures} />
      {settings && (
        <ProfileBars settings={settings} engine={engine} nativeContext={nativeContext} />
      )}
    </Flex>
  );
}
