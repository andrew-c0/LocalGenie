import {
  Button,
  createTableColumn,
  DataGrid,
  DataGridBody,
  DataGridCell,
  DataGridHeader,
  DataGridHeaderCell,
  DataGridRow,
  Field,
  Spinner,
  type TableColumnDefinition,
  type TableColumnId,
  type TableRowId,
} from "@fluentui/react-components";
import { ArrowDownloadRegular, DataBarVerticalRegular, OpenRegular } from "@fluentui/react-icons";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExportToastBody } from "../../../components/benchmark/ExportToastBody/ExportToastBody";
import { RunStatusIcon } from "../../../components/benchmark/RunStatusIcon/RunStatusIcon";
import { ErrorBanner } from "../../../components/ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../../components/ui/Flex/Flex";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { OptionDropdown } from "../../../components/ui/OptionDropdown/OptionDropdown";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { Pager } from "../../../components/ui/Pager/Pager";
import { SegmentedControl } from "../../../components/ui/SegmentedControl/SegmentedControl";
import { StateBlock } from "../../../components/ui/StateBlock/StateBlock";
import { SurfaceCard } from "../../../components/ui/SurfaceCard/SurfaceCard";
import { Body, Meta } from "../../../components/ui/Typography/Typography";
import { routeById } from "../../../navigation/routeUtils";
import { saveBenchmarkExport } from "../../../services/benchmark";
import { useBenchmarkUiStore } from "../../../stores/benchmarkUiStore";
import type { BenchmarkRunSummary, ComputeTarget } from "../../../types";
import {
  isRunSortColumn,
  RUN_COMPARERS,
  type RunSort,
  type RunSortDirection,
  sortRuns,
} from "../../../utils/benchmarkRunSort";
import { runsCsv } from "../../../utils/benchmarkRunsCsv";
import { formatDateTime } from "../../../utils/dateTime";
import { errorMessage } from "../../../utils/errorMessage";
import { fileStamp } from "../../../utils/fileStamp";
import { clampPage, pageOf } from "../../../utils/pagination";
import { toast } from "../../../utils/toast";
import { useBenchmarkRuns } from "./useBenchmarkRuns";
import "./BenchmarkRuns.css";

const ALL = "all";
const PAGE_SIZE = 10;

const COMPUTE_OPTIONS: { value: "all" | ComputeTarget; label: string; title: string }[] = [
  { value: ALL, label: "All", title: "Every compute target" },
  { value: "npu", label: "NPU", title: "Runs on the NPU" },
  { value: "gpu", label: "GPU", title: "Runs on the GPU" },
  { value: "cpu", label: "CPU", title: "Runs on the CPU" },
];

function fixed(value: number | null, digits: number): string {
  return value === null ? "—" : value.toFixed(digits);
}

function gigabytes(bytes: number | null): string {
  return bytes === null ? "—" : `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function when(ms: number): string {
  return formatDateTime(ms) ?? "";
}

/** Keyword result as "passed / checked", or a dash when no keyword check was made. */
function keywords(run: BenchmarkRunSummary): string {
  const m = run.metrics;
  return m.keywordChecked === 0 ? "—" : `${m.keywordPassed} / ${m.keywordChecked}`;
}

/** One line of cell text, cut with an ellipsis when the column is narrower. The tooltip holds it whole. */
function textCell(text: string) {
  return (
    <span className="benchmark-runs__text" title={text}>
      {text}
    </span>
  );
}

/** The width rule of a column, from BenchmarkRuns.css. */
function cellClass(columnId: TableColumnId): string {
  return `benchmark-runs__cell benchmark-runs__cell--${columnId}`;
}

const COLUMNS: TableColumnDefinition<BenchmarkRunSummary>[] = [
  createTableColumn<BenchmarkRunSummary>({
    columnId: "started",
    compare: RUN_COMPARERS.started,
    renderHeaderCell: () => "Started",
    renderCell: (run) => textCell(when(run.startedAt)),
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "suite",
    compare: RUN_COMPARERS.suite,
    renderHeaderCell: () => "Suite",
    renderCell: (run) => textCell(run.suiteName),
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "model",
    compare: RUN_COMPARERS.model,
    renderHeaderCell: () => "Model",
    renderCell: (run) => textCell(run.modelName),
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "compute",
    compare: RUN_COMPARERS.compute,
    renderHeaderCell: () => "Compute",
    renderCell: (run) => textCell(run.compute.toUpperCase()),
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "status",
    compare: RUN_COMPARERS.status,
    renderHeaderCell: () => "Status",
    renderCell: (run) => <RunStatusIcon status={run.status} />,
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "ttft",
    compare: RUN_COMPARERS.ttft,
    renderHeaderCell: () => "TTFT (ms)",
    renderCell: (run) => textCell(fixed(run.metrics.meanTtftMs, 0)),
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "tps",
    compare: RUN_COMPARERS.tps,
    renderHeaderCell: () => "Tokens/s",
    renderCell: (run) => textCell(fixed(run.metrics.meanTokensPerSec, 1)),
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "keywords",
    compare: RUN_COMPARERS.keywords,
    renderHeaderCell: () => "Keywords",
    renderCell: (run) => textCell(keywords(run)),
  }),
  createTableColumn<BenchmarkRunSummary>({
    columnId: "memory",
    compare: RUN_COMPARERS.memory,
    renderHeaderCell: () => "Peak model RAM",
    renderCell: (run) => textCell(gigabytes(run.metrics.peakModelMemoryBytes)),
  }),
];

/** A column whose icon button opens the run's details page. */
function detailsColumn(
  onOpen: (run: BenchmarkRunSummary) => void,
): TableColumnDefinition<BenchmarkRunSummary> {
  return createTableColumn<BenchmarkRunSummary>({
    columnId: "details",
    renderHeaderCell: () => "Open",
    renderCell: (run) => (
      <IconButton icon={<OpenRegular />} label="Open run" onClick={() => onOpen(run)} />
    ),
  });
}

/**
 * Runs as a table: sort by any column, select rows with the checkboxes, filter by compute, suite
 * and model, and export the selected rows (or every filtered row) as CSV. The selection and the
 * filters live in the benchmark UI store, so they survive moving to another tab.
 *
 * The table sorts and filters the whole set, then shows 10 rows a page. Select all ticks every
 * filtered run, not only the rows on the page. A sort change goes back to page 1.
 */
export default function BenchmarkRuns() {
  const { runs, error } = useBenchmarkRuns();
  const navigate = useNavigate();
  const selectedIds = useBenchmarkUiStore((s) => s.selectedRunIds);
  const setSelectedRunIds = useBenchmarkUiStore((s) => s.setSelectedRunIds);
  const compute = useBenchmarkUiStore((s) => s.runsCompute);
  const setCompute = useBenchmarkUiStore((s) => s.setRunsCompute);
  const suite = useBenchmarkUiStore((s) => s.runsSuite);
  const setSuite = useBenchmarkUiStore((s) => s.setRunsSuite);
  const model = useBenchmarkUiStore((s) => s.runsModel);
  const setModel = useBenchmarkUiStore((s) => s.setRunsModel);
  const [exporting, setExporting] = useState(false);
  const [sort, setSort] = useState<RunSort | null>(null);
  const [page, setPage] = useState(1);
  const columns = useMemo(
    () => [
      ...COLUMNS,
      detailsColumn((run) => navigate(`/benchmarks/runs/${encodeURIComponent(run.id)}`)),
    ],
    [navigate],
  );

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);

  const suites = useMemo(() => [...new Set((runs ?? []).map((r) => r.suiteName))].sort(), [runs]);
  const models = useMemo(() => [...new Set((runs ?? []).map((r) => r.modelName))].sort(), [runs]);

  const filtered = useMemo(
    () =>
      (runs ?? []).filter(
        (r) =>
          (compute === ALL || r.compute === compute) &&
          (suite === ALL || r.suiteName === suite) &&
          (model === ALL || r.modelName === model),
      ),
    [runs, compute, suite, model],
  );

  const sorted = useMemo(() => sortRuns(filtered, sort), [filtered, sort]);
  const current = clampPage(page, sorted.length, PAGE_SIZE);
  const pageRowIds = useMemo(
    () => new Set<TableRowId>(pageOf(sorted, current, PAGE_SIZE).map((r) => r.id)),
    [sorted, current],
  );

  const chosen = filtered.filter((r) => selected.has(r.id));
  const exportRows = chosen.length > 0 ? chosen : filtered;

  const changeSort = (columnId: TableColumnId | undefined, direction: RunSortDirection) => {
    const sortable = typeof columnId === "string" && isRunSortColumn(columnId);
    setSort(sortable ? { columnId, direction } : null);
    setPage(1);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const path = await saveBenchmarkExport(
        runsCsv(exportRows),
        `benchmark-runs-${fileStamp(new Date())}.csv`,
      );
      if (path) {
        toast.success("Runs exported", <ExportToastBody path={path} />);
      }
    } catch (e) {
      toast.error("Could not export the runs", errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const route = routeById("benchmarks-runs");

  return (
    <Flex direction="column" gap="m">
      <PageHeader
        title={route?.title}
        subtitle="Tick runs to compare or export them. The filters narrow the table. Export takes the ticked runs, or every run shown when none is ticked."
        actions={
          <>
            <Button
              appearance="secondary"
              icon={<DataBarVerticalRegular />}
              disabled={selectedIds.length === 0}
              onClick={() => navigate("/benchmarks/compare")}
            >
              Compare {selectedIds.length > 0 ? `(${selectedIds.length})` : ""}
            </Button>
            <Button
              appearance="secondary"
              icon={<ArrowDownloadRegular />}
              disabled={exportRows.length === 0 || exporting}
              onClick={() => void handleExport()}
            >
              {chosen.length > 0 ? `Export ${chosen.length} selected` : "Export CSV"}
            </Button>
          </>
        }
      />
      <SurfaceCard>
        {error && <ErrorBanner message={error} />}
        {!error && runs === null && <Spinner size="tiny" label="Loading runs" />}
        {runs !== null && runs.length === 0 && (
          <StateBlock message="No runs yet. Start a suite from the Run page." />
        )}

        {runs !== null && runs.length > 0 && (
          <div className="benchmark-runs">
            <Flex align="end" gap="m" wrap className="benchmark-runs__filters">
              <Field label={<Body>Compute</Body>}>
                <SegmentedControl
                  aria-label="Compute"
                  options={COMPUTE_OPTIONS}
                  value={compute}
                  onChange={setCompute}
                />
              </Field>
              <OptionDropdown
                label="Suite"
                ariaLabel="Filter by suite"
                value={suite}
                onChange={setSuite}
                options={[
                  { value: ALL, label: "All suites" },
                  ...suites.map((name) => ({ value: name, label: name })),
                ]}
              />
              <OptionDropdown
                label="Model"
                ariaLabel="Filter by model"
                value={model}
                onChange={setModel}
                options={[
                  { value: ALL, label: "All models" },
                  ...models.map((name) => ({ value: name, label: name })),
                ]}
              />
            </Flex>

            <Meta>
              {filtered.length} of {runs.length} runs
              {chosen.length > 0 ? ` · ${chosen.length} selected` : ""}
            </Meta>

            <div className="benchmark-runs__scroll">
              <DataGrid
                items={sorted}
                columns={columns}
                sortable
                sortState={{
                  sortColumn: sort?.columnId,
                  sortDirection: sort?.direction ?? "ascending",
                }}
                onSortChange={(_event, data) => changeSort(data.sortColumn, data.sortDirection)}
                getRowId={(run) => run.id}
                selectionMode="multiselect"
                selectedItems={selected}
                onSelectionChange={(_, data) =>
                  setSelectedRunIds([...(data.selectedItems as Set<string>)])
                }
                focusMode="composite"
                className="benchmark-runs__grid"
              >
                <DataGridHeader>
                  <DataGridRow
                    selectionCell={{ checkboxIndicator: { "aria-label": "Select all runs" } }}
                  >
                    {({ renderHeaderCell, columnId }) => (
                      <DataGridHeaderCell className={cellClass(columnId)}>
                        <span className="benchmark-runs__text">{renderHeaderCell()}</span>
                      </DataGridHeaderCell>
                    )}
                  </DataGridRow>
                </DataGridHeader>
                {/* Every run is in the grid so select all covers them all; only this page is drawn. */}
                <DataGridBody<BenchmarkRunSummary>>
                  {({ item, rowId }) =>
                    pageRowIds.has(rowId) ? (
                      <DataGridRow<BenchmarkRunSummary>
                        key={rowId}
                        selectionCell={{ checkboxIndicator: { "aria-label": "Select run" } }}
                      >
                        {({ renderCell, columnId }) => (
                          <DataGridCell className={cellClass(columnId)}>
                            {renderCell(item)}
                          </DataGridCell>
                        )}
                      </DataGridRow>
                    ) : null
                  }
                </DataGridBody>
              </DataGrid>
            </div>

            <Pager
              page={current}
              total={sorted.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
              ariaLabel="Run pages"
            />
          </div>
        )}
      </SurfaceCard>
    </Flex>
  );
}
