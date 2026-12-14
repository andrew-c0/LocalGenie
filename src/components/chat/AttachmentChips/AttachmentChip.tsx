import { Button } from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";
import type { PendingAttachment } from "../../../utils/attachments";
import { attachmentKindLabel } from "../../../utils/attachments";
import { formatBytes } from "../../../utils/format";
import { FileNameText } from "../../ui/FileNameText/FileNameText";
import { KIND_ICON } from "../AttachmentList/AttachmentList";

interface AttachmentChipProps {
  file: PendingAttachment;
  onPreview: (file: PendingAttachment) => void;
  onRemove: (id: string) => void;
}

/** One file of the next message: its icon or image thumbnail, its name, and a remove button. */
export function AttachmentChip({ file, onPreview, onRemove }: AttachmentChipProps) {
  const Icon = KIND_ICON[file.kind];
  const thumbnail =
    file.kind === "image" && file.data && file.mime
      ? `data:${file.mime};base64,${file.data}`
      : null;

  return (
    <li className="attachment-chip">
      <button
        type="button"
        className="attachment-chip__open"
        title={`Preview ${file.name} (${attachmentKindLabel(file.kind)}, ${formatBytes(file.size)})`}
        onClick={() => onPreview(file)}
      >
        {thumbnail ? (
          <img className="attachment-chip__thumb" src={thumbnail} alt="" />
        ) : (
          <Icon aria-hidden className={`attachment-chip__icon attachment-kind--${file.kind}`} />
        )}
        <FileNameText name={file.name} />
      </button>
      <Button
        type="button"
        appearance="subtle"
        size="small"
        className="attachment-chip__remove"
        icon={<DismissRegular />}
        onClick={() => onRemove(file.id)}
        aria-label={`Remove ${file.name}`}
        title="Remove"
      />
    </li>
  );
}
