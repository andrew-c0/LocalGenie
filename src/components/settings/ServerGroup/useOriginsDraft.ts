import { useState } from "react";
import { useServerSettingsStore } from "../../../stores/serverSettingsStore";
import { errorMessage } from "../../../utils/errorMessage";
import { DEFAULT_SERVER_SETTINGS } from "../../../utils/modelSettings";
import { originsProblem } from "../../../utils/serverSettings";
import { toast } from "../../../utils/toast";

/**
 * The allowed origins as a draft over the saved value. Blur or Enter commits it: blank origins show their message
 * and are not saved; a failed save toasts and keeps the typed text.
 */
export function useOriginsDraft() {
  const saved = useServerSettingsStore(
    (s) => s.runtime?.origins ?? DEFAULT_SERVER_SETTINGS.origins,
  );
  const saveRuntime = useServerSettingsStore((s) => s.saveRuntime);
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const value = draft ?? saved;

  const commit = async () => {
    const invalid = originsProblem(value);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    setProblem(null);
    try {
      await saveRuntime({ origins: value.trim() });
    } catch (err) {
      toast.error("Could not save the allowed origins", errorMessage(err));
    }
  };

  return {
    value,
    message: problem,
    updateValue: (next: string) => {
      setDraft(next);
      setProblem(null);
    },
    commit,
  };
}
