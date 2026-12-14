import type { ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { BodyStrong } from "../Typography/Typography";
import "./SettingsSection.css";

interface SettingsSectionProps {
  /** The subtitle: a small bold heading above the rows. Leave out when the page title already names the section. */
  title?: string;
  /** The row cards and expanders of the section. */
  children: ReactNode;
}

/**
 * A Settings section: an optional bold subtitle over a stack of separate row cards. The cards sit a small gap apart; the
 * page stacks sections with a larger gap of its own.
 */
export function SettingsSection({ title, children }: SettingsSectionProps) {
  return (
    <Flex as="section" direction="column" gap="s" className="settings-section">
      {title && (
        <BodyStrong as="h2" className="settings-section__title">
          {title}
        </BodyStrong>
      )}
      <Flex direction="column" gap="xs">
        {children}
      </Flex>
    </Flex>
  );
}
