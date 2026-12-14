import { useEffect, useMemo, useState } from "react";
import { listBenchmarkPrompts, listBenchmarkSuites } from "../../services/benchmark";
import type { BenchmarkRunSummary } from "../../types";
import { countLabel } from "../../utils/format";

interface CountedList {
  /** The landing row the count belongs to. */
  routeId: string;
  read: () => Promise<readonly unknown[]>;
  singular: string;
  plural: string;
}

/** The lists the landing reads itself. The runs come in from the landing, which reads them once for its summary. */
const COUNTED_LISTS: CountedList[] = [
  {
    routeId: "benchmarks-prompts",
    read: listBenchmarkPrompts,
    singular: "prompt",
    plural: "prompts",
  },
  { routeId: "benchmarks-suites", read: listBenchmarkSuites, singular: "suite", plural: "suites" },
];

const RUNS_ROUTE_ID = "benchmarks-runs";

/**
 * The live fact on each Benchmarks landing row ("3 prompts"), keyed by route id. Prompts and suites are read
 * once on mount; the runs count comes from the `runs` the landing already holds, so it is not read twice. A row
 * has no fact while its list loads, and none if the read fails (or, for runs, while they are not loaded).
 */
export function useBenchmarkCounts(
  runs: readonly BenchmarkRunSummary[] | null,
): Record<string, string> {
  const [loaded, setLoaded] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    for (const counted of COUNTED_LISTS) {
      counted
        .read()
        .then((items) => {
          if (!active) return;
          const label = countLabel(items.length, counted.singular, counted.plural);
          setLoaded((current) => ({ ...current, [counted.routeId]: label }));
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, []);

  return useMemo(() => {
    if (runs === null) return loaded;
    return { ...loaded, [RUNS_ROUTE_ID]: countLabel(runs.length, "run", "runs") };
  }, [loaded, runs]);
}
