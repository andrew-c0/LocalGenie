import { useEffect } from "react";
import { ensureAppToolCatalogs } from "../../../services/appToolCatalogs";
import { useToolStore } from "../../../stores/toolStore";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "../../../utils/appTools";
import { groupToolsBySource } from "../../../utils/mcpTools";
import { groupToolsByCategory } from "../../../utils/toolCategories";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonBlock } from "../../ui/Skeletons/SkeletonBlock";
import { Body, BodyStrong, Meta } from "../../ui/Typography/Typography";
import { AllowedFoldersCard } from "./AllowedFoldersCard/AllowedFoldersCard";
import { McpServersCard } from "./McpServersCard/McpServersCard";
import { McpToolGroups } from "./McpToolGroups";
import { ImageModelBlock } from "./MediaTools/ImageModelBlock";
import { MediaSwapCard } from "./MediaTools/MediaSwapCard";
import { OcrBlock } from "./MediaTools/OcrBlock";
import { SpeechBlock } from "./MediaTools/SpeechBlock";
import { TranscribeBlock } from "./MediaTools/TranscribeBlock";
import { UpscaleModelBlock } from "./MediaTools/UpscaleModelBlock";
import { RenderPagesBlock } from "./RenderPagesBlock";
import { SearchSourcesBlock } from "./SearchSourcesBlock/SearchSourcesBlock";
import { ToolCard } from "./ToolCard/ToolCard";
import { ToolGrid } from "./ToolGrid/ToolGrid";

/**
 * Settings > Tools: the built-in tools in categories (Files, Web, System and conversation), each a compact
 * card with its two states. The search sources sit under web_search, the allowed folders under Files, then
 * the MCP servers with their tools under each server's name. The Media tools take their model from the
 * Playground catalogs, read here when they are not loaded yet. The tool list and the saved settings are read
 * once at startup; a failed read shows a retry and the intro and notes stay on the page.
 */
export default function ToolsSettings() {
  const loaded = useToolStore((s) => s.loaded);
  const loadError = useToolStore((s) => s.loadError);
  const tools = useToolStore((s) => s.tools);
  const load = useToolStore((s) => s.load);
  const failed = !loaded && loadError !== null;
  const groups = groupToolsBySource(tools);
  const categories = groupToolsByCategory(groups.native);

  useEffect(() => {
    void ensureAppToolCatalogs();
  }, []);

  return (
    <Flex direction="column" gap="m">
      <Body>
        Let models use tools. Chat tools start off, except System info and Ask the user, so a model
        only sees the tools you turn on.
      </Body>
      <Meta>
        Dispatch conversations use their own tool settings. Most start On; Write file starts Off.
        Set them under Dispatch on each tool.
      </Meta>

      {!loaded && !failed && (
        <Flex direction="column" gap="m">
          <SkeletonBlock height={120} />
          <SkeletonBlock height={160} />
        </Flex>
      )}

      {failed && (
        <RetryBlock
          compact
          error={loadError}
          subject="LocalGenie tools"
          lead="Could not load the tools."
          onRetry={() => void load()}
        />
      )}

      {loaded && groups.native.length === 0 && <Meta>No tools are available in this build.</Meta>}
      {loaded &&
        categories.map((category) => (
          <Flex key={category.id} direction="column" gap="s">
            <BodyStrong>{category.title}</BodyStrong>
            <ToolGrid singleColumn={category.id === "web"}>
              {category.tools.map((tool) => (
                <ToolCard key={tool.name} tool={tool}>
                  {tool.name === "web_search" && <SearchSourcesBlock />}
                  {tool.name === "web_fetch" && <RenderPagesBlock />}
                  {tool.name === GENERATE_IMAGE_TOOL && <ImageModelBlock tool="generate" />}
                  {tool.name === EDIT_IMAGE_TOOL && <ImageModelBlock tool="edit" />}
                  {tool.name === UPSCALE_IMAGE_TOOL && <UpscaleModelBlock />}
                  {tool.name === SPEAK_TEXT_TOOL && <SpeechBlock />}
                  {tool.name === TRANSCRIBE_AUDIO_TOOL && <TranscribeBlock />}
                  {tool.name === READ_TEXT_IMAGE_TOOL && <OcrBlock />}
                </ToolCard>
              ))}
            </ToolGrid>
            {category.id === "files" && <AllowedFoldersCard />}
            {category.id === "media" && <MediaSwapCard />}
          </Flex>
        ))}

      <McpServersCard />
      {loaded && <McpToolGroups groups={groups.servers} />}

      <Meta>
        A model whose settings scan says it cannot call tools is never sent tools. The file tools
        list and read files; Write file is the only tool that changes files, and only inside the
        allowed folders.
      </Meta>
    </Flex>
  );
}
