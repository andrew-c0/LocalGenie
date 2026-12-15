import { MessageBar, MessageBarBody } from "@fluentui/react-components";
import { WrenchRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { routeById } from "../../../../navigation/routeUtils";
import { countInUse, type PickItem } from "../../../../utils/pickList";
import { ChipPopover } from "../../../ui/ChipPopover/ChipPopover";
import { PickList } from "../../../ui/PickList/PickList";

const TOOL_SETTINGS_PATH = routeById("settings-tools")?.path ?? "/settings/tools";

/**
 * The tools switched off for one conversation, and the way to switch one. A chat reads and writes its
 * session in the tool store; a Dispatch conversation (or its new-conversation draft) passes its own. The session id
 * is null for a draft, which has no grants yet.
 */
export interface ToolSwitches {
  sessionId: string | null;
  disabled: readonly string[];
  onToggle: (toolName: string, enabled: boolean) => void;
}

interface ToolsChipPanelProps {
  /** The rows of the popup, one per tool. */
  items: PickItem[];
  /** The trigger's title and accessible name: the count of tools in use, in words. */
  label: string;
  /** The popup's heading. */
  heading: string;
  /** A warning shown above the list, or null for none. */
  warning: string | null;
  /** Shown under the list, above the footer: the conversation's grants. */
  details?: ReactNode;
  onToggle: ToolSwitches["onToggle"];
}

/**
 * The composer's tools chip, shared by a chat and a Dispatch conversation: "Tools" with the count in use, and a popup
 * with the shared pick list. The owner builds the rows and the text.
 */
export function ToolsChipPanel({
  items,
  label,
  heading,
  warning,
  details,
  onToggle,
}: ToolsChipPanelProps) {
  const navigate = useNavigate();

  return (
    <ChipPopover
      icon={<WrenchRegular />}
      text={`Tools ${countInUse(items)}`}
      label={label}
      heading={heading}
    >
      <PickList
        ariaLabel={label}
        items={items}
        onToggle={onToggle}
        notices={
          warning === null ? null : (
            <MessageBar intent="warning">
              <MessageBarBody>{warning}</MessageBarBody>
            </MessageBar>
          )
        }
        details={details}
        emptyText="No tools are available."
        settingsLabel="Tool settings"
        onOpenSettings={() => navigate(TOOL_SETTINGS_PATH)}
      />
    </ChipPopover>
  );
}
