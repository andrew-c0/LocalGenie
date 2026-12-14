import { create } from "zustand";
import { loadShowReplyStats, saveShowReplyStats } from "../services/replyStats";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";

interface ReplyStatsState {
  /** Whether each reply shows its statistics (model speed and timings). On by default, in chats and Dispatch. */
  show: boolean;
  /** Reads the saved switch at startup. A missing or failed read keeps the default. */
  load: () => Promise<void>;
  /** Shows or hides the statistics at once and saves the choice. A failed save keeps the choice and says so. */
  setShow: (show: boolean) => void;
}

export const useReplyStatsStore = create<ReplyStatsState>((set) => ({
  show: true,
  load: async () => {
    try {
      const saved = await loadShowReplyStats();
      if (saved !== null) set({ show: saved });
    } catch (err) {
      console.warn("[reply-stats] Saved setting unavailable:", err);
    }
  },
  setShow: (show) => {
    set({ show });
    saveShowReplyStats(show).catch((err: unknown) => {
      toast.error("Could not save the reply statistics setting", errorMessage(err));
    });
  },
}));
