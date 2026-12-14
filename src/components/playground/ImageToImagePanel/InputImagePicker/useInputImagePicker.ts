import { useState } from "react";
import { pickAttachment } from "../../../../services/attachments";
import type { InputImage } from "../../../../types";
import { errorMessage } from "../../../../utils/errorMessage";
import { classifyDrop } from "../../../../utils/fileDrop";
import { inputFileName, isSupportedInputPath } from "../../../../utils/imageToImage";
import { DROP_ONE_MESSAGE, UNSUPPORTED_INPUT_MESSAGE } from "../../../../utils/imageToImageText";

export interface InputImagePickerState {
  /** Open the file dialog. A PNG or JPG becomes the input picture; another file is refused. */
  chooseFile: () => void;
  /** Takes the paths of a drop as the input picture, under the same rule as the dialog. */
  dropFiles: (paths: string[]) => void;
  error: string | null;
}

/**
 * Picks the input picture, handed to `setInputImage`, with the app's image file dialog or a drop on the tool. Both
 * accept PNG and JPG only.
 */
export function useInputImagePicker(
  setInputImage: (input: InputImage) => void,
): InputImagePickerState {
  const [error, setError] = useState<string | null>(null);

  const chooseFile = () => {
    setError(null);
    pickAttachment("image", ["png", "jpg", "jpeg"])
      .then((path) => {
        if (!path) return;
        if (!isSupportedInputPath(path)) {
          setError(UNSUPPORTED_INPUT_MESSAGE);
          return;
        }
        setInputImage({ path, name: inputFileName(path), sourceSize: null });
      })
      .catch((err: unknown) => setError(errorMessage(err, "Could not open the file dialog.")));
  };

  const dropFiles = (paths: string[]) => {
    setError(null);
    const outcome = classifyDrop(paths, isSupportedInputPath, {
      tooMany: DROP_ONE_MESSAGE,
      unsupported: UNSUPPORTED_INPUT_MESSAGE,
    });
    if (outcome.kind === "accept") {
      setInputImage({ path: outcome.path, name: inputFileName(outcome.path), sourceSize: null });
    } else if (outcome.kind === "reject") {
      setError(outcome.message);
    }
  };

  return { chooseFile, dropFiles, error };
}
