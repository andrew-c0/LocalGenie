import { create } from "zustand";
import { markSetupCompleted, readFirstRunFacts } from "../services/setup";
import { errorMessage } from "../utils/errorMessage";
import { firstRunAction } from "../utils/setupFirstRun";
import { toast } from "../utils/toast";

/**
 * `pending` until the startup check has read the saved state; `show` opens the guide; `done` leaves the app
 * to the main shell.
 */
type SetupStatus = "pending" | "show" | "done";

interface SetupState {
  status: SetupStatus;
  /**
   * The startup check: reads the saved state and decides whether the guide opens. Throws when the read fails,
   * so the step can be run again.
   */
  decide: () => Promise<void>;
  /** Ends the guide (Finish or Skip): the app opens normally and the setup is recorded as done. */
  complete: () => Promise<void>;
}

/**
 * The first-run setup state. The main shell waits for `decide` (`SetupGuard`), so the overview never shows
 * before the guide. A failed read keeps the shell waiting with the error shown and a Try again (`StartupStatus`).
 */
export const useSetupStore = create<SetupState>((set, get) => ({
  status: "pending",

  decide: async () => {
    if (get().status !== "pending") return;
    // A failed read throws and leaves the status pending: the startup status shows the error and runs this again.
    const action = firstRunAction(await readFirstRunFacts());
    if (action === "markDone") {
      // An existing install: recorded quietly, the guide never opens for it.
      await markSetupCompleted().catch((err: unknown) =>
        console.warn("[setup] Could not record the setup as done:", err),
      );
    }
    set({ status: action === "show" ? "show" : "done" });
  },

  complete: async () => {
    set({ status: "done" });
    try {
      await markSetupCompleted();
    } catch (err) {
      toast.error("Setup could not be saved", errorMessage(err));
    }
  },
}));
