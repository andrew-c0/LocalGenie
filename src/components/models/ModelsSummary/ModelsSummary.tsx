import {
  ArrowDownloadRegular,
  HardDriveRegular,
  PlugConnectedRegular,
} from "@fluentui/react-icons";
import type { ModelsSummaryLines } from "../../../utils/modelsSummary";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import "./ModelsSummary.css";

/**
 * What the Models landing is checked for: the installed models and their disk use, the model the server has
 * loaded, and the downloads in progress. Three tiles side by side, each with its value as the description.
 */
export function ModelsSummary({ lines }: { lines: ModelsSummaryLines }) {
  return (
    <div className="models-summary">
      <SettingsRowCard
        title="Installed"
        description={lines.installed}
        icon={<HardDriveRegular />}
      />
      <SettingsRowCard title="Loaded" description={lines.loaded} icon={<PlugConnectedRegular />} />
      <SettingsRowCard
        title="Downloading"
        description={lines.downloads}
        icon={<ArrowDownloadRegular />}
      />
    </div>
  );
}
