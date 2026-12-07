import { Accordion } from "@fluentui/react-components";
import DispatchContextGroup from "../../settings/DispatchContextGroup/DispatchContextGroup";
import DispatchMemoryGroup from "../../settings/DispatchMemoryGroup/DispatchMemoryGroup";
import DispatchSamplingGroup from "../../settings/DispatchSamplingGroup/DispatchSamplingGroup";
import DispatchSkillsGroup from "../../settings/DispatchSkillsGroup/DispatchSkillsGroup";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import type { DispatchDrafts } from "./useDispatchDrafts";

interface Props {
  drafts: DispatchDrafts;
}

/**
 * The Dispatch tab: the profile's sampling and context window (one draft, one Save below the page), and the
 * skills and memory, which save as they change. Every card is open to start with.
 */
export default function DispatchSettings({ drafts }: Props) {
  const { profile } = drafts;

  return (
    <Flex direction="column" gap="s">
      {profile.problem && <Meta>{profile.problem}</Meta>}
      <Accordion
        multiple
        collapsible
        defaultOpenItems={["dispatch", "dispatch-context", "dispatch-skills", "dispatch-memory"]}
      >
        <DispatchSamplingGroup draft={profile} />
        <DispatchContextGroup draft={profile} />
        <DispatchSkillsGroup />
        <DispatchMemoryGroup />
      </Accordion>
    </Flex>
  );
}
