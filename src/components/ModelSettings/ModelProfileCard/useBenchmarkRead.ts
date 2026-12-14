import { useEffect, useState } from "react";
import { listBenchmarkRuns } from "../../../services/benchmark";
import type { BenchmarkRunSummary } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import type { BenchmarkRead } from "../../../utils/modelPerformance";

/** The benchmark runs and where their read stands. The runs are local, so there is no retry. */
export interface BenchmarkReadState {
  runs: BenchmarkRunSummary[];
  read: BenchmarkRead;
}

const READING: BenchmarkReadState = { runs: [], read: { state: "reading" } };

/** Every benchmark run, read once when the card mounts. Results are stored on this computer. */
export function useBenchmarkRead(): BenchmarkReadState {
  const [state, setState] = useState<BenchmarkReadState>(READING);

  useEffect(() => {
    let current = true;
    listBenchmarkRuns()
      .then((runs) => {
        if (current) setState({ runs, read: { state: "ready" } });
      })
      .catch((err: unknown) => {
        if (current) {
          setState({
            runs: [],
            read: {
              state: "failed",
              message: errorMessage(err, "The benchmark results could not be read."),
            },
          });
        }
      });
    return () => {
      current = false;
    };
  }, []);

  return state;
}
