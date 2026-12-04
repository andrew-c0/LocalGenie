import {
  Button,
  MessageBar,
  MessageBarBody,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import { WrenchRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { routeById } from "../../../../navigation/routeUtils";
import type { ToolEntry } from "../../../../utils/toolsChip";
import { checkedCount } from "../../../../utils/toolsChip";
import { Flex } from "../../../ui/Flex/Flex";
import { BodyStrong } from "../../../ui/Typography/Typography";
import { ToolsPopoverRows } from "../ToolsPopoverRows";
import "./ToolsChipPanel.css";

const TOOL_SETTINGS_PATH = routeById("settings-tools")?.path ?? "/settings/tools";

/**
 * The tools switched off for one conversation, and the way to switch one. A chat reads and writes its
 * session in the tool store; a Dispatch conversation (or its new-conversation draft) passes its own.
 */
export interface ToolSwitches {
  disabled: readonly string[];
  onToggle: (toolName: string, enabled: boolean) => void;
}

interface ToolsChipPanelProps {
  /** The rows of the popover, one switch each. */
  entries: ToolEntry[];
  /** The trigger's title and accessible name: the count of tools in use, in words. */
  label: string;
  /** The popover's heading. */
  heading: string;
  /** A warning shown above the rows, or null for none. */
  warning: string | null;
  /** The switch label of every row, naming where the tools are used. */
  switchLabel: string;
  onToggle: ToolSwitches["onToggle"];
}

/**
 * The composer's tools chip, shared by a chat and a Dispatch conversation: "Tools" with the count in use, and a
 * popover with one switch per tool and a link to the tool settings. The owner builds the entries and the text.
 */
export function ToolsChipPanel({
  entries,
  label,
  heading,
  warning,
  switchLabel,
  onToggle,
}: ToolsChipPanelProps) {
  const navigate = useNavigate();
  const active = checkedCount(entries);

  return (
    <Popover positioning="above-start">
      <PopoverTrigger disableButtonEnhancement>
        <Button
          type="button"
          size="small"
          appearance="secondary"
          icon={<WrenchRegular />}
          title={label}
          aria-label={label}
        >
          {`Tools ${active}`}
        </Button>
      </PopoverTrigger>
      <PopoverSurface className="tools-chip__surface">
        <Flex direction="column" gap="s">
          <BodyStrong>{heading}</BodyStrong>
          {warning !== null && (
            <MessageBar intent="warning">
              <MessageBarBody>{warning}</MessageBarBody>
            </MessageBar>
          )}
          <ToolsPopoverRows entries={entries} switchLabel={switchLabel} onToggle={onToggle} />
          <Button appearance="subtle" onClick={() => navigate(TOOL_SETTINGS_PATH)}>
            Tool settings
          </Button>
        </Flex>
      </PopoverSurface>
    </Popover>
  );
}
