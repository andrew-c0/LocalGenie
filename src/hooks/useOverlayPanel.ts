import { type RefObject, useId, useRef, useState } from "react";

/** The open state of an overlay panel and the bar that opens it. */
export interface OverlayPanelState {
  /** The panel is open now: it was asked to open, and nothing disables it. */
  open: boolean;
  toggle: () => void;
  /** Closes the panel and returns focus to the bar, so the keyboard user stays where they were. */
  close: () => void;
  /** The bar's button, which takes focus back on close. */
  headerRef: RefObject<HTMLButtonElement | null>;
  /** The id the bar's aria-controls and the panel share. */
  panelId: string;
}

/**
 * The open state of an overlay panel. A disabled panel (a job runs) closes for good: it does not reopen by itself
 * when the job ends.
 */
export function useOverlayPanel(disabled: boolean): OverlayPanelState {
  const [requested, setRequested] = useState(false);
  const headerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  if (disabled && requested) setRequested(false);

  return {
    open: requested && !disabled,
    toggle: () => setRequested((open) => !open),
    close: () => {
      setRequested(false);
      headerRef.current?.focus();
    },
    headerRef,
    panelId,
  };
}
