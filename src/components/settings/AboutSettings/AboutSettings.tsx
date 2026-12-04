import { Button, Card } from "@fluentui/react-components";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAppInfo } from "../../../hooks/useAppInfo";
import { routeById } from "../../../navigation/routeUtils";
import { useAppUpdateStore } from "../../../stores/appUpdateStore";
import { useRuntimeStore } from "../../../stores/runtimeStore";
import {
  ABOUT_NOTE,
  appSummaryLines,
  LICENCE_TEXT,
  runtimeSources,
  SOURCE_URL,
} from "../../../utils/aboutInfo";
import { ExternalLink } from "../../ui/ExternalLink/ExternalLink";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonLines } from "../../ui/Skeletons/SkeletonLines";
import { Body, CardTitle, Meta } from "../../ui/Typography/Typography";

const APP_SETTINGS_PATH = routeById("settings-app")?.path ?? "/settings/app";

/**
 * Settings > About: two compact cards. The app card has the note, the versions and the platform, and one line when
 * an update is out (it is installed under Application & Runtime). The runtimes card lists each runtime with its
 * installed version and source, then the licence.
 */
export default function AboutSettings() {
  const info = useAppInfo();
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const readError = useRuntimeStore((s) => s.readError);
  const update = useAppUpdateStore((s) => s.update);
  const navigate = useNavigate();
  const summaryLines = appSummaryLines(info, import.meta.env.MODE);

  // The runtime list is loaded at startup; read it here only when the store is still empty.
  useEffect(() => {
    if (useRuntimeStore.getState().runtimes === null) void useRuntimeStore.getState().refresh();
  }, []);

  return (
    <Flex direction="column" gap="m">
      <Card size="small">
        <Flex direction="column" gap="xs">
          <CardTitle>LocalGenie</CardTitle>
          <Body>{ABOUT_NOTE}</Body>
          {summaryLines.map((line) => (
            <Meta key={line}>{line}</Meta>
          ))}
          {update && (
            <Flex align="center" gap="s" wrap>
              <Meta>Version {update.version} is available.</Meta>
              <Button appearance="subtle" onClick={() => navigate(APP_SETTINGS_PATH)}>
                Open Application &amp; Runtime
              </Button>
            </Flex>
          )}
        </Flex>
      </Card>

      <Card size="small">
        <Flex direction="column" gap="xs">
          <CardTitle>Runtimes and licence</CardTitle>
          {runtimes === null && readError && (
            <RetryBlock
              compact
              error={readError}
              subject="the runtime list"
              onRetry={() => void useRuntimeStore.getState().refresh()}
            />
          )}
          {runtimes === null && !readError && <SkeletonLines lines={3} />}
          {runtimeSources(runtimes).map((runtime) => (
            <Flex key={runtime.id} align="center" gap="s" wrap>
              <Body>{runtime.name}</Body>
              <Meta>{runtime.version}</Meta>
              <ExternalLink url={runtime.url}>Source code</ExternalLink>
            </Flex>
          ))}
          <Meta>
            {LICENCE_TEXT} <ExternalLink url={SOURCE_URL}>LocalGenie source code</ExternalLink>
          </Meta>
        </Flex>
      </Card>
    </Flex>
  );
}
