import { ArrowRightRegular } from "@fluentui/react-icons";
import { Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { useRuntimeLocks } from "../../../hooks/useRuntimeLocks";
import { routeById } from "../../../navigation/routeUtils";
import { LockedTooltip } from "../../ui/LockedTooltip/LockedTooltip";
import { BodyStrong } from "../../ui/Typography/Typography";
import "./BenchmarkStartSteps.css";

/** The three steps of a first benchmark, each the page where that step happens. */
const STEPS = [
  { routeId: "benchmarks-prompts-new", label: "Save a prompt" },
  { routeId: "benchmarks-suites-new", label: "Add it to a test run" },
  { routeId: "benchmarks-run", label: "Run and compare" },
] as const;

/**
 * The landing when there are no runs yet: three steps with arrows, each a button to its page. A step whose
 * runtime is missing is locked, and its tooltip says why, as the sub-page rows do.
 */
export function BenchmarkStartSteps() {
  const navigate = useNavigate();
  const lockReasonOf = useRuntimeLocks();

  return (
    <div className="benchmark-steps">
      {STEPS.map((step, index) => {
        const route = routeById(step.routeId);
        if (!route) return null;
        const lockedReason = route.needs ? lockReasonOf(route.needs) : null;
        return (
          <Fragment key={step.routeId}>
            {index > 0 && (
              <ArrowRightRegular className="benchmark-steps__arrow" aria-hidden="true" />
            )}
            <LockedTooltip reason={lockedReason}>
              <button
                type="button"
                className="benchmark-steps__step"
                disabled={lockedReason !== null}
                onClick={() => navigate(route.path)}
              >
                <span className="benchmark-steps__number" aria-hidden="true">
                  {index + 1}
                </span>
                <BodyStrong as="span">{step.label}</BodyStrong>
              </button>
            </LockedTooltip>
          </Fragment>
        );
      })}
    </div>
  );
}
