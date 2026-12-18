import { MenuItem } from "@fluentui/react-components";
import { CheckmarkRegular } from "@fluentui/react-icons";
import type { SelectorRow } from "../../../../../../utils/playgroundSelector";
import { toggleToolModel } from "../../../../../playground/playgroundSelection";
import "./SelectorInstalledModelRow.css";

interface SelectorInstalledModelRowProps {
  row: SelectorRow;
}

/**
 * The Playground selector's row for a downloaded model (the Models page has `InstalledModelRow`): its name, its detail and a check mark when the tool uses it. A click selects the its name, its detail and a check mark when the tool uses it. A click selects the
 * model for the tool, or clears it when the tool already uses it.
 */
export function SelectorInstalledModelRow({ row }: SelectorInstalledModelRowProps) {
  const handleClick = () => toggleToolModel(row.toolId, row.model.id, row.selected);

  return (
    <MenuItem
      className={
        row.selected ? "installed-model-row installed-model-row--selected" : "installed-model-row"
      }
      title={row.selected ? `${row.model.name}: click to clear` : row.model.name}
      onClick={handleClick}
    >
      <span className="installed-model-row__content">
        <span className="installed-model-row__name">{row.model.name}</span>
        {row.model.detail && (
          <span className="installed-model-row__detail">{row.model.detail}</span>
        )}
        {row.selected && (
          <CheckmarkRegular
            className="installed-model-row__check"
            role="img"
            aria-label="Selected"
          />
        )}
      </span>
    </MenuItem>
  );
}
