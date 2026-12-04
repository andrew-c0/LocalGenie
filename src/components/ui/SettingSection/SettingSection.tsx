import { AccordionHeader, AccordionItem, AccordionPanel } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { Flex } from "../Flex/Flex";
import { InfoTooltip } from "../InfoTooltip/InfoTooltip";
import { BodyStrong, Meta } from "../Typography/Typography";
import "./SettingSection.css";

interface SettingSectionProps {
  /** Unique within its Accordion. Names the item for the accordion's open-items state. */
  value: string;
  title: string;
  /** One short line under the title, in the header. */
  description?: string;
  /** The longer explanation, shown from an info icon at the top of the body. */
  help?: string;
  /** The rows of the section. */
  children: ReactNode;
}

/**
 * One collapsible section of settings, drawn as a card: the title and description are the header,
 * and the rows are the body. Renders an accordion item, so it sits inside an Accordion.
 */
export function SettingSection({ value, title, description, help, children }: SettingSectionProps) {
  return (
    <AccordionItem value={value} className="setting-section">
      <AccordionHeader>
        <Flex direction="column" gap="xxs">
          <BodyStrong>{title}</BodyStrong>
          {description && <Meta>{description}</Meta>}
        </Flex>
      </AccordionHeader>
      <AccordionPanel>
        <Flex direction="column" gap="s" className="setting-section__body">
          {help && (
            <Flex justify="end">
              <InfoTooltip label={`About ${title}`} help={help} />
            </Flex>
          )}
          {children}
        </Flex>
      </AccordionPanel>
    </AccordionItem>
  );
}
