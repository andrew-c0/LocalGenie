import { Switch } from "@fluentui/react-components";
import { useToolStore } from "../../../../stores/toolStore";
import { Flex } from "../../../ui/Flex/Flex";
import { InfoTooltip } from "../../../ui/InfoTooltip/InfoTooltip";
import { BodyStrong, Meta, Secondary } from "../../../ui/Typography/Typography";
import "./SearchSourcesBlock.css";

/** The one visible line of the intro. The rest is in its info icon. */
const INTRO_LINE = "Sends your query to the hosts of the sources you turn on.";
const INTRO_DETAIL =
  "A search sends your query to the hosts of the sources you turn on. This is not a general web search: it covers these public sources only. Turn a source on and set the tool to On or Request approval.";

/**
 * The search sources of `web_search`: one row per source with its switch, the host it contacts on the right,
 * and an info icon with what the source covers.
 */
export function SearchSourcesBlock() {
  const sources = useToolStore((s) => s.searchSources);
  const enabled = useToolStore((s) => s.enabledSearchSources);
  const setSourceEnabled = useToolStore((s) => s.setSourceEnabled);

  return (
    <Flex direction="column" gap="s">
      <BodyStrong>Search sources</BodyStrong>
      <Flex align="center" gap="xs">
        <Secondary className="flex-grow search-sources__line">{INTRO_LINE}</Secondary>
        <InfoTooltip label="About search sources" help={INTRO_DETAIL} />
      </Flex>
      {sources.length === 0 && <Meta>No search sources are available in this build.</Meta>}
      {sources.map((source) => (
        <Flex key={source.id} align="center" gap="s" className="search-sources__row">
          <Switch
            label={source.label}
            checked={enabled.includes(source.id)}
            onChange={(_, data) => void setSourceEnabled(source.id, data.checked)}
          />
          <Meta className="flex-grow search-sources__host">{source.host}</Meta>
          <InfoTooltip label={`About ${source.label}`} help={source.description} />
        </Flex>
      ))}
    </Flex>
  );
}
