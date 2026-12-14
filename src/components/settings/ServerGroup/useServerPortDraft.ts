import { useState } from "react";
import * as geniex from "../../../services/geniex";
import { useModelStore } from "../../../stores/modelStore";
import { useServerSettingsStore } from "../../../stores/serverSettingsStore";
import { errorMessage } from "../../../utils/errorMessage";
import { portInUseMessage, portProblem } from "../../../utils/serverSettings";
import { toast } from "../../../utils/toast";

/** Whether another process already serves the port. A probe that fails counts as free, as before. */
async function isPortTaken(port: number): Promise<boolean> {
  return geniex.isPortServing(port).catch(() => false);
}

/**
 * The GenieX port as a draft over the saved port. Blur or Enter commits it: a value that is not a port, or a port
 * another process serves, shows its message and is not saved. A failed save toasts and keeps the typed text.
 */
export function useServerPortDraft() {
  const savedPort = useModelStore((s) => s.serverPort);
  const savePort = useServerSettingsStore((s) => s.savePort);
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const value = draft ?? String(savedPort);

  const commit = async () => {
    const invalid = portProblem(value);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    setProblem(null);
    const port = Number(value);
    // Only a new port is probed: the saved one is the port this server already serves.
    if (port !== savedPort && (await isPortTaken(port))) {
      setProblem(portInUseMessage(port));
      return;
    }
    try {
      await savePort(port);
    } catch (err) {
      toast.error("Could not save the server port", errorMessage(err));
    }
  };

  return {
    value,
    /** The message under the port: why it was not saved. Null while the value is fine. */
    message: problem,
    updateValue: (next: string) => {
      setDraft(next);
      setProblem(null);
    },
    commit,
  };
}
