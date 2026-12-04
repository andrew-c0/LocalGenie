import { Badge, Card } from "@fluentui/react-components";
import { runtimeRoleOf } from "../../../utils/runtimeRoles";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { StatusBadge } from "../../ui/StatusBadge/StatusBadge";
import { Body, CardTitle, Secondary } from "../../ui/Typography/Typography";
import { RuntimeInstallState } from "./RuntimeInstallState";
import { RuntimeLatestRelease } from "./RuntimeLatestRelease";
import { useRuntimeInstall } from "./useRuntimeInstall";

interface RuntimeInstallCardProps {
  runtimeId: string;
}

/**
 * One engine on the setup's engines step. It leads with the role and what the engine runs, marks whether the next
 * step needs it, and shows the product name and version as small text. Not installed, it offers the install, which
 * runs in the Downloads drawer like Settings > Runtimes' install does.
 */
export function RuntimeInstallCard({ runtimeId }: RuntimeInstallCardProps) {
  const install = useRuntimeInstall(runtimeId);
  const { runtime } = install;
  const role = runtimeRoleOf(runtimeId);

  if (runtime === null) {
    if (install.readError) {
      return (
        <RetryBlock
          compact
          error={install.readError}
          subject="the runtime list"
          onRetry={install.reloadRuntimes}
        />
      );
    }
    return <StateBlock message="Reading the engines…" />;
  }

  const productLine = install.installed
    ? `${runtime.displayName} · version ${runtime.installedVersion}`
    : runtime.displayName;

  return (
    <Card>
      <Flex direction="column" gap="s">
        <Flex align="center" gap="s" wrap>
          <CardTitle>{role?.role ?? runtime.displayName}</CardTitle>
          {install.installed ? (
            <StatusBadge tone="green">Installed</StatusBadge>
          ) : (
            <StatusBadge>Not installed</StatusBadge>
          )}
          <Badge appearance="outline" size="small" color={role?.required ? "brand" : "subtle"}>
            {role?.required ? "Required for the next step" : "Optional"}
          </Badge>
        </Flex>
        {role && <Body>{role.runs}</Body>}
        <Secondary>{productLine}</Secondary>
        {!install.installed && (
          <>
            <RuntimeLatestRelease
              check={install.latestCheck}
              latestVersion={install.latestVersion}
              onRetry={install.recheckLatest}
            />
            <RuntimeInstallState
              entry={install.entry}
              installing={install.installing}
              onInstall={install.install}
            />
          </>
        )}
      </Flex>
    </Card>
  );
}
