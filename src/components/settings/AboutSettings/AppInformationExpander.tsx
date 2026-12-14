import { InfoRegular } from "@fluentui/react-icons";
import type { AsyncData } from "../../../hooks/useAsyncData";
import type { AppInfo } from "../../../types";
import { ABOUT_NOTE } from "../../../utils/aboutInfo";
import { appInfoRows, rowsToText } from "../../../utils/aboutSummary";
import { CopyTextButton } from "../../ui/CopyTextButton/CopyTextButton";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { SkeletonLines } from "../../ui/Skeletons/SkeletonLines";
import { Body } from "../../ui/Typography/Typography";

interface AppInformationExpanderProps {
  details: AsyncData<AppInfo>;
}

/** The app's facts: name, versions, operating system, architecture and build. Copy puts them on the clipboard. */
export default function AppInformationExpander({ details }: AppInformationExpanderProps) {
  const rows = details.data ? appInfoRows(details.data, import.meta.env.MODE) : null;

  return (
    <SettingsExpander
      title="App information"
      description={ABOUT_NOTE}
      icon={<InfoRegular />}
      control={<CopyTextButton text={rows ? rowsToText(rows) : null} />}
    >
      {details.status === "loading" && (
        <div>
          <SkeletonLines lines={4} />
        </div>
      )}
      {details.status === "error" && (
        <div>
          <RetryBlock
            compact
            error={details.error}
            subject="the app details"
            onRetry={details.retry}
          />
        </div>
      )}
      {rows?.map((row) => (
        <SettingsRowCard key={row.label} title={row.label}>
          <Body>{row.value}</Body>
        </SettingsRowCard>
      ))}
    </SettingsExpander>
  );
}
