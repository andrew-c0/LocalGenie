import type { CapabilityBadge } from "../../utils/modelCapabilities";
import { capabilityMeaning } from "../../utils/modelSpecs";
import { ModelCapabilityIcons } from "../ui/ModelCapabilityIcons/ModelCapabilityIcons";
import { SettingsRowCard } from "../ui/SettingsRowCard/SettingsRowCard";

interface CapabilitiesSectionProps {
  badges: CapabilityBadge[];
  /** True when the badges are guesses from the Hub's metadata, so the line says so. */
  isInferred?: boolean;
}

/**
 * The capabilities of a model as one row: the icons on the right, and what they mean under the title. Shared by
 * the Hugging Face, AI Hub and installed model pages. Renders nothing when the model has no capability.
 */
export function CapabilitiesSection({ badges, isInferred = false }: CapabilitiesSectionProps) {
  if (badges.length === 0) return null;
  const meaning = capabilityMeaning(badges);
  return (
    <SettingsRowCard
      title="Capabilities"
      description={isInferred ? `${meaning} (inferred)` : meaning}
    >
      <ModelCapabilityIcons badges={badges} />
    </SettingsRowCard>
  );
}
