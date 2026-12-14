import type { CapabilityEntry, ModelCapabilities } from "../../../types";
import { capabilityMap } from "../../../utils/capabilityStatus";
import { profileChips } from "../../../utils/modelProfile";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonBlock } from "../../ui/Skeletons/SkeletonBlock";
import { ProfileCapabilityChip } from "./ProfileCapabilityChip";

interface ProfileCapabilitiesProps {
  capabilities: ModelCapabilities | null;
  capabilitiesError: string | null;
  entries: CapabilityEntry[];
  onRetry: () => void;
}

/** The capability chips, or a skeleton while the model file is read, or a retry when it could not be. */
export function ProfileCapabilities({
  capabilities,
  capabilitiesError,
  entries,
  onRetry,
}: ProfileCapabilitiesProps) {
  if (capabilitiesError !== null) {
    return (
      <RetryBlock
        compact
        error={capabilitiesError}
        subject="the model file"
        lead="Could not read the model file."
        onRetry={onRetry}
      />
    );
  }
  if (!capabilities) return <SkeletonBlock height={28} />;

  const chips = profileChips(capabilities, capabilityMap(entries));
  return (
    <Flex align="center" gap="xs" wrap role="group" aria-label="Capabilities">
      {chips.map((chip) => (
        <ProfileCapabilityChip key={chip.id} chip={chip} />
      ))}
    </Flex>
  );
}
