import { Button, Spinner } from "@fluentui/react-components";
import { useStartupStore } from "../../../stores/startupStore";
import { currentStartupStep, startupStepText } from "../../../utils/startupSteps";
import { Flex } from "../../ui/Flex/Flex";
import { Body, BodyStrong, Meta } from "../../ui/Typography/Typography";
import "./StartupStatus.css";

/**
 * Shown in place of the shell while the first-run check runs (`SetupGuard`). It names the step the app is on.
 * A failed step shows its error and a Try again that runs the step again. It is not timed: it disappears as
 * soon as the shell can open.
 */
export function StartupStatus() {
  const steps = useStartupStore((s) => s.steps);
  const retryStep = useStartupStore((s) => s.retryStep);
  const current = currentStartupStep(steps);
  const failed = current?.status === "failed";

  return (
    <div className="startup-status" role={failed ? "alert" : "status"}>
      <Flex direction="column" align="center" gap="s">
        <BodyStrong>LocalGenie</BodyStrong>
        <Flex align="center" gap="s">
          {!failed && <Spinner size="tiny" />}
          <Body>{current ? startupStepText(current) : "Starting LocalGenie…"}</Body>
        </Flex>
        {current?.status === "failed" && (
          <>
            {current.error && (
              <div className="startup-status__error" title={current.error}>
                <Meta>{current.error}</Meta>
              </div>
            )}
            <Button appearance="secondary" onClick={() => void retryStep(current.id)}>
              Try again
            </Button>
          </>
        )}
      </Flex>
    </div>
  );
}
