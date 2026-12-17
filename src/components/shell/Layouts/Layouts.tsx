import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { useModelStore } from "../../../stores/modelStore";
import { BenchmarkRuntime } from "../../benchmark/BenchmarkRuntime/BenchmarkRuntime";
import { ChatRuntime } from "../../chat/ChatRuntime/ChatRuntime";
import { PlaygroundRuntime } from "../../playground/PlaygroundRuntime/PlaygroundRuntime";
import { SetupFooter } from "../../setup/SetupFooter/SetupFooter";
import { SetupStepIndicator } from "../../setup/SetupStepIndicator/SetupStepIndicator";
import { useSetupFlow } from "../../setup/useSetupFlow";
import { ToolApprovalDialog } from "../../ToolApprovalDialog/ToolApprovalDialog";
import { Breadcrumbs } from "../../ui/Breadcrumbs/Breadcrumbs";
import { ApprovalToastRuntime } from "../ApprovalToastRuntime/ApprovalToastRuntime";
import { AppUpdateRuntime } from "../AppUpdateRuntime/AppUpdateRuntime";
import CloseGuard from "../CloseGuard";
import DispatchResumeGuard from "../DispatchResumeGuard";
import ExitGuard from "../ExitGuard";
import Header from "../Header/Header";
import { McpRuntime } from "../McpRuntime/McpRuntime";
import { RouteFallback } from "../RouteFallback/RouteFallback";
import { RuntimeUpdateRuntime } from "../RuntimeUpdateRuntime/RuntimeUpdateRuntime";
import Sidebar from "../Sidebar/Sidebar";
import TitleBar from "../TitleBar/TitleBar";
import { TrayStatusRuntime } from "../TrayStatusRuntime/TrayStatusRuntime";
import "./Layouts.css";

/**
 * Main application layout: custom title bar, sidebar navigation, header
 * and the routed page content. Rendered inside the router so pages appear via <Outlet />.
 * `CloseGuard` sits here too, so the close confirmation works on every page. `ToolApprovalDialog`
 * does the same for a tool call that waits for the user. `ChatRuntime` sits here too, so a reply
 * keeps streaming and saving while the user is on another page.
 * `PlaygroundRuntime` sits here for the same reason: a download or image keeps updating.
 * `BenchmarkRuntime` does the same for a benchmark run's progress and end.
 * `RuntimeUpdateRuntime` runs the periodic runtime update check and its desktop notice.
 * `AppUpdateRuntime` does the same for the app's own new version.
 * `McpRuntime` keeps the MCP servers' status events flowing, so the tool list follows a server on any page.
 * `TrayStatusRuntime` keeps the tray tooltip showing background work and notifies when a download ends.
 * `ApprovalToastRuntime` answers a tool approval when the user clicks a button on its Windows toast.
 * `DispatchResumeGuard` offers once per start to continue the Dispatch conversations that an app close interrupted.
 */
export function MainLayout() {
  const selectorOpen = useModelStore((s) => s.selectorOpen);

  return (
    <div className="layout">
      <TitleBar />
      <div className="layout__shell">
        <Sidebar />
        <div className="layout__main">
          <Header />
          <Breadcrumbs />
          {/* Only the page waits for its lazy code; the header, breadcrumbs and sidebar stay on screen. */}
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
          {/* Dims the header and page while the model selector is open. The sidebar stays clear. */}
          {selectorOpen && <div className="layout__scrim" aria-hidden="true" />}
        </div>
      </div>
      <CloseGuard />
      <ExitGuard />
      <DispatchResumeGuard />
      <ToolApprovalDialog />
      <ChatRuntime />
      <PlaygroundRuntime />
      <BenchmarkRuntime />
      <RuntimeUpdateRuntime />
      <AppUpdateRuntime />
      <McpRuntime />
      <TrayStatusRuntime />
      <ApprovalToastRuntime />
    </div>
  );
}

/**
 * The first-run setup guide's layout: full screen, no sidebar or header. The step indicator sits at the top, the
 * step page fills the middle, and the bottom bar holds Skip, Back and Next (Finish on the last step). The close
 * and exit guards stay, so a running download is still confirmed before the window closes.
 */
export function SetupLayout() {
  const flow = useSetupFlow();

  return (
    <div className="layout setup-layout">
      <TitleBar />
      <SetupStepIndicator steps={flow.steps} current={flow.stepIndex} />
      <div className="setup-layout__body">
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </div>
      <SetupFooter flow={flow} />
      <CloseGuard />
      <ExitGuard />
    </div>
  );
}
