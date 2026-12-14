import type { ReactElement } from "react";
import AppSettings from "../../components/AppSettings/AppSettings";
import PerModelPage from "../../components/ModelSettings/PerModelPage";
import AllModelsSettings from "../../components/ModelSettings/sections/AllModelsSettings";
import DispatchSettings from "../../components/ModelSettings/sections/DispatchSettings";
import AboutSettings from "../../components/settings/AboutSettings/AboutSettings";
import RuntimesCard from "../../components/settings/RuntimesCard/RuntimesCard";
import ServerLogsCard from "../../components/settings/ServerLogsCard/ServerLogsCard";
import { ToolScopeSwitch } from "../../components/settings/ToolsSettings/ToolScopeSwitch/ToolScopeSwitch";
import ToolsSettings from "../../components/settings/ToolsSettings/ToolsSettings";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { Meta } from "../../components/ui/Typography/Typography";
import { routeById } from "../../navigation/routeUtils";
import "./SettingsSectionPage.css";

/** The sub-pages of Settings, by route id. Each route in `Navigation.tsx` names one of them. */
export type SettingsRouteId =
  | "settings-app"
  | "settings-runtimes"
  | "settings-inference-all"
  | "settings-inference-per-model"
  | "settings-inference-dispatch"
  | "settings-tools"
  | "settings-logs"
  | "settings-about";

const PANELS: Record<SettingsRouteId, ReactElement> = {
  "settings-app": <AppSettings />,
  "settings-runtimes": <RuntimesCard />,
  "settings-inference-all": <AllModelsSettings />,
  "settings-inference-per-model": <PerModelPage />,
  "settings-inference-dispatch": <DispatchSettings />,
  "settings-tools": <ToolsSettings />,
  "settings-logs": <ServerLogsCard />,
  "settings-about": <AboutSettings />,
};

/** The controls shown in the header's action area, on the right of the title, for the pages that have them. */
const HEADER_ACTIONS: Partial<Record<SettingsRouteId, ReactElement>> = {
  "settings-tools": <ToolScopeSwitch />,
};

/** The pages whose saved preferences apply on the next server start. Only these show the hint, at the top. */
const APPLIES_ON_RESTART: SettingsRouteId[] = [
  "settings-app",
  "settings-inference-all",
  "settings-inference-per-model",
  "settings-inference-dispatch",
];

/** One Settings sub-page: its title and one-line subtitle (the route's description), the hint about restarts, and its panel. */
export default function SettingsSectionPage({ routeId }: { routeId: SettingsRouteId }) {
  const route = routeById(routeId);

  return (
    <div className="settings-section__page">
      <div className="settings-section__inner">
        <PageHeader
          title={route?.title}
          subtitle={route?.description}
          actions={HEADER_ACTIONS[routeId]}
        />

        {APPLIES_ON_RESTART.includes(routeId) && (
          <Meta>
            Preferences are stored locally and applied on the next server start where applicable.
          </Meta>
        )}

        {PANELS[routeId]}
      </div>
    </div>
  );
}
