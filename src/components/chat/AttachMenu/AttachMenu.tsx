import {
  Button,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
} from "@fluentui/react-components";
import { AttachRegular } from "@fluentui/react-icons";
import type { AttachmentKind } from "../../../types";
import { attachmentKindLabel } from "../../../utils/attachments";
import { KIND_ICON } from "../AttachmentList/AttachmentList";

interface AttachMenuProps {
  /** The kinds the menu lists, in order. A kind the model cannot take is left out, not shown disabled. */
  kinds: AttachmentKind[];
  /** Turns the attach button off, with the message field. */
  disabled: boolean;
  onAttach: (kind: AttachmentKind) => Promise<void>;
}

/** The attach button of a message field and its menu of file kinds. Shared by the chat and Dispatch. */
export function AttachMenu({ kinds, disabled, onAttach }: AttachMenuProps) {
  return (
    <Menu positioning="above-start">
      <MenuTrigger disableButtonEnhancement>
        <Button
          type="button"
          appearance="secondary"
          className="message-composer__button"
          disabled={disabled}
          title="Attach a file"
          aria-label="Attach a file"
        >
          <AttachRegular />
        </Button>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {kinds.map((kind) => {
            const Icon = KIND_ICON[kind];
            return (
              <MenuItem
                key={kind}
                icon={<Icon className={`attachment-kind--${kind}`} />}
                onClick={() => void onAttach(kind)}
              >
                {attachmentKindLabel(kind)}
              </MenuItem>
            );
          })}
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}
