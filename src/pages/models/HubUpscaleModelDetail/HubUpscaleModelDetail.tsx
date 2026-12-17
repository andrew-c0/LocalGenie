import { useParams } from "react-router-dom";
import { PlaygroundHubDetailPage } from "../../../components/models/PlaygroundHubDetail/PlaygroundHubDetailPage";
import { usePlaygroundCatalogs } from "../../../components/playground/usePlaygroundCatalogs";
import { upscaleHubDetailKind } from "./upscaleHubDetailKind";
import { useUpscaleHubDetail } from "./useUpscaleHubDetail";

/**
 * One repo file of the upscaling tool (`/models/playground/upscale/hub/:fileName`). The page is the shared
 * `PlaygroundHubDetailPage`; this file reads the file and gives the page the upscaling labels.
 */
export default function HubUpscaleModelDetail() {
  usePlaygroundCatalogs();
  const { fileName = "" } = useParams<{ fileName: string }>();
  const view = useUpscaleHubDetail(fileName);
  return <PlaygroundHubDetailPage kind={upscaleHubDetailKind()} view={view} />;
}
