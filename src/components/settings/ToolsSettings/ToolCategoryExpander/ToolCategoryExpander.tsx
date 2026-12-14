import type { FluentIcon } from "@fluentui/react-icons";
import {
  DesktopRegular,
  FolderRegular,
  GlobeRegular,
  ImageRegular,
  WrenchRegular,
} from "@fluentui/react-icons";
import { useToolStore } from "../../../../stores/toolStore";
import { type ToolCategoryGroup, toolCategorySummary } from "../../../../utils/toolCategories";
import { categoryGroupKey } from "../../../../utils/toolGroupSwitch";
import { scopeStateOf, type ToolScope } from "../../../../utils/toolScope";
import { SettingsExpander } from "../../../ui/SettingsExpander/SettingsExpander";
import { AllowedFoldersCard } from "../AllowedFoldersCard/AllowedFoldersCard";
import { MediaSwapCard } from "../MediaTools/MediaSwapCard";
import { ToolGroupSwitch } from "../ToolGroupSwitch/ToolGroupSwitch";
import { ToolRow } from "../ToolRow/ToolRow";

/** The icon in each category's header. A category not listed here has the wrench. */
const CATEGORY_ICONS: Record<string, FluentIcon> = {
  files: FolderRegular,
  web: GlobeRegular,
  media: ImageRegular,
  system: DesktopRegular,
};

interface ToolCategoryExpanderProps {
  category: ToolCategoryGroup;
  /** The conversations the page is set for: chats or Dispatch. */
  scope: ToolScope;
}

/**
 * One tool category as an expander: its header has the category's icon, a summary of how many tools are on in the
 * scope, and the group switch. Opened, its tools are rows; the Files folders and the Media swap setting sit under them.
 */
export function ToolCategoryExpander({ category, scope }: ToolCategoryExpanderProps) {
  const states = useToolStore((s) => s.states);
  const dispatchStates = useToolStore((s) => s.dispatchStates);
  const onCount = category.tools.filter(
    (tool) => scopeStateOf(scope, tool.name, states, dispatchStates) === "on",
  ).length;
  const Icon = CATEGORY_ICONS[category.id] ?? WrenchRegular;

  return (
    <SettingsExpander
      title={category.title}
      icon={<Icon />}
      description={toolCategorySummary(category.tools.length, onCount, scope)}
      control={
        <ToolGroupSwitch
          groupKey={categoryGroupKey(category.id)}
          title={category.title}
          tools={category.tools}
          scope={scope}
        />
      }
    >
      {category.tools.map((tool) => (
        <ToolRow key={tool.name} tool={tool} scope={scope} />
      ))}
      {category.id === "files" && <AllowedFoldersCard />}
      {category.id === "media" && <MediaSwapCard />}
    </SettingsExpander>
  );
}
