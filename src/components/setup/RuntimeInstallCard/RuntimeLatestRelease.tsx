import type { UpdateCheck } from "../../../stores/runtimeStore";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonLines } from "../../ui/Skeletons/SkeletonLines";
import { Meta } from "../../ui/Typography/Typography";

interface RuntimeLatestReleaseProps {
  check: UpdateCheck;
  /** The latest release's version, once known. */
  latestVersion: string | null;
  onRetry: () => void;
}

/** The latest release line: a skeleton while GitHub is asked, a retry when that failed, else the version. */
export function RuntimeLatestRelease({ check, latestVersion, onRetry }: RuntimeLatestReleaseProps) {
  if (check.status === "checking") return <SkeletonLines lines={1} />;
  if (check.status === "failed") {
    return (
      <RetryBlock
        compact
        error={check.error}
        subject={SERVICE_NAMES.github}
        lead="Could not check the latest release."
        onRetry={onRetry}
      />
    );
  }
  return latestVersion ? <Meta>Latest release: {latestVersion}</Meta> : null;
}
