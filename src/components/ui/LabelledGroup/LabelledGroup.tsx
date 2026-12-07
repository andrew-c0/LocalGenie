import { Label } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { Meta } from "../Typography/Typography";
import "./LabelledGroup.css";

interface LabelledGroupProps {
  /** The visible label, which is also the group's name (its legend). */
  label: string;
  /** The helper text under the controls. */
  hint?: string;
  /** The problem to show under the controls, or null. */
  error?: string | null;
  /** Several controls that share one label: checkboxes, switches, or toggles. */
  children: ReactNode;
}

/**
 * A labelled group of controls. Use it instead of Fluent's `Field` when a label covers more than one control: a
 * `Field` gives every control inside it the same id, so each checkbox's label clicks the first one. A fieldset
 * names the group by its legend, so the controls keep their own labels; the hint and error sit under the controls.
 */
export function LabelledGroup({ label, hint, error, children }: LabelledGroupProps) {
  return (
    <fieldset className="labelled-group">
      <legend className="labelled-group__legend">
        <Label>{label}</Label>
      </legend>
      <Flex direction="column" gap="xs">
        {children}
        {hint && <Meta>{hint}</Meta>}
        {error && (
          <Meta role="alert" className="labelled-group__error">
            {error}
          </Meta>
        )}
      </Flex>
    </fieldset>
  );
}
