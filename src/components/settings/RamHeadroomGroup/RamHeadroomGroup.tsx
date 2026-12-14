import { useLiveSystemMemory } from "../../../hooks/useLiveSystemMemory";
import { RAM_HEADROOM_DEFAULT, RAM_HEADROOM_RANGE } from "../../../utils/ramHeadroom";
import { memoryBarView } from "../../../utils/ramMemoryBar";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { Meta } from "../../ui/Typography/Typography";
import RamMemoryBar from "./RamMemoryBar/RamMemoryBar";
import type { RamHeadroomDraft } from "./useRamHeadroomDraft";

interface Props {
  draft: RamHeadroomDraft;
}

/** The RAM headroom section: the live memory bar and the kept-free slider. Each move is saved after a short pause. */
export default function RamHeadroomGroup({ draft }: Props) {
  const memory = useLiveSystemMemory();
  // The bar follows the slider, so it moves with it before the value is saved.
  const bar = memory && draft.percent !== null ? memoryBarView(memory, draft.percent) : null;

  return (
    <SettingsExpander
      title="Memory"
      description="Share of total RAM kept free when a model loads."
      defaultOpen
    >
      {bar ? <RamMemoryBar view={bar} /> : <Meta>Reading memory…</Meta>}
      <SettingsRowCard
        title="Keep free"
        help="The model selector flags a model that would leave less free RAM than this. Loading is not blocked. Estimates are rough; treat a warning as a reason to check, not a verdict."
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
      </SettingsRowCard>
    </SettingsExpander>
  );
}
