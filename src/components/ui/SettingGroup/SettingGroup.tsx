import { Card } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { InfoTooltip } from "../InfoTooltip/InfoTooltip";
import { CardTitle, Meta } from "../Typography/Typography";
import "./SettingGroup.css";

interface SettingGroupProps {
  title: string;
  /** One short line under the title. Anything longer goes in `help`. */
  description?: string;
  /** The longer explanation, shown from an info icon beside the title. */
  help?: string;
  /** The rows of the group: SettingRow, or a component that renders rows. */
  children: ReactNode;
  /** Actions for the bottom of the group, such as Save and Reset. They sit on the right. */
  footer?: ReactNode;
}

/** A card of related settings: a title, an optional line of description, the rows and a footer for actions. */
export function SettingGroup({ title, description, help, children, footer }: SettingGroupProps) {
  return (
    <Card size="small">
      <Flex direction="column" gap="s" className="setting-group">
        <Flex align="center" gap="xs">
          <CardTitle>{title}</CardTitle>
          {help && <InfoTooltip label={`About ${title}`} help={help} />}
        </Flex>
        {description && <Meta>{description}</Meta>}
        <Flex direction="column" gap="s">
          {children}
        </Flex>
        {footer && (
          <Flex justify="end" gap="s" wrap className="setting-group__footer">
            {footer}
          </Flex>
        )}
      </Flex>
    </Card>
  );
}
