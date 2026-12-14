import type { ReactNode } from "react";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { Body } from "../../ui/Typography/Typography";

/**
 * The model card as the one accordion that starts open. Without content it says there is none.
 */
export function ModelCardPanel({ children }: { children?: ReactNode }) {
  return (
    <SettingsExpander title="Model card" defaultOpen>
      {children ?? <Body>No model card available for this model.</Body>}
    </SettingsExpander>
  );
}
