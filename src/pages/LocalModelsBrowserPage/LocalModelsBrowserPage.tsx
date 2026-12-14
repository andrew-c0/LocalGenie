import { Button, SearchBox } from "@fluentui/react-components";
import { MoreHorizontalRegular, SearchRegular } from "@fluentui/react-icons";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ActiveDownloadRow } from "../../components/models/ActiveDownloadRow/ActiveDownloadRow";
import { InstalledModelRow } from "../../components/models/InstalledModelRow";
import { ChipRow } from "../../components/ui/ChipRow/ChipRow";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog/ConfirmDialog";
import { ErrorBanner } from "../../components/ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../components/ui/Flex/Flex";
import { ItemRowMenu } from "../../components/ui/ItemRowMenu/ItemRowMenu";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { SettingsRowCard } from "../../components/ui/SettingsRowCard/SettingsRowCard";
import { StateBlock } from "../../components/ui/StateBlock/StateBlock";
import { useCliLock } from "../../hooks/useCliLock";
import { routeById } from "../../navigation/routeUtils";
import { isDownloadActive, useDownloadStore } from "../../stores/downloadStore";
import { useModelStore } from "../../stores/modelStore";
import { hubSearchUrlOf } from "../../utils/hubSearchLink";
import { FAMILY_ALL, familyFilterOptions, matchesFamily } from "../../utils/modelFamily";
import { isLoadedModel } from "../../utils/modelListRow";
import { CLEAN_CACHE_COPY, removeInstalledCopy } from "../../utils/modelRemoval";
import { useInstalledModelActions } from "./useInstalledModelActions";
import "./LocalModelsBrowserPage.css";

/** The confirmation the page is asking for: removing one model, or cleaning the whole cache. */
type PendingConfirm = { kind: "remove"; name: string } | { kind: "clean" };

const SUBTITLE = "Models installed on this device, ready to load into the GenieX server.";
const HUB_FALLBACK_PATH = "/models/huggingface";

/**
 * Installed models (`/models/local`): the GenieX library with a name filter and family chips. A filter with
 * text offers a row that searches Hugging Face for it. Each row opens its own detail page.
 */
export default function LocalModelsBrowserPage() {
  const models = useModelStore((s) => s.models);
  const loadedNames = useModelStore((s) => s.serverStatus.models);
  const setSelectorOpen = useModelStore((s) => s.setSelectorOpen);
  const downloads = useDownloadStore((s) => s.downloads);
  const activeDownloads = useMemo(
    () => downloads.filter((d) => isDownloadActive(d.status)),
    [downloads],
  );
  const activeIds = useMemo(() => new Set(activeDownloads.map((d) => d.id)), [activeDownloads]);
  /** Clean Cache and Remove need the GenieX CLI. Its reason is the tooltip while the CLI is missing. */
  const cliLock = useCliLock();
  const navigate = useNavigate();
  const { downloadedMeta, error, removeModel, cleanCache } = useInstalledModelActions();

  const [query, setQuery] = useState("");
  /** The family chip picked, or FAMILY_ALL. */
  const [tab, setTab] = useState<string>(FAMILY_ALL);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  /** Family chips for the installed models; the active family falls back to All when it disappears. */
  const familyOptions = useMemo(() => familyFilterOptions(models.map((m) => m.name)), [models]);
  const activeFamily = familyOptions.some(([id]) => id === tab) ? tab : FAMILY_ALL;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter(
      (m) => (!q || m.name.toLowerCase().includes(q)) && matchesFamily(m.name, activeFamily),
    );
  }, [models, query, activeFamily]);

  const hubSearchUrl = hubSearchUrlOf(
    routeById("models-huggingface")?.path ?? HUB_FALLBACK_PATH,
    query,
  );

  const closeConfirm = () => setConfirm(null);

  const dialog =
    confirm?.kind === "remove"
      ? removeInstalledCopy(confirm.name)
      : confirm?.kind === "clean"
        ? CLEAN_CACHE_COPY
        : null;

  return (
    <div className="local-models-browser-page__page">
      <div className="local-models-browser-page__inner">
        <PageHeader
          title="Installed models"
          subtitle={SUBTITLE}
          actions={
            <ItemRowMenu
              name="installed models"
              trigger={
                <Button
                  appearance="secondary"
                  icon={<MoreHorizontalRegular />}
                  aria-label="More actions for installed models"
                />
              }
              items={[
                {
                  label: "Clean cache",
                  onClick: () => setConfirm({ kind: "clean" }),
                  disabled: cliLock !== null,
                  disabledReason: cliLock,
                },
              ]}
            />
          }
        />

        {error && <ErrorBanner message={error} />}

        <div className="local-models-browser-page__toolbar">
          <SearchBox
            className="local-models-browser-page__search"
            placeholder="Filter installed models by name"
            aria-label="Filter installed models by name"
            value={query}
            onChange={(_, data) => setQuery(data.value)}
          />
        </div>

        {familyOptions.length > 2 && (
          <ChipRow
            options={familyOptions}
            value={activeFamily}
            onChange={setTab}
            ariaLabel="Model family"
          />
        )}

        {activeDownloads.length > 0 && (
          <Flex direction="column" gap="xs">
            {activeDownloads.map((d) => (
              <ActiveDownloadRow key={d.id} download={d} />
            ))}
          </Flex>
        )}

        {models.length === 0 ? (
          <StateBlock icon="📦" message="No models are installed on this device." />
        ) : (
          <Flex direction="column" gap="s">
            {visible.map((m) => (
              <InstalledModelRow
                key={m.name}
                model={m}
                stored={downloadedMeta.get(m.name)}
                isLoaded={isLoadedModel(loadedNames, m.name)}
                isDownloading={activeIds.has(m.name)}
                onOpenSelector={() => setSelectorOpen(true)}
                onRemove={(name) => setConfirm({ kind: "remove", name })}
                onDetails={(name) => navigate(`/models/local/${encodeURIComponent(name)}`)}
              />
            ))}
            {hubSearchUrl && (
              <SettingsRowCard
                title={`Search Hugging Face for “${query.trim()}”`}
                description="Find models that are not installed yet."
                icon={<SearchRegular />}
              >
                <Button appearance="secondary" onClick={() => navigate(hubSearchUrl)}>
                  Search Hugging Face
                </Button>
              </SettingsRowCard>
            )}
            {visible.length === 0 && !hubSearchUrl && (
              <StateBlock icon="🔍" message="No installed model matches this family." />
            )}
          </Flex>
        )}

        {confirm && dialog && (
          <ConfirmDialog
            title={dialog.title}
            message={dialog.body}
            confirmLabel={confirm.kind === "clean" ? "Clean cache" : "Remove"}
            onConfirm={() => {
              const action = confirm.kind === "clean" ? cleanCache() : removeModel(confirm.name);
              void action.finally(closeConfirm);
            }}
            onCancel={closeConfirm}
          />
        )}
      </div>
    </div>
  );
}
