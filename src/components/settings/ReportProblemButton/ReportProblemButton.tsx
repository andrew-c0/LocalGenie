import { Button, Tooltip } from "@fluentui/react-components";
import { BugRegular } from "@fluentui/react-icons";
import { openIssuesPage } from "./openIssuesPage";

/** Header action on the main Settings page, right of the title: opens GitHub Issues in the browser. */
export function ReportProblemButton() {
  return (
    <Tooltip content="Opens GitHub Issues in your browser" relationship="description" withArrow>
      <Button appearance="secondary" icon={<BugRegular />} onClick={openIssuesPage}>
        Report a problem
      </Button>
    </Tooltip>
  );
}
