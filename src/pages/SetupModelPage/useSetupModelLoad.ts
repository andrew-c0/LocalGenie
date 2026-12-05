import { useState } from "react";
import { activateModel } from "../../services/modelLoad";
import { errorMessage } from "../../utils/errorMessage";
import { shortModelKey } from "../../utils/modelKey";
import { toast } from "../../utils/toast";
import { reportIfToolBusy } from "../../utils/toolBusyToast";

/** A load that failed: the model it was for and the raw reason. */
interface LoadFailure {
  name: string;
  message: string;
}

export interface SetupModelLoad {
  /** The model being loaded now, or null. Only one load runs at a time. */
  loadingName: string | null;
  /** The last failed load, or null. A new load clears it. */
  failure: LoadFailure | null;
  /** Loads the model and makes it the active one, through the same path as the header's selector. */
  load: (name: string) => void;
}

/**
 * Loads an installed model from the setup's model step. The load itself is `activateModel`, which the header
 * uses: the card shows the loading state while it runs and the reason if it fails. The guide never waits on it,
 * so Finish stays enabled while a slow first load (warmup) runs.
 */
export function useSetupModelLoad(): SetupModelLoad {
  const [loadingName, setLoadingName] = useState<string | null>(null);
  const [failure, setFailure] = useState<LoadFailure | null>(null);

  const load = (name: string) => {
    if (loadingName !== null) return;
    setFailure(null);
    activateModel(name, () => setLoadingName(name))
      .then((activated) => {
        if (activated) toast.success("Model loaded", shortModelKey(name));
      })
      .catch((err: unknown) => {
        if (reportIfToolBusy(err)) return;
        const message = errorMessage(err);
        setFailure({ name, message });
        toast.error("Model failed to load", `${shortModelKey(name)}: ${message}`);
      })
      .finally(() => setLoadingName(null));
  };

  return { loadingName, failure, load };
}
