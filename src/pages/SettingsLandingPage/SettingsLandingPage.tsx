import { ReportProblemButton } from "../../components/settings/ReportProblemButton/ReportProblemButton";
import { SectionLanding } from "../../components/ui/SectionLanding/SectionLanding";
import { routeById } from "../../navigation/routeUtils";
import { useRuntimeStore } from "../../stores/runtimeStore";
import { runtimesWarningOf } from "../../utils/runtimeWarning";

const RUNTIMES_ROUTE_ID = "settings-runtimes";

/**
 * Settings landing: the title with the "Report a problem" action on its right, then one row per section.
 * The Runtimes row carries the warning.
 */
export default function SettingsLandingPage() {
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const updatesById = useRuntimeStore((s) => s.updatesById);
  const runtimesWarning = runtimesWarningOf(runtimes, updatesById);

  return (
    <SectionLanding
      sectionId="settings"
      title="Settings"
      subtitle={routeById("settings")?.description ?? ""}
      actions={<ReportProblemButton />}
      facts={runtimesWarning ? { [RUNTIMES_ROUTE_ID]: runtimesWarning } : {}}
      warnedFactIds={runtimesWarning ? [RUNTIMES_ROUTE_ID] : []}
    />
  );
}
