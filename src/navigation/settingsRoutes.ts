import {
  BrainCircuitRegular,
  CubeRegular,
  DesktopRegular,
  DocumentBulletListRegular,
  GlobeRegular,
  InfoRegular,
  SettingsRegular,
  TasksAppRegular,
  WrenchRegular,
} from "@fluentui/react-icons";
import { createElement } from "react";
import type { RouteMeta } from "./routeMeta";

// Route metadata for the Settings section.

export const SETTINGS_ROUTE: RouteMeta = {
  id: "settings",
  path: "/settings",
  title: "Settings",
  icon: createElement(SettingsRegular),
  description: "Runtimes, the server, models, tools and app preferences.",
  children: [
    {
      id: "settings-app",
      path: "/settings/app",
      title: "Application & Runtime",
      icon: createElement(DesktopRegular),
      description: "Startup and tray, notifications, updates and the GenieX server.",
    },
    {
      id: "settings-runtimes",
      path: "/settings/runtimes",
      title: "Runtimes",
      icon: createElement(CubeRegular),
      description: "Install, update or remove the chat, image and speech engines.",
    },
    {
      id: "settings-inference",
      path: "/settings/inference",
      title: "Inference & Sampling",
      icon: createElement(BrainCircuitRegular),
      description: "Per-model settings, memory, compaction and Dispatch sampling.",
      children: [
        {
          id: "settings-inference-all",
          path: "/settings/inference/all",
          title: "All models",
          icon: createElement(GlobeRegular),
          description: "Memory headroom and conversation compaction, whatever model is loaded.",
        },
        {
          id: "settings-inference-per-model",
          path: "/settings/inference/per-model",
          title: "Per model",
          icon: createElement(CubeRegular),
          description: "Load, sampling and reply settings for each model.",
        },
        {
          id: "settings-inference-dispatch",
          path: "/settings/inference/dispatch",
          title: "Dispatch",
          icon: createElement(TasksAppRegular),
          description: "Sampling, context window, skills and memory for Dispatch.",
        },
      ],
    },
    {
      id: "settings-tools",
      path: "/settings/tools",
      title: "Tools",
      icon: createElement(WrenchRegular),
      description: "Tools chat models may call, and folders the file tools may read.",
    },
    {
      id: "settings-logs",
      path: "/settings/logs",
      title: "Logs",
      icon: createElement(DocumentBulletListRegular),
      description: "Live GenieX server output, and the last 7 days stored.",
    },
    {
      id: "settings-about",
      path: "/settings/about",
      title: "About",
      icon: createElement(InfoRegular),
      description: "Version, runtimes, storage, licence and source code.",
    },
  ],
};
