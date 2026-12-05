import { useState } from "react";
import { ImagePreviewDialog } from "../../ui/ImagePreviewDialog/ImagePreviewDialog";
import "./ToolResultPicture.css";

interface ToolResultPictureProps {
  /** The file name, shown in the enlarged view's title. */
  name: string;
  /** The picture as a data URL. */
  dataUrl: string;
  onOpenLocation: () => void;
}

/** A picture a tool made, at most 320px wide. A click opens it at full size in the shared preview dialog. */
export function ToolResultPicture({ name, dataUrl, onOpenLocation }: ToolResultPictureProps) {
  const [enlarged, setEnlarged] = useState(false);

  return (
    <>
      <button
        type="button"
        className="tool-result-picture"
        aria-label={`Enlarge ${name}`}
        title={name}
        onClick={() => setEnlarged(true)}
      >
        <img className="tool-result-picture__image" src={dataUrl} alt={name} />
      </button>
      <ImagePreviewDialog
        open={enlarged}
        title={name}
        src={dataUrl}
        onClose={() => setEnlarged(false)}
        onOpenLocation={onOpenLocation}
      />
    </>
  );
}
