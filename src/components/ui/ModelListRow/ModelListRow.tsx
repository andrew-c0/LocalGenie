import type { ModelListRowData } from "../../../utils/modelListRow";
import type { ItemRowMenuItem } from "../ItemRowMenu/ItemRowMenu";
import { ItemRowMenu } from "../ItemRowMenu/ItemRowMenu";
import { ModelCapabilityIcons } from "../ModelCapabilityIcons/ModelCapabilityIcons";
import {
  ModelPrimaryAction,
  type ModelPrimaryActionProps,
} from "../ModelPrimaryAction/ModelPrimaryAction";
import { ModelStateIcon } from "../ModelStateIcon/ModelStateIcon";
import { BodyStrong, Meta } from "../Typography/Typography";
import "./ModelListRow.css";

interface ModelListRowProps {
  model: ModelListRowData;
  /** Opens the model's details. A click on the name or the facts does this. */
  onOpen: () => void;
  /** The one action shown on the row, as an icon: Download where the list downloads. */
  primary?: ModelPrimaryActionProps;
  /** The three-dot menu: Load & Chat, Remove or Delete, Open on Hugging Face. Omitted when empty. */
  menu?: ItemRowMenuItem[];
}

/**
 * One model in a list, always one line high: the name, its capability icons, its facts (each cell cut
 * with an ellipsis), its states as icons, then the download icon (where there is one) and the three-dot menu.
 */
export function ModelListRow({ model, onOpen, primary, menu }: ModelListRowProps) {
  return (
    <div
      className={
        model.unavailable ? "model-list-row model-list-row--unavailable" : "model-list-row"
      }
    >
      <div className="model-list-row__main">
        <button type="button" className="model-list-row__open" onClick={onOpen}>
          <BodyStrong as="span" truncate title={model.name} className="model-list-row__name">
            {model.name}
          </BodyStrong>
          {model.facts && (
            <Meta as="span" truncate title={model.facts} className="model-list-row__facts">
              {model.facts}
            </Meta>
          )}
        </button>
        <ModelCapabilityIcons badges={model.capabilityBadges} />
      </div>

      {model.states.length > 0 && (
        <div className="model-list-row__states">
          {model.states.map((state) => (
            <ModelStateIcon key={state.kind} state={state} />
          ))}
        </div>
      )}

      {primary && (
        <div className="model-list-row__primary">
          <ModelPrimaryAction {...primary} iconOnly />
        </div>
      )}

      {menu && menu.length > 0 && (
        <div className="model-list-row__menu">
          <ItemRowMenu name={model.name} items={menu} />
        </div>
      )}
    </div>
  );
}
