import { Button } from "@fluentui/react-components";
import { openExternal } from "../../../../services/system";
import type { RuntimeUpdateInfo } from "../../../../types";
import { latestReleaseText } from "../../../../utils/runtimeRows";
import type { RuntimeDetail } from "../../../../utils/runtimeVersionDetails";
import { SettingsRowCard } from "../../../ui/SettingsRowCard/SettingsRowCard";
import { SkeletonBlock } from "../../../ui/Skeletons/SkeletonBlock";

interface RuntimeFactRowsProps {
  /** What the runtime runs, one line. Absent for a runtime the app does not know. */
  runs: string | undefined;
  /** The project the runtime comes from. */
  repo: string;
  /** Undefined when the latest release is not known. */
  update: RuntimeUpdateInfo | undefined;
  /** The latest release is being checked: a skeleton bar stands in for the version. */
  checking: boolean;
  /** Extra label and value rows, for example the llama.cpp and QAIRT versions of the GenieX CLI. */
  details: RuntimeDetail[];
}

/** The read-only rows of an opened runtime: what it runs, its latest release, its source and its details. */
export function RuntimeFactRows({ runs, repo, update, checking, details }: RuntimeFactRowsProps) {
  const releaseUrl = update?.releaseUrl;

  return (
    <>
      {runs && <SettingsRowCard title="What it runs" description={runs} />}
      <SettingsRowCard
        title="Latest release"
        description={checking ? undefined : latestReleaseText(update?.latestVersion)}
      >
        {checking && (
          <div className="runtime-card__latest-skeleton">
            <SkeletonBlock height={12} />
          </div>
        )}
        {!checking && releaseUrl && (
          <Button
            appearance="secondary"
            onClick={() => openExternal(releaseUrl).catch((err) => console.error(err))}
          >
            Release notes
          </Button>
        )}
      </SettingsRowCard>
      <SettingsRowCard title="Source" description={repo} />
      {details.map((detail) => (
        <SettingsRowCard key={detail.label} title={detail.label} description={detail.value} />
      ))}
    </>
  );
}
