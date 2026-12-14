import { create } from "zustand";
import * as db from "../services/database";
import * as geniex from "../services/geniex";
import type { ServerSettings } from "../types";
import { createSerialQueue } from "../utils/serialQueue";
import { serverSettingsChanged } from "../utils/serverSettings";
import { useModelStore } from "./modelStore";

interface ServerSettingsState {
  /** The saved allowed origins and keepalive timeout. Null until the first read succeeds. */
  runtime: ServerSettings | null;
  /** The raw error of a failed read, kept for the section. Null when the read worked or has not run. */
  loadError: unknown;
  /** Reads the saved settings. Does nothing once they are loaded. */
  load: () => Promise<void>;
  /**
   * Saves the given fields and keeps the others. Saves run one after another in call order, so the last
   * change wins, and a save that changes nothing writes nothing. Rejects on failure and keeps the saved value.
   */
  saveRuntime: (patch: Partial<ServerSettings>) => Promise<void>;
  /**
   * Saves the GenieX server port, points the model store at it and refreshes the server status. Runs in
   * the same order as the runtime saves. Rejects when the preference cannot be written.
   */
  savePort: (port: number) => Promise<void>;
}

/** One queue for every server save, so the writes reach the database in the order they were made. */
const enqueueSave = createSerialQueue();

/** Server settings: the origins and keepalive saved with the database, and the port saved with the model store. */
export const useServerSettingsStore = create<ServerSettingsState>((set, get) => ({
  runtime: null,
  loadError: null,

  load: async () => {
    if (get().runtime !== null) return;
    try {
      const runtime = await db.getServerSettings();
      set({ runtime, loadError: null });
    } catch (err) {
      console.warn("[server-settings] Server settings unavailable:", err);
      set({ loadError: err });
    }
  },

  saveRuntime: (patch) =>
    enqueueSave(async () => {
      const current = get().runtime;
      if (current === null) throw new Error("The server settings have not been read yet.");
      if (!serverSettingsChanged(current, patch)) return;
      const next: ServerSettings = { ...current, ...patch };
      await db.saveServerSettings(next);
      set({ runtime: next });
    }),

  savePort: (port) =>
    enqueueSave(async () => {
      const model = useModelStore.getState();
      if (model.serverPort === port) return;
      await db.setPreference("server_port", port, "number");
      model.setServerPort(port);
      try {
        model.setServerStatus(await geniex.getServerStatus(port));
      } catch {
        // The server may not be running on the new port yet; the status refreshes on the next load.
      }
    }),
}));
