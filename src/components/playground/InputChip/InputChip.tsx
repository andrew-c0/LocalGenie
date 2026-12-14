import { Button } from "@fluentui/react-components";
import { DismissRegular, ImageRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { revealAttachment } from "../../../services/attachments";
import type { InputImage } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { FileNameText } from "../../ui/FileNameText/FileNameText";
import { ImagePreviewDialog } from "../../ui/ImagePreviewDialog/ImagePreviewDialog";
import "./InputChip.css";

interface InputChipProps {
  input: InputImage;
  /** The picture as a data URL, for the thumbnail. Null while it loads. */
  dataUrl: string | null;
  /** The remove button is shown only when the picture can change: not while a job runs. */
  canRemove: boolean;
  /** Removes the input picture. */
  onRemove: () => void;
}

/**
 * The input picture as a removable chip: a thumbnail and its name, one line high like the attach button. A click
 * opens the picture larger, at any time once it has loaded; the x is there only while the picture can change.
 */
export function InputChip({ input, dataUrl, canRemove, onRemove }: InputChipProps) {
  const [previewing, setPreviewing] = useState(false);

  const revealPicture = () => {
    revealAttachment(input.path).catch((err: unknown) => {
      toast.error(
        "File not available",
        `${input.name}: ${errorMessage(err, "Explorer could not open.")}`,
      );
    });
  };

  return (
    <div className="input-chip">
      <button
        type="button"
        className="input-chip__open"
        disabled={dataUrl === null}
        onClick={() => setPreviewing(true)}
        aria-label={input.name}
        title={input.name}
      >
        {dataUrl ? (
          <img className="input-chip__thumb" src={dataUrl} alt="" />
        ) : (
          <ImageRegular aria-hidden />
        )}
        <FileNameText name={input.name} />
      </button>
      {canRemove && (
        <Button
          appearance="subtle"
          size="small"
          className="input-chip__remove"
          icon={<DismissRegular />}
          onClick={onRemove}
          aria-label={`Remove ${input.name}`}
          title="Remove picture"
        />
      )}
      {previewing && dataUrl && (
        <ImagePreviewDialog
          open
          title={input.name}
          src={dataUrl}
          onClose={() => setPreviewing(false)}
          onOpenLocation={revealPicture}
        />
      )}
    </div>
  );
}
