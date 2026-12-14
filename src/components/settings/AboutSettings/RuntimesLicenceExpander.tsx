import { AppsListRegular } from "@fluentui/react-icons";
import { useRuntimeStore } from "../../../stores/runtimeStore";
import { LICENCE_TEXT, runtimeSources, SOURCE_URL } from "../../../utils/aboutInfo";
import { type AboutRow, rowsToText, runtimeCopyRows } from "../../../utils/aboutSummary";
import { CopyTextButton } from "../../ui/CopyTextButton/CopyTextButton";
import { ExternalLink } from "../../ui/ExternalLink/ExternalLink";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { SkeletonLines } from "../../ui/Skeletons/SkeletonLines";
import { Meta } from "../../ui/Typography/Typography";

/**
 * The runtimes LocalGenie uses, each with its installed version and source page, then the licence. Copy puts
 * the same lines on the clipboard. The runtime list comes from the shared store, so a failed read shows a retry.
 */
export default function RuntimesLicenceExpander() {
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const readError = useRuntimeStore((s) => s.readError);
  const sources = runtimeSources(runtimes);
  const copyRows: AboutRow[] | null =
    runtimes === null
      ? null
      : [...runtimeCopyRows(sources), { label: "Licence", value: LICENCE_TEXT }];

  return (
    <SettingsExpander
      title="Runtimes and licence"
      description="The runtimes LocalGenie installs and runs, and the licence of this app"
      icon={<AppsListRegular />}
      control={<CopyTextButton text={copyRows ? rowsToText(copyRows) : null} />}
    >
      {runtimes === null && readError && (
        <div>
          <RetryBlock
            compact
            error={readError}
            subject="the runtime list"
            onRetry={() => void useRuntimeStore.getState().refresh()}
          />
        </div>
      )}
      {runtimes === null && !readError && (
        <div>
          <SkeletonLines lines={3} />
        </div>
      )}
      {sources.map((runtime) => (
        <SettingsRowCard key={runtime.id} title={runtime.name}>
          <Flex align="center" gap="s" wrap>
            <Meta>{runtime.version}</Meta>
            <ExternalLink url={runtime.url}>Source code</ExternalLink>
          </Flex>
        </SettingsRowCard>
      ))}
      <SettingsRowCard title="Licence" description={LICENCE_TEXT}>
        <ExternalLink url={SOURCE_URL}>LocalGenie source code</ExternalLink>
      </SettingsRowCard>
    </SettingsExpander>
  );
}
