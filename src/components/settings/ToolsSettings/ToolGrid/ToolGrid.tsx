import type { ReactNode } from "react";
import "./ToolGrid.css";

interface ToolGridProps {
  children: ReactNode;
  /** One card per row, full width: for a card that is tall or has many options. */
  singleColumn?: boolean;
}

/**
 * The grid of tool cards: as many columns as the width allows, and the cards stretch to fill each row so
 * the row lines up with the full-width panels beneath it. A single column stacks the cards at full width.
 */
export function ToolGrid({ children, singleColumn = false }: ToolGridProps) {
  const className = singleColumn ? "tool-grid tool-grid--single" : "tool-grid";
  return <div className={className}>{children}</div>;
}
