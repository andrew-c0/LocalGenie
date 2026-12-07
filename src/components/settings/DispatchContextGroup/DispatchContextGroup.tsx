import { SpinButton } from "@fluentui/react-components";
import { useDispatchToolDefinitions } from "../../../hooks/useDispatchToolDefinitions";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import {
  rulesTokens,
  settingsBudgetLine,
  toolsTokens,
} from "../../../utils/dispatchContextBreakdown";
import { activeMemoryOf, memoryTokens } from "../../../utils/dispatchMemory";
import { DISPATCH_CONTEXT_RANGE } from "../../../utils/dispatchSampling";
import { spinNumber } from "../../../utils/spinValue";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import { Meta } from "../../ui/Typography/Typography";
import type { DispatchSamplingDraft } from "../DispatchSamplingGroup/useDispatchSamplingDraft";

interface Props {
  draft: DispatchSamplingDraft;
}

/**
 * The Dispatch context card: the window a Dispatch conversation runs with. Empty keeps the model's window, but never
 * below the minimum. Under the field, the estimate of what the rules and the tools On for Dispatch take of the window
 * in the field. It edits the same draft as the sampling card; the tab's Save writes both.
 */
export default function DispatchContextGroup({ draft }: Props) {
  const { draft: profile, updateDraft } = draft;
  const memoryEnabled = useDispatchMemoryStore((s) => s.enabled);
  const entries = useDispatchMemoryStore((s) => s.memories);
  const toolDefinitions = useDispatchToolDefinitions([], memoryEnabled);
  const fixedTokens =
    rulesTokens() +
    toolsTokens(toolDefinitions) +
    memoryTokens(memoryEnabled ? activeMemoryOf(entries) : []);

  return (
    <SettingSection
      value="dispatch-context"
      title="Dispatch context"
      description="The context window Dispatch conversations run with."
    >
      <SettingRow
        label="Context window"
        help={`Context length in tokens a Dispatch conversation runs with. Dispatch needs at least ${DISPATCH_CONTEXT_RANGE.min / 1024}K: its rules, tools and skills take a large share of a small window. Empty uses the model's own window (Models settings), but never less than ${DISPATCH_CONTEXT_RANGE.min / 1024}K. A value above the model's native context runs at the native value. Larger windows use more memory, and switching between Chat and Dispatch reloads the model when the two windows differ.`}
      >
        <SpinButton
          value={profile.contextWindow ?? null}
          placeholder="Model's value"
          min={DISPATCH_CONTEXT_RANGE.min}
          max={DISPATCH_CONTEXT_RANGE.max}
          step={DISPATCH_CONTEXT_RANGE.step}
          onChange={(_, data) =>
            updateDraft({
              contextWindow:
                spinNumber(data, DISPATCH_CONTEXT_RANGE.min, DISPATCH_CONTEXT_RANGE.max) ??
                undefined,
            })
          }
        />
      </SettingRow>
      {profile.contextWindow !== undefined && <Meta>{settingsBudgetLine(fixedTokens)}</Meta>}
    </SettingSection>
  );
}
