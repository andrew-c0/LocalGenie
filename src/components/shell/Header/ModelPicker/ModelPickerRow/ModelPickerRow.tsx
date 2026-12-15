import { MenuItemRadio } from "@fluentui/react-components";
import type { ModelInfo } from "../../../../../types";
import { shortName } from "../../../../../utils/format";
import "./ModelPickerRow.css";

interface ModelPickerRowProps {
  model: ModelInfo;
  /** True while a load or unload runs, or the CLI is missing: a row cannot be picked then. */
  disabled: boolean;
}

/**
 * One installed model in the selector's list: its name and its size on one line. It is a radio item of the list,
 * so the list's checked value marks the selected row, and a click or Enter selects it. Picking it does not load it.
 */
export function ModelPickerRow({ model, disabled }: ModelPickerRowProps) {
  return (
    <MenuItemRadio name="model" value={model.name} disabled={disabled} title={model.name}>
      <span className="model-picker-row">
        <span className="model-picker-row__name">{shortName(model.name)}</span>
        <span className="model-picker-row__size">{model.size}</span>
      </span>
    </MenuItemRadio>
  );
}
