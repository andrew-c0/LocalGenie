import { SpinButton } from "@fluentui/react-components";
import { useDispatchToolDefinitions } from "../../../hooks/useDispatchToolDefinitions";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import {
  rulesTokens,
  settingsBudgetLine,
  toolsTokens,
} from "../../../utils/dispatchContextBreakdown";
import { activeMemoryOf, memoryTokens } from "../../../utils/dispatchMemory";
import {
  DISPATCH_CONTEXT_RANGE,
  type DispatchSampling,
  type DispatchSamplingKey,
} from "../../../utils/dispatchSampling";
import { spinNumber } from "../../../utils/spinValue";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import type { DispatchProblems } from "../DispatchSamplingGroup/useDispatchSamplingDraft";

interface Props {
  profile: DispatchSampling;
  problems: DispatchProblems;
  /** Sets a number field; the page checks it and saves it. */
  onNumber: (key: DispatchSamplingKey, value: number | null) => void;
}

/**
 * The Dispatch context card: the window a Dispatch conversation runs with. Empty keeps the model's window, but never
 * below the minimum. Under the field, the estimate of what the rules and the tools On for Dispatch take of the window
 * in the field. Each change is saved as it is made.
 */
export default function DispatchContextGroup({ profile, problems, onNumber }: Props) {
  const memoryEnabled = useDispatchMemoryStore((s) => s.enabled);
  const entries = useDispatchMemoryStore((s) => s.memories);
  const toolDefinitions = useDispatchToolDefinitions([], memoryEnabled);
  const fixedTokens =
    rulesTokens() +
    toolsTokens(toolDefinitions) +
    memoryTokens(memoryEnabled ? activeMemoryOf(entries) : []);
  // Under the field, once a window is set: the estimate of what the fixed parts take of it.
  const budgetNote = profile.contextWindow !== undefined ? settingsBudgetLine(fixedTokens) : null;

  return (
    <SettingsExpander
      title="Dispatch context"
      description="The context window Dispatch conversations run with."
    >
      <SettingsRowCard
        title="Context window"
        help={`Context length in tokens a Dispatch conversation runs with. Dispatch needs at least ${DISPATCH_CONTEXT_RANGE.min / 1024}K: its rules, tools and skills take a large share of a small window. Empty uses the model's own window (Models settings), but never less than ${DISPATCH_CONTEXT_RANGE.min / 1024}K. A value above the model's native context runs at the native value. Larger windows use more memory, and switching between Chat and Dispatch reloads the model when the two windows differ.`}
        message={problems.contextWindow ?? budgetNote}
        messageTone={problems.contextWindow ? "error" : "neutral"}
      >
        <SpinButton
          aria-label="Context window"
          value={profile.contextWindow ?? null}
          placeholder="Model's value"
          min={DISPATCH_CONTEXT_RANGE.min}
          max={DISPATCH_CONTEXT_RANGE.max}
          step={DISPATCH_CONTEXT_RANGE.step}
          onChange={(_, data) => onNumber("contextWindow", spinNumber(data))}
        />
      </SettingsRowCard>
    </SettingsExpander>
  );
}
