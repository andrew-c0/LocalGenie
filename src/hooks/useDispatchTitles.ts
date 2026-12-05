import { useShallow } from "zustand/react/shallow";
import { useChatStore } from "../stores/chatStore";
import { type DispatchTitles, dispatchTitlesOf } from "../utils/dispatchTask";

/**
 * The title of every Dispatch conversation, by session id. Shallow-compared, so a component re-renders only when a
 * title changes, not on every streamed token.
 */
export function useDispatchTitles(): DispatchTitles {
  return useChatStore(useShallow((s) => dispatchTitlesOf(s.sessions)));
}
