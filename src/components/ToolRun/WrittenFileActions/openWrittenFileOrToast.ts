import { openWrittenFile } from "../../../services/tools";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";

/**
 * Opens a written file in its default app. A failure (a program LocalGenie will not open, or a file that is
 * gone) shows a toast with the reason, the same way a failed reveal of an attachment does.
 */
export async function openWrittenFileOrToast(path: string): Promise<void> {
  try {
    await openWrittenFile(path);
  } catch (err) {
    toast.error("Could not open the file", errorMessage(err, "The file could not be opened."));
  }
}
