import { saveOcrText } from "../../../services/playground";
import type { OcrResult } from "../../../types";
import { copyText } from "../../../utils/clipboard";
import { errorMessage } from "../../../utils/errorMessage";
import { ocrCopyableText, ocrSaveName } from "../../../utils/ocr";
import {
  OCR_COPIED_TITLE,
  OCR_COPY_FAILED_TITLE,
  OCR_SAVE_FAILED_TITLE,
  OCR_SAVED_TITLE,
} from "../../../utils/ocrText";
import { toast } from "../../../utils/toast";

/** Copies the recognised text to the clipboard, with a toast either way. */
export function copyOcrText(result: OcrResult): void {
  copyText(ocrCopyableText(result))
    .then(() => toast.success(OCR_COPIED_TITLE))
    .catch((err: unknown) => toast.error(OCR_COPY_FAILED_TITLE, errorMessage(err)));
}

/** Saves the recognised text as a .txt, named after the picture. The save dialog's cancel gives no path and no toast. */
export function saveOcrResultText(result: OcrResult): void {
  saveOcrText(ocrCopyableText(result), ocrSaveName(result.inputName))
    .then((path) => {
      if (path) toast.success(OCR_SAVED_TITLE, path);
    })
    .catch((err: unknown) => toast.error(OCR_SAVE_FAILED_TITLE, errorMessage(err)));
}
