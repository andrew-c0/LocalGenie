import type { ImageSize } from "../types";
import { readInputImage } from "./playground";

/**
 * The pixel size of a picture the webview can decode (a PNG or JPG, as a data URL). The Playground's image to image
 * tab measures its input the same way, so a tool sizes its output from the same number.
 */
export function pictureSizeOf(dataUrl: string): Promise<ImageSize> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("The picture could not be decoded."));
    image.src = dataUrl;
  });
}

/** The size of a picture on disk: the backend reads it as a data URL, then the webview decodes it. */
export async function readPictureSize(path: string): Promise<ImageSize> {
  return pictureSizeOf(await readInputImage(path));
}
