import { Spinner } from "@fluentui/react-components";
import DispatchContextGroup from "../../settings/DispatchContextGroup/DispatchContextGroup";
import DispatchMemoryGroup from "../../settings/DispatchMemoryGroup/DispatchMemoryGroup";
import DispatchSamplingGroup from "../../settings/DispatchSamplingGroup/DispatchSamplingGroup";
import { useDispatchSamplingDraft } from "../../settings/DispatchSamplingGroup/useDispatchSamplingDraft";
import DispatchSkillsGroup from "../../settings/DispatchSkillsGroup/DispatchSkillsGroup";
import { Flex } from "../../ui/Flex/Flex";
import { SettingsReset } from "../../ui/SettingsReset/SettingsReset";

/**
 * The Settings page for Dispatch. The profile's sampling and context window save as each option changes, and the
 * skills and memory save as they change too. The reset in the More expander at the foot puts the sampling and the
 * context window back to their defaults, after a confirmation.
 */
export default function DispatchSettings() {
  const sampling = useDispatchSamplingDraft();
  const { profile, problems, setNumber } = sampling;

  return (
    <Flex direction="column" gap="xs">
      {profile === null ? (
        <Spinner size="tiny" label="Loading Dispatch settings…" />
      ) : (
        <>
          <DispatchSamplingGroup profile={profile} problems={problems} onNumber={setNumber} />
          <DispatchContextGroup profile={profile} problems={problems} onNumber={setNumber} />
        </>
      )}
      <DispatchSkillsGroup />
      <DispatchMemoryGroup />
      {profile !== null && (
        <SettingsReset
          description="Restores the sampling and context window defaults, and saves them."
          confirmTitle="Reset Dispatch settings"
          confirmMessage="Dispatch sampling and the Dispatch context window go back to their defaults and are saved. Dispatch skills and memory are not affected."
          onReset={() => sampling.resetToDefaults()}
        />
      )}
    </Flex>
  );
}
