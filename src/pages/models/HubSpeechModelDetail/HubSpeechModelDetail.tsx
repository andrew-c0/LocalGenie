import { useParams } from "react-router-dom";
import { PlaygroundHubDetailPage } from "../../../components/models/PlaygroundHubDetail/PlaygroundHubDetailPage";
import { usePlaygroundCatalogs } from "../../../components/playground/usePlaygroundCatalogs";
import type { SpeechHubTool } from "../../../utils/speechHub";
import { speechHubDetailKindOf } from "./speechHubDetailKind";
import { useSpeechHubDetail } from "./useSpeechHubDetail";

/**
 * One sherpa-onnx speech model of a tool (`/models/playground/<tool>/hub/:assetName`). The page is the shared
 * `PlaygroundHubDetailPage`; this file reads the release and gives the page the speech labels.
 */
export default function HubSpeechModelDetail({ tool }: { tool: SpeechHubTool }) {
  usePlaygroundCatalogs();
  const { assetName = "" } = useParams<{ assetName: string }>();
  const view = useSpeechHubDetail(tool, assetName);
  return <PlaygroundHubDetailPage kind={speechHubDetailKindOf(tool)} view={view} />;
}
