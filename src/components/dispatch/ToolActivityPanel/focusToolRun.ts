import { toolRunAnchor } from "../../../utils/toolRuns";

/** The class that highlights a tool run for a moment. Its animation is in `ToolRunBlock.css`. */
const FLASH_CLASS = "tool-run--flash";

/**
 * Scrolls the message list to a tool run block and highlights it. Returns false when no block with that key is on
 * the page (the run is not drawn), so the caller can say so instead of doing nothing.
 */
export function focusToolRun(runKey: string): boolean {
  const element = document.getElementById(toolRunAnchor(runKey));
  if (!element) return false;
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.classList.remove(FLASH_CLASS);
  // Reading the layout restarts the animation when the same run is opened again.
  element.getBoundingClientRect();
  element.classList.add(FLASH_CLASS);
  return true;
}
