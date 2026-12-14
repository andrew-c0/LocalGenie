import type { SpinButtonOnChangeData } from "@fluentui/react-components";
import { SpinButton } from "@fluentui/react-components";
import { TimerRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useServerSettingsStore } from "../../../stores/serverSettingsStore";
import { errorMessage } from "../../../utils/errorMessage";
import { DEFAULT_SERVER_SETTINGS } from "../../../utils/modelSettings";
import { spinNumber } from "../../../utils/spinValue";
import { toast } from "../../../utils/toast";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

const KEEPALIVE_MAX = 86400;

/**
 * The seconds the server runs without requests before it shuts down. A spin button saves on every change; the
 * store runs the saves in order, so the last value is the one kept.
 */
export default function KeepaliveRow() {
  const saved = useServerSettingsStore((s) => s.runtime?.keepalive ?? null);
  const saveRuntime = useServerSettingsStore((s) => s.saveRuntime);
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? saved ?? DEFAULT_SERVER_SETTINGS.keepalive;

  const handleChange = (data: SpinButtonOnChangeData) => {
    const keepalive = spinNumber(data, 0, KEEPALIVE_MAX);
    if (keepalive === null) return;
    setDraft(keepalive);
    saveRuntime({ keepalive }).catch((err: unknown) => {
      toast.error("Could not save the keepalive timeout", errorMessage(err));
    });
  };

  return (
    <SettingsRowCard
      title="Keepalive (seconds)"
      description="Seconds without requests before the server shuts down."
      help="0 disables the timeout, so the server keeps running until it is stopped."
      icon={<TimerRegular />}
    >
      <SpinButton
        aria-label="Keepalive (seconds)"
        value={value}
        min={0}
        max={KEEPALIVE_MAX}
        step={30}
        disabled={saved === null}
        onChange={(_, data) => handleChange(data)}
      />
    </SettingsRowCard>
  );
}
