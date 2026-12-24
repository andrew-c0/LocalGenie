import { openExternal } from "../../../services/system";
import { ISSUES_URL } from "../../../utils/aboutInfo";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";

/** Opens the project's GitHub Issues page in the default browser. A failure is shown as a toast. */
export function openIssuesPage(): void {
  openExternal(ISSUES_URL).catch((err: unknown) =>
    toast.error("Could not open the GitHub Issues page", errorMessage(err)),
  );
}
