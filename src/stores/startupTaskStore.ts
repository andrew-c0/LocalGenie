import { create } from "zustand";
import { getStartupTaskState, setStartupTask } from "../services/background";
import { errorMessage } from "../utils/errorMessage";
import { parseStartupTaskStatus, type StartupTaskStatus } from "../utils/startupTask";
import { toast } from "../utils/toast";

interface StartupTaskState {
  /** The Windows startup entry as Windows reports it. Null until the first read. */
  status: StartupTaskStatus | null;
  /** Reads the entry. A failed read reads as "unavailable", so the row is hidden. */
  load: () => Promise<void>;
  /** Turns the entry on or off. Shows what Windows reports afterwards; a failure keeps the real state and says so. */
  setEnabled: (enabled: boolean) => Promise<void>;
}

/**
 * The Store build's "Start with Windows" entry. Only the Store commands are called here: the direct build's
 * startup switch (background_start_with_windows_set) is refused on the Store and never reached from this store.
 */
export const useStartupTaskStore = create<StartupTaskState>((set) => ({
  status: null,

  load: async () => {
    try {
      set({ status: parseStartupTaskStatus(await getStartupTaskState()) });
    } catch (err) {
      console.warn("[startup-task] Startup entry unavailable:", err);
      set({ status: "unavailable" });
    }
  },

  setEnabled: async (enabled) => {
    try {
      set({ status: parseStartupTaskStatus(await setStartupTask(enabled)) });
    } catch (err) {
      console.warn("[startup-task] Could not change the startup entry:", err);
      toast.error("Could not change starting with Windows", errorMessage(err));
    }
  },
}));
