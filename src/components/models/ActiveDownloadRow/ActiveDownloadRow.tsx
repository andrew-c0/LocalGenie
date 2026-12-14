import type { DownloadItem } from "../../../stores/downloadStore";
import { progressFractionOf } from "../../../stores/downloadStore";
import { ProgressBar } from "../../ui/ProgressBar/ProgressBar";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import "./ActiveDownloadRow.css";

/** One download in progress as a compact row: its name, its status line and a progress bar. */
export function ActiveDownloadRow({ download }: { download: DownloadItem }) {
  const fraction = progressFractionOf(download);
  return (
    <SettingsRowCard
      title={download.label}
      description={download.importingProgress ?? download.status}
    >
      <div className="active-download-row__bar">
        <ProgressBar
          label={`Downloading ${download.label}`}
          value={fraction === null ? null : fraction * 100}
        />
      </div>
    </SettingsRowCard>
  );
}
