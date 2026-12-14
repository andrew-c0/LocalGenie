import type { KeyboardEvent, ReactNode } from "react";
import { ADVANCED_SETTINGS_LABEL } from "../../../utils/playgroundText";
import "./ToolAdvancedPanel.css";

interface ToolAdvancedPanelProps {
  id: string;
  /** Closes the panel on Escape pressed inside it. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * The advanced settings, laid over the content area (the picture or the empty frame) and growing up from the header.
 * It is absolutely positioned, so it never moves the composer or the page. It keeps its height within the content area
 * and scrolls inside. Escape only counts when it is pressed inside the panel: a dropdown's popup is portalled out of it,
 * and its own Escape must close only the popup.
 */
export function ToolAdvancedPanel({ id, onClose, children }: ToolAdvancedPanelProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const pressedInside =
      event.target instanceof Node && event.currentTarget.contains(event.target);
    if (event.key === "Escape" && pressedInside) onClose();
  };

  return (
    <div className="tool-advanced-panel__layer">
      <section
        id={id}
        className="tool-advanced-panel"
        aria-label={ADVANCED_SETTINGS_LABEL}
        onKeyDown={onKeyDown}
      >
        {children}
      </section>
    </div>
  );
}
