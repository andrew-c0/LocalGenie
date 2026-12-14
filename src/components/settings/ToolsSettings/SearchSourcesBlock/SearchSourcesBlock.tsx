import { Switch } from "@fluentui/react-components";
import {
  BookRegular,
  BoxRegular,
  CodeRegular,
  CubeRegular,
  type FluentIcon,
  GlobeSearchRegular,
  NewsRegular,
  SearchRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { useToolStore } from "../../../../stores/toolStore";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import "./SearchSourcesBlock.css";

const INTRO_HELP =
  "A search sends your query to the hosts of the sources you turn on. This is not a general web search: it covers these public sources only. Turn a source on and set the tool to On or Ask.";

/** A source's glyph and its colour: a theme palette token, set in SearchSourcesBlock.css. */
interface SourceIcon {
  icon: FluentIcon;
  tone: string;
}

/** The glyph of each search source, by its id. A source not listed here gets the search glyph. */
const SOURCE_ICONS: Record<string, SourceIcon> = {
  wikipedia: { icon: BookRegular, tone: "blue" },
  hackernews: { icon: NewsRegular, tone: "gold" },
  stackoverflow: { icon: CodeRegular, tone: "teal" },
  npm: { icon: BoxRegular, tone: "magenta" },
  crates: { icon: CubeRegular, tone: "forest" },
  duckduckgo: { icon: GlobeSearchRegular, tone: "cranberry" },
};

const FALLBACK_ICON: SourceIcon = { icon: SearchRegular, tone: "neutral" };

/** The icon of a source row, coloured by its tone. */
function sourceIcon(spec: SourceIcon): ReactElement {
  const Icon = spec.icon;
  return (
    <span className={`search-sources__icon search-sources__icon--${spec.tone}`}>
      <Icon />
    </span>
  );
}

/**
 * The search sources of `web_search`, as rows under the tool: the intro, then one row per source with its switch.
 * The intro and each source's info icon say what the source covers and where the query goes. Each row has its own
 * glyph; the rows sit in the tool's nested group, so their text lines up with the tool rows' titles.
 */
export function SearchSourcesBlock() {
  const sources = useToolStore((s) => s.searchSources);
  const enabled = useToolStore((s) => s.enabledSearchSources);
  const setSourceEnabled = useToolStore((s) => s.setSourceEnabled);

  return (
    <>
      <SettingsRowCard title="Search sources" help={INTRO_HELP} icon={sourceIcon(FALLBACK_ICON)} />
      {sources.length === 0 && (
        <SettingsRowCard
          title="No search sources are available in this build."
          icon={sourceIcon(FALLBACK_ICON)}
        />
      )}
      {sources.map((source) => (
        <SettingsRowCard
          key={source.id}
          title={source.label}
          help={`${source.description} Queries go to ${source.host}.`}
          icon={sourceIcon(SOURCE_ICONS[source.id] ?? FALLBACK_ICON)}
        >
          <Switch
            aria-label={source.label}
            checked={enabled.includes(source.id)}
            onChange={(_, data) => void setSourceEnabled(source.id, data.checked)}
          />
        </SettingsRowCard>
      ))}
    </>
  );
}
