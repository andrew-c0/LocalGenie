import { usePlaygroundCatalogs } from "../../../components/playground/usePlaygroundCatalogs";
import type { ImageHubGroup } from "../../../utils/imageHub";
import HubModelDetail from "../HubModelDetail/HubModelDetail";

/**
 * A Hugging Face repo opened from the Playground models page's image tool (`/models/playground/<tool>/hub/:repoId`):
 * the Hugging Face detail page in that tool's context. The image catalog is read here so the page knows which of the
 * repo's files are downloaded.
 */
export default function HubImageModelDetail({ group }: { group: ImageHubGroup }) {
  usePlaygroundCatalogs();
  return <HubModelDetail isLocal={false} playground={{ kind: "image", group }} />;
}
