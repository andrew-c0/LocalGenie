import { SearchBox } from "@fluentui/react-components";
import { type ReactNode, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSystemMemory } from "../../../hooks/useSystemMemory";
import { humanLabel } from "../../../utils/aihub";
import { aihubRowData } from "../../../utils/modelListRow";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { Flex } from "../../ui/Flex/Flex";
import { ModelListRow } from "../../ui/ModelListRow/ModelListRow";
import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonRows } from "../../ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { useAihubCatalog } from "./useAihubCatalog";
import "./AihubBrowser.css";

const ALL_DOMAINS = "all";

/**
 * Qualcomm AI Hub tab: the catalog as a column of model rows, with a name search and a domain filter on the
 * same toolbar as the Hugging Face page. Each row opens the model's detail page, where the assets are downloaded.
 */
export function AihubBrowser() {
  const { entries, status, error, retry } = useAihubCatalog();
  const navigate = useNavigate();
  // Read once here for every row; each row's RAM fit is derived from it.
  const systemMemory = useSystemMemory();
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState(ALL_DOMAINS);

  const domainOptions = useMemo(() => {
    const domains = [...new Set((entries ?? []).map((e) => e.domain).filter(Boolean))].sort();
    return [
      { value: ALL_DOMAINS, label: "All domains" },
      ...domains.map((d) => ({ value: d, label: humanLabel(d) })),
    ];
  }, [entries]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (entries ?? []).filter(
      (e) =>
        (domain === ALL_DOMAINS || e.domain === domain) &&
        (!q || e.displayName.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)),
    );
  }, [entries, query, domain]);

  /** The results area: a skeleton while loading, the retry for a failed load, a text, or the rows. */
  const resultsView = (): ReactNode => {
    if (status === "error") {
      return <RetryBlock error={error} subject={SERVICE_NAMES.aihub} onRetry={retry} />;
    }
    if (entries === null) return <SkeletonRows count={8} variant="row" />;
    if (entries.length === 0) {
      return <StateBlock icon="📦" message="No QAIRT models in the Qualcomm AI Hub catalog." />;
    }
    if (visible.length === 0) {
      return <StateBlock icon="🔍" message={`No models match "${query.trim()}".`} />;
    }
    return (
      <Flex direction="column" gap="s">
        {visible.map((entry) => (
          <ModelListRow
            key={entry.id}
            model={aihubRowData(entry, systemMemory)}
            onOpen={() => navigate(`/models/aihub/${encodeURIComponent(entry.id)}`)}
          />
        ))}
      </Flex>
    );
  };

  return (
    <Flex direction="column" gap="m">
      <div className="aihub-browser__toolbar">
        <SearchBox
          className="aihub-browser__search"
          placeholder="Filter Qualcomm AI Hub models by name"
          aria-label="Filter Qualcomm AI Hub models by name"
          value={query}
          onChange={(_, data) => setQuery(data.value)}
        />
        <div className="aihub-browser__domain">
          <OptionDropdown
            ariaLabel="Model domain"
            options={domainOptions}
            value={domain}
            onChange={setDomain}
          />
        </div>
      </div>

      {resultsView()}
    </Flex>
  );
}
