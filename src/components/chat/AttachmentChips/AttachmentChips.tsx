import { useAttachmentPreview } from "../../../hooks/useAttachmentPreview";
import type { PendingAttachment } from "../../../utils/attachments";
import { AttachmentPreview } from "../AttachmentPreview/AttachmentPreview";
import { AttachmentChip } from "./AttachmentChip";
import "./AttachmentChips.css";

interface AttachmentChipsProps {
  /** The files waiting for the next message. */
  files: PendingAttachment[];
  onRemove: (id: string) => void;
}

/**
 * The files of the next message, as one-line chips in the composer's first row. Clicking a chip previews the file;
 * the chip itself is in `AttachmentChip`.
 */
export function AttachmentChips({ files, onRemove }: AttachmentChipsProps) {
  const { preview, open, close } = useAttachmentPreview();

  return (
    <>
      <ul className="attachment-chips">
        {files.map((file) => (
          <AttachmentChip key={file.id} file={file} onPreview={open} onRemove={onRemove} />
        ))}
      </ul>
      <AttachmentPreview file={preview} onClose={close} />
    </>
  );
}
