import { Navigate, Outlet } from "react-router-dom";
import { useSetupStore } from "../../stores/setupStore";
import { SETUP_START_PATH } from "../../utils/setupSteps";
import { StartupStatus } from "./StartupStatus/StartupStatus";

/**
 * Wraps the main shell's route. While the first-run check is pending it shows `StartupStatus` (the step the app is
 * on) instead of the shell, so the overview never flashes; when the guide is due it sends the user to its first
 * step; otherwise the shell renders.
 */
export default function SetupGuard() {
  const status = useSetupStore((s) => s.status);
  if (status === "pending") return <StartupStatus />;
  if (status === "show") return <Navigate to={SETUP_START_PATH} replace />;
  return <Outlet />;
}
