import { create } from "zustand";
import { getNotificationsEnabled, saveNotificationsEnabled } from "../services/notifications";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";

interface NotificationSettingsState {
  /** The master switch for desktop notifications. Null until the saved value is read. */
  enabled: boolean | null;
  /** Reads the saved switch. The service reads it again for every notice, so this only drives the display. */
  load: () => Promise<void>;
  /** Turns desktop notifications on or off. Shows the change at once and rolls it back with a toast when the save fails. */
  setEnabled: (enabled: boolean) => Promise<void>;
}

/** The master desktop notification switch, shown in Settings > Application & Runtime. */
export const useNotificationSettingsStore = create<NotificationSettingsState>((set, get) => ({
  enabled: null,
  load: async () => {
    set({ enabled: await getNotificationsEnabled() });
  },
  setEnabled: async (enabled) => {
    const previous = get().enabled;
    set({ enabled });
    try {
      await saveNotificationsEnabled(enabled);
    } catch (err) {
      set({ enabled: previous });
      toast.error("Could not save the notification setting", errorMessage(err));
    }
  },
}));
