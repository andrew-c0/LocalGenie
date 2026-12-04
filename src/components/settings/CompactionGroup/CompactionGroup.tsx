import { Switch } from "@fluentui/react-components";
import { COMPACTION_DEFAULTS, COMPACTION_THRESHOLD_RANGE } from "../../../utils/compactionSettings";
import { CompactSlider } from "../../ui/CompactSlider/CompactSlider";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import type { CompactionDraft } from "./useCompactionDraft";

interface Props {
  draft: CompactionDraft;
}

/** The conversation compaction section: the switch, and the threshold while it is on. Edits the draft; the card's footer saves it. */
export default function CompactionGroup({ draft }: Props) {
  const settings = draft.draft;

  return (
    <SettingSection
      value="compaction"
      title="Conversation compaction"
      description="Summarises long conversations when the context is nearly full."
      help="Summarises the whole conversation with the loaded model. Off by default; a summary cannot be undone."
    >
      <SettingRow label="Compact long conversations">
        <Switch
          aria-label="Compact long conversations"
          checked={settings?.enabled ?? COMPACTION_DEFAULTS.enabled}
          disabled={settings === null}
          onChange={(_, data) => draft.updateDraft({ enabled: data.checked })}
        />
      </SettingRow>
      {settings?.enabled && (
        <SettingRow
          label="Compact when full"
          help="The share of the context window that must be in use before the conversation is summarised."
        >
          <CompactSlider
            label="Compact when full (% of the window)"
            min={COMPACTION_THRESHOLD_RANGE.min}
            max={COMPACTION_THRESHOLD_RANGE.max}
            step={1}
            value={settings.thresholdPercent}
            format={(value) => `${value} %`}
            onChange={(value) => draft.updateDraft({ thresholdPercent: value })}
          />
        </SettingRow>
      )}
    </SettingSection>
  );
}
