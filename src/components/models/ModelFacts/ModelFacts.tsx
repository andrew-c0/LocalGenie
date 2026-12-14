import type { ReactNode } from "react";
import { Body, Meta } from "../../ui/Typography/Typography";
import "./ModelFacts.css";

/** One fact of a model page: its label and its value. A value that is empty is left out. */
export interface ModelFact {
  label: string;
  value: ReactNode;
  /** Hover text for the value. */
  title?: string;
}

function isMissing(value: ReactNode): boolean {
  return value === null || value === undefined || value === false || value === "";
}

/**
 * The facts of a model as compact rows: a label and its value on each line, in one panel. A fact the model
 * does not have is left out, so no row reads N/A. Renders nothing when no fact has a value.
 */
export function ModelFacts({ facts }: { facts: ModelFact[] }) {
  const shown = facts.filter((fact) => !isMissing(fact.value));
  if (shown.length === 0) return null;
  return (
    <div className="model-facts">
      {shown.map(({ label, value, title }) => (
        <div key={label} className="model-facts__row">
          <Meta as="span" className="model-facts__label">
            {label}
          </Meta>
          <Body as="span" className="model-facts__value" title={title}>
            {value}
          </Body>
        </div>
      ))}
    </div>
  );
}
