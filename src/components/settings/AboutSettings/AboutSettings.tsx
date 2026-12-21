import { Button } from "@fluentui/react-components";
import { ArrowDownloadRegular } from "@fluentui/react-icons";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDetails } from "../../../hooks/useAppDetails";
import { routeById } from "../../../navigation/routeUtils";
import { useAppUpdateStore } from "../../../stores/appUpdateStore";
import { useRuntimeStore } from "../../../stores/runtimeStore";
import { updateActions } from "../../../utils/distribution";
import { Flex } from "../../ui/Flex/Flex";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { SettingsSection } from "../../ui/SettingsSection/SettingsSection";
import { AboutSummaryTiles } from "../AboutSummaryTiles/AboutSummaryTiles";
import StorageGroup from "../StorageGroup/StorageGroup";
import { useStorageView } from "../StorageGroup/useStorageView";
import AppInformationExpander from "./AppInformationExpander";
import RuntimesLicenceExpander from "./RuntimesLicenceExpander";

const APP_SETTINGS_PATH = routeById("settings-app")?.path ?? "/settings/app";

/**
 * Settings > About: a row of summary tiles, then the app and runtime details (each with a Copy button), then the
 * Data section. The "Version X is available" row links to Application & Runtime, where the update is installed.
 */
export default function AboutSettings() {
  const details = useAppDetails();
  const storage = useStorageView();
  const update = useAppUpdateStore((s) => s.update);
  const channel = useAppUpdateStore((s) => s.channel);
  const offersStore = updateActions(channel).openStore;
  const navigate = useNavigate();

  // The runtime list is loaded at startup; read it here only when the store is still empty.
  useEffect(() => {
    if (useRuntimeStore.getState().runtimes === null) void useRuntimeStore.getState().refresh();
  }, []);

  return (
    <Flex direction="column" gap="xl">
      <AboutSummaryTiles details={details} storage={storage} />

      {update && (
        <SettingsRowCard
          title={
            offersStore ? "A new version is available" : `Version ${update.version} is available`
          }
          description={
            offersStore
              ? "Get it from the Microsoft Store under Application & Runtime."
              : "Install it under Application & Runtime."
          }
          icon={<ArrowDownloadRegular />}
        >
          <Button appearance="primary" onClick={() => navigate(APP_SETTINGS_PATH)}>
            Open Application &amp; Runtime
          </Button>
        </SettingsRowCard>
      )}

      <SettingsSection title="App and runtimes">
        <AppInformationExpander details={details} />
        <RuntimesLicenceExpander />
      </SettingsSection>

      <StorageGroup storage={storage} />
    </Flex>
  );
}
