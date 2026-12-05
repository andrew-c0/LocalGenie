import { TOOL_BUSY_TEXT, TOOL_BUSY_TITLE, ToolBusyError } from "./serverLease";
import { toast } from "./toast";

/**
 * Shows the "Model busy" toast when `err` is the refusal of a model call made while a tool swap uses the model memory.
 * Returns true when it did, so the caller stops there and shows its own error only for other failures.
 */
export function reportIfToolBusy(err: unknown): boolean {
  if (!(err instanceof ToolBusyError)) return false;
  toast.info(TOOL_BUSY_TITLE, TOOL_BUSY_TEXT);
  return true;
}
