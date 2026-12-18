import type { ChatToolCall, ToolApproval } from "../types";
import { errorMessage } from "../utils/errorMessage";
import { DEFAULT_RESULT_CHARS } from "../utils/resultBudget";
import { HISTORY_HIT_LIMIT, historyResultText, parseHistoryQuery } from "../utils/searchHistory";
import { failedCallOutcome, type ToolOutcome } from "../utils/toolLoop";
import { searchDispatchHistory } from "./dispatchHistory";

/** Who runs a `search_history` call: its conversation (left out of the search), the approval, and the result budget. */
interface HistorySearchRun {
  sessionId: string;
  approval: ToolApproval;
  /** The longest result text in characters. Undefined leaves the default. */
  resultMaxChars?: number;
}

/**
 * Runs one `search_history` call. Bad arguments are a failed result the model can read. A backend error is a failed
 * result too, so the turn goes on. The run never rejects.
 */
export async function runHistorySearch(
  call: ChatToolCall,
  run: HistorySearchRun,
): Promise<ToolOutcome> {
  const parsed = parseHistoryQuery(call.arguments);
  if (!parsed.ok) return failedCallOutcome(parsed.error, run.approval);
  try {
    const hits = await searchDispatchHistory({
      query: parsed.query,
      excludeSessionId: run.sessionId,
      limit: HISTORY_HIT_LIMIT,
    });
    const text = historyResultText(hits, run.sessionId, run.resultMaxChars ?? DEFAULT_RESULT_CHARS);
    const outcome: ToolOutcome = { status: "ok", content: text.content, approval: run.approval };
    if (text.truncated) outcome.truncated = true;
    return outcome;
  } catch (err) {
    return failedCallOutcome(errorMessage(err), run.approval);
  }
}
