import type { capabilityMap } from "../../../utils/capabilityStatus";
import type { SettingsAction } from "../../../utils/settingsButtons";

/** The scan results for one model, keyed by capability. */
export type CapabilityMap = ReturnType<typeof capabilityMap>;

/** Why a load or speculation setting is disabled for this model. Unset when it can be changed. */
export interface SettingReasons {
  nctx?: string;
  ngl?: string;
  spec?: string;
  draftModel?: string;
}

/** Shared state of the scan buttons. */
export interface ActionState {
  /** True while a scan runs: only Cancel stays enabled then. */
  blocked: boolean;
  runAction: Record<SettingsAction, () => void>;
}
