import {
  DataBarVerticalRegular,
  DocumentRegular,
  PlayCircleRegular,
  PlayRegular,
  TableRegular,
  TasksAppRegular,
} from "@fluentui/react-icons";
import { createElement } from "react";
import type { RouteMeta } from "./routeMeta";

// Route metadata for the Benchmarks section: prompts, suites, runs and comparison.

export const BENCHMARKS_ROUTE: RouteMeta = {
  id: "benchmarks",
  path: "/benchmarks",
  title: "Benchmarks",
  icon: createElement(PlayCircleRegular),
  description: "Run prompt suites and compare speed and memory.",
  children: [
    {
      id: "benchmarks-prompts",
      path: "/benchmarks/prompts",
      title: "Prompt Library",
      icon: createElement(DocumentRegular),
      description: "Saved prompts & files",
      children: [
        {
          id: "benchmarks-prompts-new",
          path: "/benchmarks/prompts/new",
          title: "New prompt",
          icon: createElement(DocumentRegular),
          description: "Write a prompt, its keywords and files.",
        },
        {
          id: "benchmarks-prompts-item",
          path: "/benchmarks/prompts/:promptId",
          title: "Prompt",
          icon: createElement(DocumentRegular),
          description: "One saved prompt.",
          titleCrumb: true,
        },
      ],
    },
    {
      id: "benchmarks-suites",
      path: "/benchmarks/suites",
      title: "Test Runs",
      icon: createElement(TasksAppRegular),
      description: "Suites of prompt steps",
      children: [
        {
          id: "benchmarks-suites-new",
          path: "/benchmarks/suites/new",
          title: "New suite",
          icon: createElement(TasksAppRegular),
          description: "Build a suite from saved prompts.",
        },
        {
          id: "benchmarks-suites-item",
          path: "/benchmarks/suites/:suiteId",
          title: "Suite",
          icon: createElement(TasksAppRegular),
          description: "One saved suite.",
          titleCrumb: true,
        },
      ],
    },
    {
      id: "benchmarks-run",
      path: "/benchmarks/run",
      title: "Run",
      icon: createElement(PlayRegular),
      description: "Start a suite on the loaded model",
      children: [
        {
          id: "benchmarks-run-item",
          path: "/benchmarks/run/:suiteId",
          title: "Suite",
          icon: createElement(PlayRegular),
          description: "Run one saved suite on the loaded model.",
          titleCrumb: true,
        },
      ],
    },
    {
      id: "benchmarks-runs",
      path: "/benchmarks/runs",
      title: "Runs",
      icon: createElement(TableRegular),
      description: "Finished runs and their figures",
      children: [
        {
          id: "benchmarks-runs-item",
          path: "/benchmarks/runs/:runId",
          title: "Run details",
          icon: createElement(TableRegular),
          description: "One finished run: its passes and replies.",
          titleCrumb: true,
        },
      ],
    },
    {
      id: "benchmarks-compare",
      path: "/benchmarks/compare",
      title: "Compare",
      icon: createElement(DataBarVerticalRegular),
      description: "Scorecards, history and runs side by side, for the runs ticked on Runs",
    },
  ],
};
