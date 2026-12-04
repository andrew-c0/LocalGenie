import { Dropdown, Field, Option } from "@fluentui/react-components";
import type { SettingsButton } from "../../../utils/settingsButtons";
import { Flex } from "../../ui/Flex/Flex";
import { InfoTooltip } from "../../ui/InfoTooltip/InfoTooltip";
import SettingsActionButton from "../SettingsActionButton";
import type { ActionState } from "./types";

/** Explains what a scan does. Shown from the info icon beside the scan buttons. */
const SCAN_HELP =
  "A scan tests each setting with a few short requests, using a fixed test setup rather than your saved settings. Scan capabilities runs against the loaded model. Reload & Scan unloads every model, then loads this one with that setup.";

interface Props {
  /** The downloaded models the dropdown lists. */
  modelNames: string[];
  /** The model shown and edited. */
  displayModel: string;
  onSelectModel: (name: string) => void;
  /** The scan buttons for this model: Scan capabilities or Reload & Scan, or Cancel scan while scanning. */
  scanButtons: SettingsButton[];
  actions: ActionState;
}

/** The model picker, with the scan buttons beside it on wide screens and under it on narrow ones. */
export default function ModelPickerRow({
  modelNames,
  displayModel,
  onSelectModel,
  scanButtons,
  actions,
}: Props) {
  return (
    <Flex align="end" gap="m" wrap>
      <div className="flex-grow">
        <Field label="Model">
          <Dropdown
            className="model-settings__full-width"
            value={displayModel}
            selectedOptions={[displayModel]}
            onOptionSelect={(_, data) => {
              if (data.optionValue) onSelectModel(data.optionValue);
            }}
          >
            {modelNames.map((name) => (
              <Option key={name} value={name}>
                {name}
              </Option>
            ))}
          </Dropdown>
        </Field>
      </div>
      <Flex align="center" gap="xs" wrap>
        {scanButtons.map((button) => (
          <SettingsActionButton key={button.action} button={button} actions={actions} />
        ))}
        <InfoTooltip label="About scanning" help={SCAN_HELP} />
      </Flex>
    </Flex>
  );
}
