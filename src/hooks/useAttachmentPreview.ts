import { useState } from "react";
import { readAttachment } from "../services/attachments";
import { fileExists } from "../services/system";
import type { AttachmentFile } from "../types";
import { toast } from "../utils/toast";

/** The file a preview shows, and what opens it: a file of a message or one waiting to be sent. */
export interface AttachmentPreviewState {
  /** The file read from disk for the preview dialog. Null keeps the dialog closed. */
  preview: AttachmentFile | null;
  /** Reads the file and opens its preview. A file no longer at its path says so and nothing opens. */
  open: (file: { name: string; path?: string | null }) => Promise<void>;
  close: () => void;
}

/** The preview of an attached file, shared by the attachment tiles and the composer's chips. */
export function useAttachmentPreview(): AttachmentPreviewState {
  const [preview, setPreview] = useState<AttachmentFile | null>(null);

  const open = async (file: { name: string; path?: string | null }) => {
    if (!file.path || !(await fileExists(file.path).catch(() => false))) {
      toast.error("File not available", `${file.name} is no longer at its path on this device.`);
      return;
    }
    try {
      setPreview(await readAttachment(file.path));
    } catch (err) {
      toast.error("File not available", `${file.name} could not be opened: ${String(err)}`);
    }
  };

  return { preview, open, close: () => setPreview(null) };
}
