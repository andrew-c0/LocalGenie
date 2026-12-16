import { usePlaygroundCatalogs } from "../../../components/playground/usePlaygroundCatalogs";
import HubModelDetail from "../HubModelDetail/HubModelDetail";

/**
 * A Hugging Face repo opened from the Playground models page (`/models/playground/ocr/hub/:repoId`): the
 * Hugging Face detail page in the OCR context. The OCR catalog is read here so the page knows whether the repo
 * is already listed for OCR.
 */
export default function HubOcrModelDetail() {
  usePlaygroundCatalogs();
  return <HubModelDetail isLocal={false} playground={{ kind: "ocr" }} />;
}
