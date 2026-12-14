import {
  AppsListRegular,
  CubeRegular,
  DatabaseRegular,
  DesktopRegular,
  InfoRegular,
} from "@fluentui/react-icons";
import type { AsyncData, LoadStatus } from "../../../hooks/useAsyncData";
import { useModelStore } from "../../../stores/modelStore";
import { useRuntimeStore } from "../../../stores/runtimeStore";
import type { AppInfo } from "../../../types";
import { dataTileSub, installedRuntimesTile, processorTile } from "../../../utils/aboutSummary";
import { formatBytes } from "../../../utils/format";
import type { StorageView } from "../../../utils/storageUsage";
import { AboutTile } from "./AboutTile/AboutTile";
import "./AboutSummaryTiles.css";

interface AboutSummaryTilesProps {
  details: AsyncData<AppInfo>;
  storage: AsyncData<StorageView>;
}

/**
 * The row of summary tiles at the top of About: the app version, the data on disk, the installed runtimes, the
 * installed memory and the processor. Each reads its own data, so each shows its own skeleton, error and retry.
 */
export function AboutSummaryTiles({ details, storage }: AboutSummaryTilesProps) {
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const readError = useRuntimeStore((s) => s.readError);
  const cliInstalled = useModelStore((s) => s.cliInstalled);
  const chipset = useModelStore((s) => s.chipset);

  const info = details.data;
  const runtimeStatus: LoadStatus = runtimes ? "ready" : readError ? "error" : "loading";
  const runtimeTile = runtimes ? installedRuntimesTile(runtimes) : null;
  const processor = info
    ? processorTile({ chipset, arch: info.platform.arch, cliInstalled })
    : null;

  return (
    <div className="about-summary-tiles">
      <AboutTile
        label="App version"
        icon={<InfoRegular />}
        status={details.status}
        error={details.error}
        value={info?.versions.version ?? null}
        sub={info ? `Tauri ${info.versions.tauriVersion}` : undefined}
        subject="the app details"
        onRetry={details.retry}
      />
      <AboutTile
        label="Data on disk"
        icon={<DatabaseRegular />}
        status={storage.status}
        error={storage.error}
        value={storage.data?.total ?? null}
        sub={storage.data ? dataTileSub(storage.data) : undefined}
        subject="LocalGenie storage"
        onRetry={storage.retry}
      />
      <AboutTile
        label="Installed runtimes"
        icon={<AppsListRegular />}
        status={runtimeStatus}
        error={readError}
        value={runtimeTile?.value ?? null}
        sub={runtimeTile?.sub}
        subject="the runtime list"
        onRetry={() => void useRuntimeStore.getState().refresh()}
      />
      <AboutTile
        label="Installed RAM"
        icon={<DesktopRegular />}
        status={details.status}
        error={details.error}
        value={info ? formatBytes(info.platform.totalMemoryBytes) : null}
        sub={info ? "Physical memory" : undefined}
        subject="the app details"
        onRetry={details.retry}
      />
      <AboutTile
        label="Processor"
        icon={<CubeRegular />}
        status={details.status}
        error={details.error}
        value={processor?.value ?? null}
        sub={processor?.sub}
        subject="the app details"
        onRetry={details.retry}
      />
    </div>
  );
}
