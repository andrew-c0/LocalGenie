import type { ToolSpec } from "../../../../types";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "../../../../utils/appTools";
import { ImageModelBlock } from "../MediaTools/ImageModelBlock";
import { OcrBlock } from "../MediaTools/OcrBlock";
import { SpeechBlock } from "../MediaTools/SpeechBlock";
import { TranscribeBlock } from "../MediaTools/TranscribeBlock";
import { UpscaleModelBlock } from "../MediaTools/UpscaleModelBlock";
import { RenderPagesBlock } from "../RenderPagesBlock";
import { SearchSourcesBlock } from "../SearchSourcesBlock/SearchSourcesBlock";

interface ToolExtrasProps {
  tool: ToolSpec;
}

/**
 * The options of a tool that has them (search sources, a model picker, the page renderer), in a nested group
 * under the tool's row. A tool with no options renders nothing.
 */
export function ToolExtras({ tool }: ToolExtrasProps) {
  const options = optionsOf(tool.name);
  if (!options) return null;
  return <div className="tool-row__nested">{options}</div>;
}

function optionsOf(name: string) {
  switch (name) {
    case "web_search":
      return <SearchSourcesBlock />;
    case "web_fetch":
      return <RenderPagesBlock />;
    case GENERATE_IMAGE_TOOL:
      return <ImageModelBlock tool="generate" />;
    case EDIT_IMAGE_TOOL:
      return <ImageModelBlock tool="edit" />;
    case UPSCALE_IMAGE_TOOL:
      return <UpscaleModelBlock />;
    case SPEAK_TEXT_TOOL:
      return <SpeechBlock />;
    case TRANSCRIBE_AUDIO_TOOL:
      return <TranscribeBlock />;
    case READ_TEXT_IMAGE_TOOL:
      return <OcrBlock />;
    default:
      return null;
  }
}
