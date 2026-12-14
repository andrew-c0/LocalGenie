import { useState } from "react";
import type { ImageSize } from "../../../types";
import { ImagePreviewDialog } from "../../ui/ImagePreviewDialog/ImagePreviewDialog";
import "./EnlargePicture.css";

interface EnlargePictureProps {
  /** The file name, shown in the enlarged view's title. */
  title: string;
  /** The picture as a data URL. */
  src: string;
  alt: string;
  enlargeLabel: string;
  /** Shows the file in Explorer from the enlarged view. */
  onOpenLocation?: () => void;
  /** Reports the picture's pixel size once it has loaded. */
  onLoad?: (size: ImageSize) => void;
}

/**
 * A picture that fills its stage, scaled to fit inside it (object-fit contain). It is a native button, so Enter and
 * Space open it larger.
 */
export function EnlargePicture({
  title,
  src,
  alt,
  enlargeLabel,
  onOpenLocation,
  onLoad,
}: EnlargePictureProps) {
  const [enlarged, setEnlarged] = useState(false);

  return (
    <>
      <button
        type="button"
        className="enlarge-picture"
        aria-label={enlargeLabel}
        onClick={() => setEnlarged(true)}
      >
        <img
          className="enlarge-picture__image"
          src={src}
          alt={alt}
          onLoad={(event) => {
            const image = event.currentTarget;
            onLoad?.({ width: image.naturalWidth, height: image.naturalHeight });
          }}
        />
      </button>
      <ImagePreviewDialog
        open={enlarged}
        title={title}
        src={src}
        onClose={() => setEnlarged(false)}
        onOpenLocation={onOpenLocation}
      />
    </>
  );
}
