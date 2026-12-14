import type { SettingsButton } from "../../../utils/settingsButtons";
import { Flex } from "../../ui/Flex/Flex";
import { InfoTooltip } from "../../ui/InfoTooltip/InfoTooltip";
import { Secondary, SectionTitle } from "../../ui/Typography/Typography";
import SettingsActionButton from "../SettingsActionButton";
import type { ActionState } from "../sections/types";
import "./ProfileHeader.css";

/** Explains what a scan does. Shown from the info icon beside the scan buttons. */
const SCAN_HELP =
  "A scan tests each setting with a few short requests, using a fixed test setup rather than your saved settings. Scan capabilities runs against the loaded model. Reload & Scan unloads every model, then loads this one with that setup.";

interface ProfileHeaderProps {
  /** The model's name, as the picker shows it. */
  title: string;
  /** The secondary line under the name: quantisation, engine, size on disk and the scan date. */
  facts: string;
  /** The scan buttons for this model: Scan capabilities or Reload & Scan, or Cancel scan while scanning. */
  scanButtons: SettingsButton[];
  actions: ActionState;
}

/**
 * The card's top. The name and the scan buttons share one row, centred on each other, with the info icon just
 * before the buttons. The facts line sits under that row. The row wraps on a narrow card, the buttons first.
 */
export function ProfileHeader({ title, facts, scanButtons, actions }: ProfileHeaderProps) {
  return (
    <Flex direction="column" gap="xxs">
      <Flex justify="between" align="center" gap="m" wrap>
        <SectionTitle className="profile-header__title">{title}</SectionTitle>
        <Flex align="center" gap="xs" wrap>
          <InfoTooltip label="About scanning" help={SCAN_HELP} />
          {scanButtons.map((button) => (
            <SettingsActionButton key={button.action} button={button} actions={actions} />
          ))}
        </Flex>
      </Flex>
      <Secondary>{facts}</Secondary>
    </Flex>
  );
}
