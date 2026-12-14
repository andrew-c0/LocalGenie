import type { ReactNode } from "react";
import "./CardGrid.css";

/**
 * Cards in a grid of two columns, one column when the window is narrow. The conversation column is capped, so there is
 * never room for a third column.
 */
export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="card-grid">{children}</div>;
}
