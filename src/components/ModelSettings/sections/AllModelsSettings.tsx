import { Accordion } from "@fluentui/react-components";
import CompactionGroup from "../../settings/CompactionGroup/CompactionGroup";
import DispatchSamplingGroup from "../../settings/DispatchSamplingGroup/DispatchSamplingGroup";
import RamHeadroomGroup from "../../settings/RamHeadroomGroup/RamHeadroomGroup";
import type { AllModelsDrafts } from "./useAllModelsDrafts";

interface Props {
  drafts: AllModelsDrafts;
}

/** The settings that apply whatever model is loaded: one card per section. The save bar is below the page. */
export default function AllModelsSettings({ drafts }: Props) {
  return (
    <Accordion multiple collapsible defaultOpenItems={["memory"]}>
      <RamHeadroomGroup draft={drafts.memory} />
      <CompactionGroup draft={drafts.compaction} />
      <DispatchSamplingGroup draft={drafts.dispatch} />
    </Accordion>
  );
}
