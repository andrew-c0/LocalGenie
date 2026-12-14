import { Button } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { useState } from "react";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { SettingsExpander } from "../SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../SettingsRowCard/SettingsRowCard";

interface SettingsResetProps {
  /** One short line under "Reset to defaults" in the row. */
  description: string;
  /** The title of the confirmation dialog. */
  confirmTitle: string;
  /** The text of the confirmation dialog, which says what the reset changes. */
  confirmMessage: ReactNode;
  /** Puts the settings back to the defaults. Called only after the user confirms. */
  onReset: () => void;
}

/**
 * The More expander at the foot of a Settings page: one row, Reset to defaults, which asks before it runs the reset.
 * Each page supplies its own description and confirmation text.
 */
export function SettingsReset({
  description,
  confirmTitle,
  confirmMessage,
  onReset,
}: SettingsResetProps) {
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <>
      <SettingsExpander title="More">
        <SettingsRowCard title="Reset to defaults" description={description}>
          <Button appearance="secondary" onClick={() => setIsConfirming(true)}>
            Reset
          </Button>
        </SettingsRowCard>
      </SettingsExpander>

      {isConfirming && (
        <ConfirmDialog
          title={confirmTitle}
          message={confirmMessage}
          confirmLabel="Reset"
          onConfirm={() => {
            setIsConfirming(false);
            onReset();
          }}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
