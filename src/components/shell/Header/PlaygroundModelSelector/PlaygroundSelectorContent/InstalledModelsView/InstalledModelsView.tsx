import { Button, MenuGroup, MenuGroupHeader, MenuList } from "@fluentui/react-components";
import type { SelectorGroup, ToolModels } from "../../../../../../utils/playgroundSelector";
import { Flex } from "../../../../../ui/Flex/Flex";
import { Meta } from "../../../../../ui/Typography/Typography";
import { SelectorInstalledModelRow } from "../SelectorInstalledModelRow/SelectorInstalledModelRow";
import "./InstalledModelsView.css";

const EMPTY_TEXT = "No models installed yet.";

interface InstalledModelsViewProps {
  /** The installed models, by tool, in tool order. */
  groups: SelectorGroup[];
  /** The tool the page shows. Null on the landing, where every tool is listed. */
  currentTool: ToolModels | null;
  /** Names each tool's group. Shown on the landing, where several tools are listed. */
  showToolNames: boolean;
  /** Nothing is loading or failed, so an empty list can say it is empty. */
  isSettled: boolean;
  /** Closes the popover and opens the Playground models page. */
  onGetModels: () => void;
}

/**
 * The popover's Installed list, at a fixed height. With nothing installed for the listed tools it says so, and
 * offers "Get models", which opens the Playground models page.
 */
export function InstalledModelsView({
  groups,
  currentTool,
  showToolNames,
  isSettled,
  onGetModels,
}: InstalledModelsViewProps) {
  const emptyText = currentTool ? `No models installed for ${currentTool.title}` : EMPTY_TEXT;

  if (groups.length === 0) {
    if (!isSettled) return <div className="installed-models" />;
    return (
      <div className="installed-models">
        <Flex direction="column" gap="s" align="start">
          <Meta>{emptyText}</Meta>
          <Button appearance="secondary" onClick={onGetModels}>
            Get models
          </Button>
        </Flex>
      </div>
    );
  }

  return (
    <div className="installed-models">
      <MenuList aria-label="Installed models">
        {groups.map((group) => (
          <MenuGroup key={group.toolId}>
            <MenuGroupHeader>{showToolNames ? group.title : "Installed"}</MenuGroupHeader>
            {group.rows.map((row) => (
              <SelectorInstalledModelRow key={row.model.id} row={row} />
            ))}
          </MenuGroup>
        ))}
      </MenuList>
    </div>
  );
}
