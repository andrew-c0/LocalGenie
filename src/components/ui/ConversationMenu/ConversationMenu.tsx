import {
  DeleteRegular,
  EditRegular,
  PinOffRegular,
  PinRegular,
  SettingsRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { ItemRowMenu, type ItemRowMenuItem } from "../ItemRowMenu/ItemRowMenu";

interface ConversationMenuProps {
  /** The conversation's title, named by the default button. */
  title: string;
  /** Whether the conversation is pinned. Only read when `onTogglePin` is given. */
  pinned?: boolean;
  /** Adds Rename at the top. */
  onRename?: () => void;
  /** Adds the conversation's settings under Rename, with this label. */
  settings?: { label: string; onOpen: () => void };
  /** Adds Pin or Unpin. Left out where conversations do not pin (a Dispatch conversation). */
  onTogglePin?: () => void;
  /** Adds Delete at the end. Left out where the conversation cannot be deleted now (a Dispatch conversation that works). */
  onDelete?: () => void;
  /** A custom button that opens the menu. Omitted, the menu uses the "…" button. */
  trigger?: ReactElement;
}

/** The menu of one conversation: Rename, settings, Pin or Unpin and Delete, each optional. */
export function ConversationMenu({
  title,
  pinned = false,
  onRename,
  settings,
  onTogglePin,
  onDelete,
  trigger,
}: ConversationMenuProps) {
  const items: ItemRowMenuItem[] = [
    ...(onRename ? [{ label: "Rename", icon: <EditRegular />, onClick: onRename }] : []),
    ...(settings
      ? [{ label: settings.label, icon: <SettingsRegular />, onClick: settings.onOpen }]
      : []),
    ...(onTogglePin
      ? [
          {
            label: pinned ? "Unpin" : "Pin",
            icon: pinned ? <PinOffRegular /> : <PinRegular />,
            onClick: onTogglePin,
          },
        ]
      : []),
    ...(onDelete ? [{ label: "Delete", icon: <DeleteRegular />, onClick: onDelete }] : []),
  ];
  return <ItemRowMenu name={title} items={items} trigger={trigger} />;
}
