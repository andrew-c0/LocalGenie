/**
 * Route metadata for the whole app: the sidebar items, the cards on each section landing and the
 * breadcrumb labels. Plain typed data, no state. The paths must match the routes declared in
 * `Navigation.tsx`, which is the only place routes are declared.
 */

import {
  ArrowMaximizeRegular,
  BeakerRegular,
  BookRegular,
  BotRegular,
  BrainCircuitRegular,
  ChatRegular,
  ClockRegular,
  CloudArrowDownRegular,
  CubeRegular,
  DataBarVerticalRegular,
  DesktopRegular,
  DocumentBulletListRegular,
  DocumentRegular,
  GlobeRegular,
  GridRegular,
  HardDriveRegular,
  ImageEditRegular,
  ImageSparkleRegular,
  InfoRegular,
  PlayCircleRegular,
  PlayRegular,
  ScanTextRegular,
  SettingsRegular,
  Speaker2Regular,
  TableRegular,
  TasksAppRegular,
  WrenchRegular,
} from "@fluentui/react-icons";
import { createElement, type ReactElement } from "react";
import { OCR_TAB_LABEL } from "../utils/ocrText";
import { SD_CPP_RUNTIME_ID } from "../utils/playground";
import type { RuntimeNeed } from "../utils/runtimeGuards";
import { SHERPA_RUNTIME_ID } from "../utils/speech";
import { UPSCALE_TAB_LABEL } from "../utils/upscaleText";

export interface RouteMeta {
  /** Stable key for lookups (`childrenOf`, `routeById`) and for the landing's facts. */
  id: string;
  /** Absolute path pattern; a `:name` segment is a parameter. */
  path: string;
  /** Label in the sidebar, on landing cards and in breadcrumbs. */
  title: string;
  icon: ReactElement;
  /** One line shown on a landing card. */
  description: string;
  /** The runtime the area needs. The sidebar item is locked while it is missing. */
  needs?: RuntimeNeed;
  /**
   * The breadcrumb shows `title` instead of the decoded parameter. For an item whose parameter is an
   * opaque id: the page names the item with `useBreadcrumbLabel` once it loads, so the id never shows.
   */
  titleCrumb?: boolean;
  /**
   * The query string the parent crumb links to, for a page opened from a list that keeps its view in the URL
   * (a Hugging Face OCR model opens back on the Hugging Face view of the Playground models page).
   */
  parentQuery?: string;
  /** Sub-pages of this route. A section's children are the cards on its landing. */
  children?: RouteMeta[];
}

/** Overview has no landing of its own; it is the app's home page, the path `/`. */
export const OVERVIEW_ROUTE: RouteMeta = {
  id: "overview",
  path: "/",
  title: "Overview",
  icon: createElement(GridRegular),
  description: "Server state, installed models and recent generation speeds.",
};

const MODELS_ROUTE: RouteMeta = {
  id: "models",
  path: "/models",
  title: "Models",
  icon: createElement(CubeRegular),
  description: "Install, browse and manage the models GenieX runs.",
  // No `needs` on any Models page: every page opens without the GenieX CLI. The actions that need the
  // CLI (load, download, delete) are disabled on the page with the reason, not locked here.
  children: [
    {
      id: "models-local",
      path: "/models/local",
      title: "Installed models",
      icon: createElement(HardDriveRegular),
      description: "Models installed on this device, ready to load into GenieX.",
      children: [
        {
          id: "models-local-detail",
          path: "/models/local/:repoId",
          title: "Model",
          icon: createElement(HardDriveRegular),
          description: "One installed model.",
        },
      ],
    },
    {
      id: "models-playground",
      path: "/models/playground",
      title: "Playground models",
      icon: createElement(BeakerRegular),
      description:
        "Image, speech and OCR models for the Playground: the recommended ones, or Hugging Face models for OCR and the image tools, and the speech models of the sherpa-onnx releases.",
      children: [
        {
          id: "models-playground-detail",
          path: "/models/playground/:group/:modelId",
          title: "Model",
          icon: createElement(BeakerRegular),
          description: "One Playground model: its files, starting settings and model card.",
          // The page names the crumb with the model's name once the catalog has loaded.
          titleCrumb: true,
        },
        {
          id: "models-playground-hub-ocr",
          path: "/models/playground/ocr/hub/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description: "One Hugging Face model for OCR: its files, its support and its model card.",
          parentQuery: "?source=huggingface&tool=ocr",
        },
        {
          id: "models-playground-hub-text-to-image",
          path: "/models/playground/imageGeneration/hub/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One Hugging Face model for text to image: its files, its support and its model card.",
          parentQuery: "?source=huggingface&tool=imageGeneration",
        },
        {
          id: "models-playground-hub-image-to-image",
          path: "/models/playground/imageToImage/hub/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One Hugging Face model for image to image: its files, its support and its model card.",
          parentQuery: "?source=huggingface&tool=imageToImage",
        },
        {
          id: "models-playground-hub-speech",
          path: "/models/playground/stt/hub/:assetName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One speech to text model from the sherpa-onnx releases: its files, its engine and its release page.",
          // The page names the crumb with the model's name once the release list has loaded.
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=stt",
        },
        {
          id: "models-playground-hub-text-to-speech",
          path: "/models/playground/tts/hub/:assetName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One text to speech model from the sherpa-onnx releases: its files, its engine and its release page.",
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=tts",
        },
        {
          id: "models-playground-hub-audio-to-audio",
          path: "/models/playground/audioToAudio/hub/:assetName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One clean up or split model from the sherpa-onnx releases: its files, its engine and its release page.",
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=audioToAudio",
        },
        {
          id: "models-playground-hub-upscale",
          path: "/models/playground/upscale/hub/:fileName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One upscaling model from the Hugging Face repo: its files, its scale and its model card.",
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=upscale",
        },
      ],
    },
    {
      id: "models-huggingface",
      path: "/models/huggingface",
      title: "Hugging Face",
      icon: createElement(CloudArrowDownRegular),
      description: "Search Hugging Face and download GGUF models to this device.",
      children: [
        {
          id: "models-huggingface-detail",
          path: "/models/huggingface/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description: "One Hugging Face model.",
        },
      ],
    },
    {
      id: "models-aihub",
      path: "/models/aihub",
      title: "Qualcomm AI Hub",
      icon: createElement(BookRegular),
      description: "Browse the Qualcomm AI Hub catalog and download its assets.",
      children: [
        {
          id: "models-aihub-detail",
          path: "/models/aihub/:id",
          title: "Model",
          icon: createElement(BookRegular),
          description: "One Qualcomm AI Hub model.",
        },
      ],
    },
  ],
};

const BENCHMARKS_ROUTE: RouteMeta = {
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

const SETTINGS_ROUTE: RouteMeta = {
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
      description: "Startup and tray, updates and the GenieX server.",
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

const PLAYGROUND_ROUTE: RouteMeta = {
  id: "playground",
  path: "/playground",
  title: "Playground",
  icon: createElement(BeakerRegular),
  description: "Image, speech, upscaling and OCR tools.",
  children: [
    {
      id: "playground-text-to-image",
      path: "/playground/text-to-image",
      title: "Text to image",
      icon: createElement(ImageSparkleRegular),
      description: "Generate an image from a text prompt with stable-diffusion.cpp.",
      needs: SD_CPP_RUNTIME_ID,
    },
    {
      id: "playground-image-to-image",
      path: "/playground/image-to-image",
      title: "Image to image",
      icon: createElement(ImageEditRegular),
      description: "Redraw a picture from a prompt, or edit it with instructions.",
      needs: SD_CPP_RUNTIME_ID,
    },
    {
      id: "playground-image-upscaling",
      path: "/playground/image-upscaling",
      title: UPSCALE_TAB_LABEL,
      icon: createElement(ArrowMaximizeRegular),
      description: "Enlarge a picture 4x with an upscaling model, on the CPU.",
      needs: SD_CPP_RUNTIME_ID,
    },
    {
      id: "playground-ocr",
      path: "/playground/ocr",
      title: OCR_TAB_LABEL,
      icon: createElement(ScanTextRegular),
      description: "Read the text in a picture with a vision-language model.",
      needs: "cli",
    },
    {
      id: "playground-audio",
      path: "/playground/audio",
      title: "Audio",
      icon: createElement(Speaker2Regular),
      description:
        "Transcribe speech, speak text aloud, or clean up or split a recording, on the CPU.",
      needs: SHERPA_RUNTIME_ID,
    },
  ],
};

/** Top-level sections in sidebar order. The first entry is the Overview. */
export const ROUTES: RouteMeta[] = [
  OVERVIEW_ROUTE,
  MODELS_ROUTE,
  {
    id: "chat",
    path: "/chat",
    title: "Chat",
    icon: createElement(ChatRegular),
    description: "Talk to a loaded model, with text, images and audio.",
    children: [
      // Before `chat-conversation`: the route matcher takes the first match, and `history` would read as a session id.
      {
        id: "chat-history",
        path: "/chat/history",
        title: "All conversations",
        icon: createElement(ChatRegular),
        description: "Every chat, searchable, grouped by date.",
      },
      {
        id: "chat-conversation",
        path: "/chat/:sessionId",
        title: "Conversation",
        icon: createElement(ChatRegular),
        description: "One conversation with a loaded model.",
      },
    ],
  },
  {
    id: "dispatch",
    path: "/dispatch",
    title: "Dispatch",
    icon: createElement(BotRegular),
    description: "Long-running conversations LocalGenie works on in the background.",
    children: [
      // Before `dispatch-task`: the route matcher takes the first match, and `history` and `schedules` would read as
      // conversation ids.
      {
        id: "dispatch-history",
        path: "/dispatch/history",
        title: "All conversations",
        icon: createElement(BotRegular),
        description: "Every Dispatch conversation, searchable, grouped by date.",
      },
      {
        id: "dispatch-schedules",
        path: "/dispatch/schedules",
        title: "Schedules",
        icon: createElement(ClockRegular),
        description: "Conversations Dispatch starts on a timer, while LocalGenie is open.",
      },
      {
        id: "dispatch-task",
        path: "/dispatch/:taskId",
        title: "Conversation",
        icon: createElement(BotRegular),
        description: "One Dispatch conversation: its transcript and plan.",
        // The page names the crumb with the conversation's first message once it has loaded, so the id never shows.
        titleCrumb: true,
      },
    ],
  },
  PLAYGROUND_ROUTE,
  BENCHMARKS_ROUTE,
  SETTINGS_ROUTE,
];
