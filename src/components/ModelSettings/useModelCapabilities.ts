import { useEffect, useState } from "react";
import { getModelCapabilities } from "../../services/models";
import type { ModelCapabilities } from "../../types";

export interface ModelCapabilitiesState {
  capabilities: ModelCapabilities | null;
  /** The read error, shown in place of the facts. */
  error: string | null;
}

/**
 * Reads the model file's capabilities for a settings key. Null while nothing is shown. A reply for a
 * key that is no longer shown is dropped.
 */
export function useModelCapabilities(settingsKey: string | null): ModelCapabilitiesState {
  const [capabilities, setCapabilities] = useState<ModelCapabilities | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!settingsKey) return;
    let current = true;
    setCapabilities(null);
    setError(null);
    getModelCapabilities(settingsKey)
      .then((caps) => {
        if (current) setCapabilities(caps);
      })
      .catch((err: unknown) => {
        if (current) setError(String(err));
      });
    return () => {
      current = false;
    };
  }, [settingsKey]);

  return { capabilities: settingsKey ? capabilities : null, error: settingsKey ? error : null };
}
