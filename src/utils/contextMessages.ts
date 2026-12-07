import type { Message } from "../types";
import { isFreshRunLine } from "./systemEvents";

/** Position of the last fresh-run divider in `messages`, or -1 when there is none. */
export function lastFreshRunIndex(messages: Message[]): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isFreshRunLine(messages[i])) return i;
  }
  return -1;
}

/**
 * The messages the model works from: from the last fresh-run divider on, the divider included (it is a system line
 * and is never sent), or all of them when no run starts fresh. A request, its summary, the compaction, the context
 * meter and the continue rule all read this. The transcript, search and exports read every message.
 */
export function contextMessagesOf(messages: Message[]): Message[] {
  const start = lastFreshRunIndex(messages);
  return start < 0 ? messages : messages.slice(start);
}
