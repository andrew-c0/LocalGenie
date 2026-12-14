import { Button, Field, Spinner } from "@fluentui/react-components";
import { ArrowDownloadRegular, DismissRegular, TableRegular } from "@fluentui/react-icons";
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CompareHistory } from "../../../components/benchmark/CompareHistory/CompareHistory";
import { CompareRuns } from "../../../components/benchmark/CompareRuns/CompareRuns";
import { CompareScorecard } from "../../../components/benchmark/CompareScorecard/CompareScorecard";
import { ExportToastBody } from "../../../components/benchmark/ExportToastBody/ExportToastBody";
import { ErrorBanner } from "../../../components/ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../../components/ui/Flex/Flex";
import { MultiSelectDropdown } from "../../../components/ui/MultiSelectDropdown/MultiSelectDropdown";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { SegmentedControl } from "../../../components/ui/SegmentedControl/SegmentedControl";
import { StateBlock } from "../../../components/ui/StateBlock/StateBlock";
import { SurfaceCard } from "../../../components/ui/SurfaceCard/SurfaceCard";
import { Body, Meta } from "../../../components/ui/Typography/Typography";
import { routeById } from "../../../navigation/routeUtils";
import { saveBenchmarkImage } from "../../../services/benchmark";
import { type CompareGroupBy, useBenchmarkUiStore } from "../../../stores/benchmarkUiStore";
import { markupToPngBase64 } from "../../../utils/chartImage";
import { buildHistory } from "../../../utils/compareHistory";
import {
  computeModelChoices,
  computeTargetsOf,
  pickedComputeModels,
} from "../../../utils/computeModels";
import { errorMessage } from "../../../utils/errorMessage";
import { fileStamp } from "../../../utils/fileStamp";
import { buildHistorySvg } from "../../../utils/historySvg";
import {
  buildRunCompare,
  MIN_RUNS_TO_COMPARE,
  type RunCompareData,
  runColumnsNote,
} from "../../../utils/runCompare";
import { buildRunCompareSvg } from "../../../utils/runCompareSvg";
import { buildScorecard } from "../../../utils/scorecard";
import { buildScorecardSvg } from "../../../utils/scorecardSvg";
import { readImagePalette, type SvgImage } from "../../../utils/svgMarkup";
import { toast } from "../../../utils/toast";
import { useBenchmarkRuns } from "../BenchmarkRuns/useBenchmarkRuns";
import "./BenchmarkCompare.css";

const GROUP_OPTIONS: { value: CompareGroupBy; label: string; title: string }[] = [
  { value: "model", label: "Model", title: "One row per model: its figures side by side" },
  {
    value: "compute",
    label: "Compute",
    title: "One row per model and compute target, for the models picked",
  },
  {
    value: "history",
    label: "History",
    title: "One row per model and compute target: its latest figures, changes and runs over time",
  },
  {
    value: "runs",
    label: "Runs",
    title: "One column per ticked run: its results and the settings that differ",
  },
];

/** The line above the views: the Runs view counts its ticked runs; the others say which runs they use. */
function sourceNote(
  runCompare: RunCompareData | null,
  usingSelection: boolean,
  chosenCount: number,
): string {
  if (runCompare) return runColumnsNote(runCompare.tickedCount);
  if (usingSelection) return `${chosenCount} selected run${chosenCount === 1 ? "" : "s"}`;
  return "No runs selected: showing every completed run. Tick runs on the Runs page to compare them.";
}

/**
 * Compare the runs ticked on the Runs page. Model and Compute give a scorecard: one row per model, or per
 * model and compute target for the models picked, with every measure in its own column. History gives one
 * row per model and compute target, with the latest figure, its change and a sparkline of its runs. Runs
 * gives one column per ticked run, with the results and the settings that differ between them.
 */
export default function BenchmarkCompare() {
  const navigate = useNavigate();
  const { runs, error } = useBenchmarkRuns();
  const selectedIds = useBenchmarkUiStore((s) => s.selectedRunIds);
  const setSelectedRunIds = useBenchmarkUiStore((s) => s.setSelectedRunIds);
  const groupBy = useBenchmarkUiStore((s) => s.compareGroupBy);
  const setGroupBy = useBenchmarkUiStore((s) => s.setCompareGroupBy);
  const pickedModels = useBenchmarkUiStore((s) => s.compareModels);
  const setPickedModels = useBenchmarkUiStore((s) => s.setCompareModels);
  const showAllSettings = useBenchmarkUiStore((s) => s.compareShowAllSettings);
  const setShowAllSettings = useBenchmarkUiStore((s) => s.setCompareShowAllSettings);
  const [exporting, setExporting] = useState(false);
  const viewBox = useRef<HTMLDivElement>(null);

  const usingSelection = selectedIds.length > 0;
  const chosen = useMemo(
    () =>
      (runs ?? []).filter((r) =>
        usingSelection ? selectedIds.includes(r.id) : r.status === "completed",
      ),
    [runs, selectedIds, usingSelection],
  );

  const modelChoices = useMemo(() => computeModelChoices(chosen), [chosen]);
  const computeModels = useMemo(
    () => pickedComputeModels(chosen, pickedModels),
    [chosen, pickedModels],
  );
  const computeRuns = useMemo(
    () => chosen.filter((r) => computeModels.includes(r.modelName)),
    [chosen, computeModels],
  );
  const scorecard = useMemo(() => {
    if (groupBy === "model") return buildScorecard(chosen, "model");
    if (groupBy === "compute") return buildScorecard(computeRuns, "compute");
    return null;
  }, [groupBy, chosen, computeRuns]);
  const history = useMemo(
    () => (groupBy === "history" ? buildHistory(chosen) : null),
    [chosen, groupBy],
  );
  // The Runs view takes only the ticked runs: it never falls back to every completed run.
  const runCompare = useMemo(() => {
    if (groupBy !== "runs") return null;
    return buildRunCompare((runs ?? []).filter((r) => selectedIds.includes(r.id)));
  }, [groupBy, runs, selectedIds]);
  const runsReady = (runCompare?.runs.length ?? 0) >= MIN_RUNS_TO_COMPARE;
  const rowCount = scorecard?.rows.length ?? history?.rows.length ?? 0;
  const hasData = runCompare ? runsReady : rowCount > 0;
  // Only the Compute view splits rows by compute target within each picked model.
  const targets = groupBy === "compute" ? computeTargetsOf(computeRuns) : [];
  const singleTarget = targets.length === 1 ? targets[0] : null;

  const handleExport = async () => {
    const background = getComputedStyle(document.body).backgroundColor || "#202020";
    const box = viewBox.current;
    if (!box || !hasData) {
      toast.error("Nothing to export", "The chart is not drawn yet.");
      return;
    }
    setExporting(true);
    try {
      const palette = readImagePalette(box);
      let image: SvgImage | null = null;
      let name = "";
      if (runCompare) {
        image = buildRunCompareSvg(runCompare, showAllSettings, palette);
        name = "benchmark-runs-compare";
      } else if (scorecard) {
        image = buildScorecardSvg(scorecard, groupBy === "model" ? "Model" : "Compute", palette);
        name = `benchmark-scorecard-${groupBy}`;
      } else if (history) {
        image = buildHistorySvg(history, palette);
        name = "benchmark-history";
      }
      if (!image) return;
      const data = await markupToPngBase64(image.markup, image.width, image.height, background);
      const path = await saveBenchmarkImage(data, `${name}-${fileStamp(new Date())}.png`);
      if (path) toast.success("Chart exported", <ExportToastBody path={path} />);
    } catch (e) {
      toast.error("Could not export the chart", errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const route = routeById("benchmarks-compare");
  const runsPath = routeById("benchmarks-runs")?.path;

  return (
    <Flex direction="column" gap="m">
      <PageHeader
        title={route?.title}
        subtitle={route?.description}
        actions={
          <>
            {usingSelection && (
              <Button
                appearance="secondary"
                icon={<DismissRegular />}
                iconPosition="after"
                aria-label="Clear the selected runs"
                onClick={() => setSelectedRunIds([])}
              >
                {selectedIds.length} selected
              </Button>
            )}
            <Button
              appearance="secondary"
              icon={<ArrowDownloadRegular />}
              disabled={!hasData || exporting}
              onClick={() => void handleExport()}
            >
              Export PNG
            </Button>
          </>
        }
      />
      <SurfaceCard>
        {error && <ErrorBanner message={error} />}
        {!error && runs === null && <Spinner size="tiny" label="Loading runs" />}

        {runs !== null && (
          <div className="benchmark-compare">
            <Meta>{sourceNote(runCompare, usingSelection, chosen.length)}</Meta>

            <Flex align="end" gap="m" wrap>
              <Field label={<Body>Group by</Body>}>
                <SegmentedControl
                  aria-label="Group by"
                  options={GROUP_OPTIONS}
                  value={groupBy}
                  onChange={setGroupBy}
                />
              </Field>
              {groupBy === "compute" && modelChoices.length > 0 && (
                <Field label={<Body>Models</Body>}>
                  <MultiSelectDropdown
                    ariaLabel="Models to compare"
                    options={modelChoices.map((choice) => ({
                      value: choice.name,
                      label: choice.name,
                      description: choice.description,
                    }))}
                    selected={computeModels}
                    onChange={setPickedModels}
                  />
                </Field>
              )}
            </Flex>
            {singleTarget && hasData && (
              <Meta>
                These models only have runs on {singleTarget}. Run the suite on another compute
                target to compare.
              </Meta>
            )}

            <div ref={viewBox}>
              {runCompare && !runsReady && (
                <StateBlock message="Tick two or more runs on the Runs page to compare them side by side.">
                  <Button
                    appearance="secondary"
                    icon={<TableRegular />}
                    disabled={!runsPath}
                    onClick={() => {
                      if (runsPath) navigate(runsPath);
                    }}
                  >
                    Go to Runs
                  </Button>
                </StateBlock>
              )}
              {runCompare && runsReady && (
                <CompareRuns
                  data={runCompare}
                  showAll={showAllSettings}
                  onShowAllChange={setShowAllSettings}
                />
              )}
              {!runCompare && !hasData && (
                <StateBlock message="No runs have a figure to compare yet." />
              )}
              {hasData && scorecard && (
                <CompareScorecard
                  scorecard={scorecard}
                  groupLabel={groupBy === "model" ? "Model" : "Compute"}
                  ariaLabel={`Scorecard by ${groupBy}`}
                />
              )}
              {hasData && history && (
                <CompareHistory
                  history={history}
                  ariaLabel="History of each model and compute target"
                />
              )}
            </div>
          </div>
        )}
      </SurfaceCard>
    </Flex>
  );
}
