import type { ItemRowMenuItem } from "../../ui/ItemRowMenu/ItemRowMenu";
import { ItemRowMenu } from "../../ui/ItemRowMenu/ItemRowMenu";
import {
  ModelPrimaryAction,
  type ModelPrimaryActionProps,
} from "../../ui/ModelPrimaryAction/ModelPrimaryAction";

interface ModelDetailActionsProps {
  /** The model's name, for the menu's label. */
  name: string;
  /** The main action, when the page has one (Load & Chat, Download). */
  primary?: ModelPrimaryActionProps;
  /** The three-dot menu: Open on Hugging Face, Delete. Omitted when empty. */
  menu: ItemRowMenuItem[];
}

/** The header actions of a model page: the main action, then the three-dot menu. */
export function ModelDetailActions({ name, primary, menu }: ModelDetailActionsProps) {
  return (
    <>
      {primary && <ModelPrimaryAction {...primary} />}
      {menu.length > 0 && <ItemRowMenu name={name} items={menu} />}
    </>
  );
}
