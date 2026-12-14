import { hubModelPageUrl } from "../../services/hubApi";
import { openExternal } from "../../services/system";

/** Opens a Hugging Face model's page in the browser. A failure is logged; the page stays as it is. */
export function openHubModelPage(repoId: string): void {
  openExternal(hubModelPageUrl(repoId)).catch((err) =>
    console.error("Failed to open browser:", err),
  );
}
