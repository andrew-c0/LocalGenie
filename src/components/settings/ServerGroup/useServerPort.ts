import { useEffect, useState } from "react";
import * as geniex from "../../../services/geniex";
import { useModelStore } from "../../../stores/modelStore";
import { isValidPort } from "../../../utils/serverSettings";

/** How long the port text must stay still before the port is probed. */
const PORT_PROBE_DELAY_MS = 400;

/**
 * The GenieX port as an editable draft. It is probed, after a short pause, to see whether another process
 * already serves the port; a taken port blocks the save. `error` is set by a failed save and cleared on edit.
 */
export function useServerPort() {
  const serverPort = useModelStore((s) => s.serverPort);
  const [value, setValue] = useState(String(serverPort));
  const [error, setError] = useState<string | null>(null);
  const [inUse, setInUse] = useState(false);
  const [checking, setChecking] = useState(false);

  const parsed = Number(value);
  const changed = parsed !== serverPort;

  // Debounced probe: check if the new port is already occupied
  useEffect(() => {
    if (!isValidPort(parsed) || !changed) {
      setInUse(false);
      setChecking(false);
      return;
    }

    setChecking(true);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      geniex
        .isPortServing(parsed, controller.signal)
        .then(setInUse)
        .catch(() => setInUse(false))
        .finally(() => setChecking(false));
    }, PORT_PROBE_DELAY_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [parsed, changed]);

  const updateValue = (next: string) => {
    setValue(next);
    setError(null);
  };

  const inUseMessage =
    changed && inUse ? `Port ${value} is already in use by another process` : null;

  return {
    value,
    parsed,
    changed,
    checking,
    /** The port is taken, so it cannot be saved. */
    blocked: changed && inUse,
    /** The text to show under the port: a save error, else the taken-port warning. */
    message: error ?? inUseMessage,
    updateValue,
    setError,
  };
}
