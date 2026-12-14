import { useEffect } from "react";
import { ensureAppToolCatalogs } from "../../../services/appToolCatalogs";
import { useToolScopeStore } from "../../../stores/toolScopeStore";
import { useToolStore } from "../../../stores/toolStore";
import { groupToolsBySource } from "../../../utils/mcpTools";
import { groupToolsByCategory } from "../../../utils/toolCategories";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonRows } from "../../ui/Skeletons/SkeletonRows";
import { Body, Meta } from "../../ui/Typography/Typography";
import { McpServersCard } from "./McpServersCard/McpServersCard";
import { ToolCategoryExpander } from "./ToolCategoryExpander/ToolCategoryExpander";

/**
 * Settings > Tools: the built-in tools in categories (Files, Web, Media, System and conversation), each an
 * expander whose tools are rows. The Chat / Dispatch switch in the page header picks the scope the rows show. The
 * MCP servers follow, each an expander with its tools under it. The tool list and the saved settings are read once
 * at startup; a failed read shows a retry, and the intro and notes stay on the page.
 */
export default function ToolsSettings() {
  const scope = useToolScopeStore((s) => s.scope);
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
        Set each tool Off, Ask or On for chats, or for Dispatch conversations. A model whose
        settings scan says it cannot call tools is never sent tools.
      </Body>
      <Meta>
        Chats start with only System info and Ask the user On. Dispatch starts most tools On; Write
        file, search history and the media tools start Off. Write file is the only tool that changes
        files, and only inside the allowed folders.
      </Meta>

      {!loaded && !failed && <SkeletonRows count={3} />}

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

      <Flex direction="column" gap="xs">
        {loaded &&
          categories.map((category) => (
            <ToolCategoryExpander key={category.id} category={category} scope={scope} />
          ))}
        <McpServersCard toolGroups={loaded ? groups.servers : []} scope={scope} />
      </Flex>
    </Flex>
  );
}
