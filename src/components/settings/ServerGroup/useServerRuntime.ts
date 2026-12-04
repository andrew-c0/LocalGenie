import { useEffect, useState } from "react";
import * as db from "../../../services/database";
import type { ServerSettings } from "../../../types";
import { DEFAULT_SERVER_SETTINGS } from "../../../utils/modelSettings";

/** The field errors of the runtime settings, set by a failed save and cleared on edit. */
export interface ServerRuntimeErrors {
  origins: string | null;
  keepalive: string | null;
}

const NO_ERRORS: ServerRuntimeErrors = { origins: null, keepalive: null };

/** The allowed origins and keepalive timeout, as a draft over the saved values. */
export function useServerRuntime() {
  const [saved, setSaved] = useState<ServerSettings>(DEFAULT_SERVER_SETTINGS);
  const [draft, setDraft] = useState<ServerSettings>(DEFAULT_SERVER_SETTINGS);
  const [errors, setErrors] = useState<ServerRuntimeErrors>(NO_ERRORS);

  useEffect(() => {
    db.getServerSettings()
      .then((settings) => {
        setSaved(settings);
        setDraft(settings);
      })
      .catch((err: unknown) => console.error("Failed to load server settings:", err));
  }, []);

  const dirty = draft.origins !== saved.origins || draft.keepalive !== saved.keepalive;

  const updateDraft = (patch: Partial<ServerSettings>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors(NO_ERRORS);
  };

  /** Records what was written as the saved values. */
  const markSaved = (next: ServerSettings) => {
    setSaved(next);
    setDraft(next);
  };

  return { draft, dirty, errors, setErrors, updateDraft, markSaved };
}
