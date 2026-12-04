import { RAM_HEADROOM_DEFAULT, RAM_HEADROOM_RANGE } from "../../../utils/ramHeadroom";
import { memoryBarView } from "../../../utils/ramMemoryBar";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import { Meta } from "../../ui/Typography/Typography";
import RamMemoryBar from "./RamMemoryBar/RamMemoryBar";
import { useLiveSystemMemory } from "./useLiveSystemMemory";
import type { RamHeadroomDraft } from "./useRamHeadroomDraft";

interface Props {
  draft: RamHeadroomDraft;
}

/** The RAM headroom section: the live memory bar and the kept-free slider, which edits the draft. Saved by the card's footer. */
export default function RamHeadroomGroup({ draft }: Props) {
  const memory = useLiveSystemMemory();
  // The bar follows the draft, so it moves with the slider before Save.
  const bar = memory && draft.percent !== null ? memoryBarView(memory, draft.percent) : null;

  return (
    <SettingSection
      value="memory"
      title="Memory"
      description="Share of total RAM kept free when a model loads."
      help="The model selector flags a model that would leave less free RAM than this. Loading is not blocked. Estimates are rough; treat a warning as a reason to check, not a verdict."
    >
      {bar ? <RamMemoryBar view={bar} /> : <Meta>Reading memory…</Meta>}
      <SettingRow
        label="Keep free"
        caption={draft.problem ?? undefined}
        warning={draft.problem !== null}
      >
        <CompactSlider
          label="Keep free (% of total RAM)"
          min={RAM_HEADROOM_RANGE.min}
          max={RAM_HEADROOM_RANGE.max}
          step={1}
          value={draft.percent ?? RAM_HEADROOM_DEFAULT}
          format={(value) => `${value} %`}
          disabled={draft.percent === null}
          onChange={draft.updatePercent}
        />
      </SettingRow>
    </SettingSection>
  );
}
