import { Button } from "@fluentui/react-components";
import { ArrowLeftRegular, ArrowRightRegular, CheckmarkRegular } from "@fluentui/react-icons";
import type { SetupFlow } from "../useSetupFlow";
import "./SetupFooter.css";

/** The setup guide's bottom bar: Skip on the left, Back and Next (or Finish) on the right. */
export function SetupFooter({ flow }: { flow: SetupFlow }) {
  return (
    <footer className="setup-footer">
      <Button appearance="subtle" onClick={flow.finish}>
        Skip setup
      </Button>
      <div className="setup-footer__nav">
        <Button
          appearance="secondary"
          icon={<ArrowLeftRegular />}
          disabled={flow.back === null}
          onClick={flow.back ?? undefined}
        >
          Back
        </Button>
        {flow.isLast ? (
          <Button appearance="primary" icon={<CheckmarkRegular />} onClick={flow.finish}>
            Finish
          </Button>
        ) : (
          <Button
            appearance="primary"
            icon={<ArrowRightRegular />}
            disabled={!flow.canContinue}
            onClick={flow.next}
          >
            Next
          </Button>
        )}
      </div>
    </footer>
  );
}
