import { Button } from "@fluentui/react-components";
import { PuzzlePieceRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { ModelsSteps } from "../../components/models/ModelsSteps/ModelsSteps";
import { ActiveWork } from "../../components/overview/ActiveWork/ActiveWork";
import { ComingUp } from "../../components/overview/ComingUp/ComingUp";
import { ContinueSection } from "../../components/overview/ContinueSection/ContinueSection";
import { MakeSomething } from "../../components/overview/MakeSomething/MakeSomething";
import { NeedsYou } from "../../components/overview/NeedsYou/NeedsYou";
import { RecentActivity } from "../../components/overview/RecentActivity/RecentActivity";
import { ThisPcCard } from "../../components/overview/ThisPcCard/ThisPcCard";
import { Flex } from "../../components/ui/Flex/Flex";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { StateBlock } from "../../components/ui/StateBlock/StateBlock";
import { useCliLock } from "../../hooks/useCliLock";
import { useOverviewSetup } from "./useOverviewSetup";
import { useRecentActivity } from "./useRecentActivity";
import "./OverviewPage.css";

/**
 * The app's home page: what needs the user first, the conversations to pick up, and what finished recently in the main
 * column; this PC, the work in progress, the next scheduled runs and the Playground tools in the side column. With the
 * GenieX CLI missing the page says why; with nothing installed and nothing to show it offers the setup steps. It has no
 * chat input.
 */
export default function OverviewPage() {
  const navigate = useNavigate();
  const cliLock = useCliLock();
  const activity = useRecentActivity();
  const setupSteps = useOverviewSetup(activity);

  return (
    <div className="overview-page__page">
      <div className="overview-page__inner">
        <PageHeader title="Overview" subtitle="What needs you first, then where you left off." />

        {cliLock && (
          <StateBlock icon={<PuzzlePieceRegular />} message={cliLock}>
            <Button appearance="primary" onClick={() => navigate("/settings/runtimes")}>
              Open Runtimes
            </Button>
          </StateBlock>
        )}

        <div className="overview-page__layout">
          <Flex direction="column" gap="l" className="overview-page__main">
            {setupSteps ? (
              <ModelsSteps />
            ) : (
              <>
                <NeedsYou />
                <ContinueSection />
                <RecentActivity state={activity} />
              </>
            )}
          </Flex>
          <Flex direction="column" gap="l" className="overview-page__side">
            <ThisPcCard />
            <ActiveWork />
            <ComingUp />
            <MakeSomething />
          </Flex>
        </div>
      </div>
    </div>
  );
}
