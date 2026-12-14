import { useAsyncData } from "../../hooks/useAsyncData";
import { getModelCapabilities } from "../../services/models";
import type { ModelCapabilities } from "../../types";
import { errorMessage } from "../../utils/errorMessage";

export interface ModelCapabilitiesState {
  capabilities: ModelCapabilities | null;
  /** The read error text, shown in place of the capabilities. Null when the read did not fail. */
  error: string | null;
  /** Reads the model file again. */
  retry: () => void;
}

/**
 * Reads the model file's capabilities for a settings key. Null while nothing is shown. A reply for a
 * key that is no longer shown is dropped (see `useAsyncData`).
 */
export function useModelCapabilities(settingsKey: string | null): ModelCapabilitiesState {
  const { data, error, retry } = useAsyncData(settingsKey, getModelCapabilities);
  return {
    capabilities: data,
    error: error === null ? null : errorMessage(error, "The model file could not be read."),
    retry,
  };
}
