import type { ReactNode } from "react";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import "./SettingsSaveBar.css";

interface SettingsSaveBarProps {
  /** The save state on the left: what is saved, or what is not. */
  status: string;
  /** The actions on the right: Reset, Save and the rest. */
  children: ReactNode;
}

/** The save bar of one view. It sticks to the bottom of the Settings page, so Save stays in reach while scrolling. */
export function SettingsSaveBar({ status, children }: SettingsSaveBarProps) {
  return (
    <Flex align="center" justify="between" gap="m" wrap className="settings-save-bar">
      <Meta>{status}</Meta>
      <Flex align="center" justify="end" gap="s" wrap>
        {children}
      </Flex>
    </Flex>
  );
}
