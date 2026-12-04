import type { ReactElement } from "react";
import AppSettings from "../../components/AppSettings/AppSettings";
import ModelSettings from "../../components/ModelSettings/ModelSettings";
import AboutSettings from "../../components/settings/AboutSettings/AboutSettings";
import RuntimesCard from "../../components/settings/RuntimesCard/RuntimesCard";
import ServerLogsCard from "../../components/settings/ServerLogsCard/ServerLogsCard";
import ToolsSettings from "../../components/settings/ToolsSettings/ToolsSettings";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { Meta } from "../../components/ui/Typography/Typography";
import { routeById } from "../../navigation/routeUtils";
import "./SettingsSectionPage.css";

/** The sub-pages of Settings, by route id. Each route in `Navigation.tsx` names one of them. */
export type SettingsRouteId =
  | "settings-app"
  | "settings-runtimes"
  | "settings-inference"
  | "settings-tools"
  | "settings-logs"
  | "settings-about";

const PANELS: Record<SettingsRouteId, ReactElement> = {
  "settings-app": <AppSettings />,
  "settings-runtimes": <RuntimesCard />,
  "settings-inference": <ModelSettings />,
  "settings-tools": <ToolsSettings />,
  "settings-logs": <ServerLogsCard />,
  "settings-about": <AboutSettings />,
};

/** The pages whose saved preferences apply on the next server start. Only these show the footer. */
const APPLIES_ON_RESTART: SettingsRouteId[] = ["settings-app", "settings-inference"];

/** One Settings sub-page: its title and one-line subtitle (the route's description), its panel and the footer hint. */
export default function SettingsSectionPage({ routeId }: { routeId: SettingsRouteId }) {
  const route = routeById(routeId);

  return (
    <div className="settings-section__page">
      <div className="settings-section__inner">
        <PageHeader title={route?.title} subtitle={route?.description} />

        {PANELS[routeId]}

        {APPLIES_ON_RESTART.includes(routeId) && (
          <Meta>
            Preferences are stored locally and applied on the next server start where applicable.
          </Meta>
        )}
      </div>
    </div>
  );
}
