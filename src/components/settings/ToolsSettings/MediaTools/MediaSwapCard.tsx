import { useSavedPreference } from "../../../../hooks/useSavedPreference";
import {
  loadToolSwapPolicy,
  saveToolSwapPolicy,
} from "../../../../services/playgroundToolSettings";
import {
  SWAP_POLICY_DEFAULT,
  SWAP_POLICY_LABEL,
  type SwapPolicy,
} from "../../../../utils/toolModelSwap";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../../../ui/SegmentedControl/SegmentedControl";
import { SettingRow } from "../../../ui/SettingRow/SettingRow";
import { SurfaceCard } from "../../../ui/SurfaceCard/SurfaceCard";

const LABEL = "Unload the chat model while a tool runs";
const CAPTION =
  "The chat model is reloaded after the job. Unloading frees memory but costs a reload and the server's prompt cache.";

const POLICY_OPTIONS: SegmentedOption<SwapPolicy>[] = [
  { value: "whenShort", label: SWAP_POLICY_LABEL.whenShort },
  { value: "always", label: SWAP_POLICY_LABEL.always },
];

/**
 * The setting for the whole Media group: whether a media tool frees the chat model before its job. It is one choice
 * for the group, so it sits under the Media cards rather than in one of them.
 */
export function MediaSwapCard() {
  const [savedPolicy, savePolicy] = useSavedPreference(
    loadToolSwapPolicy,
    saveToolSwapPolicy,
    "the chat model setting",
  );

  return (
    <SurfaceCard title="Media tools">
      <SettingRow label={LABEL} caption={CAPTION}>
        <SegmentedControl
          aria-label={LABEL}
          options={POLICY_OPTIONS}
          value={savedPolicy ?? SWAP_POLICY_DEFAULT}
          onChange={savePolicy}
        />
      </SettingRow>
    </SurfaceCard>
  );
}
