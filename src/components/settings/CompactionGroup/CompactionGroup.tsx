import { Switch } from "@fluentui/react-components";
import { COMPACTION_DEFAULTS, COMPACTION_THRESHOLD_RANGE } from "../../../utils/compactionSettings";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import type { CompactionDraft } from "./useCompactionDraft";

interface Props {
  draft: CompactionDraft;
}

/**
 * The conversation compaction section. The switch sits on the header; the threshold is in the body and reads as the
 * share of the window. Each change is saved as it is made.
 */
export default function CompactionGroup({ draft }: Props) {
  const settings = draft.draft;
  const enabled = settings?.enabled ?? COMPACTION_DEFAULTS.enabled;

  return (
    <SettingsExpander
      title="Conversation compaction"
      description="Summarises long conversations when the context is nearly full."
      control={
        <Switch
          aria-label="Compact long conversations"
          checked={enabled}
          disabled={settings === null}
          onChange={(_, data) => draft.setEnabled(data.checked)}
        />
      }
    >
      <SettingsRowCard
        title="Compact when full"
        help="The share of the context window that must be in use before the conversation is summarised. Summarises the whole conversation with the loaded model. Off by default; a summary cannot be undone."
      >
        <CompactSlider
          label="Compact when full (% of the window)"
          min={COMPACTION_THRESHOLD_RANGE.min}
          max={COMPACTION_THRESHOLD_RANGE.max}
          step={1}
          value={settings?.thresholdPercent ?? COMPACTION_DEFAULTS.thresholdPercent}
          format={(value) => `${value} %`}
          disabled={!enabled}
          onChange={draft.setThresholdPercent}
        />
      </SettingsRowCard>
    </SettingsExpander>
  );
}
