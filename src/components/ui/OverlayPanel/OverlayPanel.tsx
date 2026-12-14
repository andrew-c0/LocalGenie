import type { KeyboardEvent, ReactNode } from "react";
import "./OverlayPanel.css";

interface OverlayPanelProps {
  id: string;
  /** The panel's accessible name. */
  label: string;
  /** Closes the panel on Escape pressed inside it. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * Content laid over its positioned parent, growing up from the bottom edge: the advanced settings over a picture, or
 * the plan and tool calls over a transcript. It is absolutely positioned inside a relative parent, so it never moves
 * what is below it. It keeps its height within the parent and scrolls inside. Escape only counts when it is pressed
 * inside the panel: a dropdown's popup is portalled out of it, and its own Escape must close only the popup.
 */
export function OverlayPanel({ id, label, onClose, children }: OverlayPanelProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const pressedInside =
      event.target instanceof Node && event.currentTarget.contains(event.target);
    if (event.key === "Escape" && pressedInside) onClose();
  };

  return (
    <div className="overlay-panel__layer">
      <section id={id} className="overlay-panel" aria-label={label} onKeyDown={onKeyDown}>
        {children}
      </section>
    </div>
  );
}
