import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { MainLayout, SetupLayout } from "./components/shell/Layouts/Layouts";
import SetupGuard from "./components/shell/SetupGuard";
import OverviewPage from "./pages/OverviewPage/OverviewPage";
import { audioTaskUrl } from "./utils/audioTask";

// Every page except the Overview loads on its first visit (its own chunk). The layouts' Suspense shows a
// placeholder in the page area only. Overview and the shell stay in the main bundle.
const AihubModelsPage = lazy(() => import("./pages/AihubModelsPage/AihubModelsPage"));
const BenchmarkPage = lazy(() => import("./pages/BenchmarkPage/BenchmarkPage"));
const BenchmarksLandingPage = lazy(
  () => import("./pages/BenchmarksLandingPage/BenchmarksLandingPage"),
);
const BenchmarkCompare = lazy(() => import("./pages/benchmark/BenchmarkCompare/BenchmarkCompare"));
const BenchmarkPrompts = lazy(() => import("./pages/benchmark/BenchmarkPrompts/BenchmarkPrompts"));
const BenchmarkRun = lazy(() => import("./pages/benchmark/BenchmarkRun/BenchmarkRun"));
const BenchmarkRunDetail = lazy(
  () => import("./pages/benchmark/BenchmarkRunDetail/BenchmarkRunDetail"),
);
const BenchmarkRunItem = lazy(() => import("./pages/benchmark/BenchmarkRunItem/BenchmarkRunItem"));
const BenchmarkRuns = lazy(() => import("./pages/benchmark/BenchmarkRuns/BenchmarkRuns"));
const BenchmarkSuites = lazy(() => import("./pages/benchmark/BenchmarkSuites/BenchmarkSuites"));
const ChatHistoryPage = lazy(() => import("./pages/ChatHistoryPage/ChatHistoryPage"));
const ChatPage = lazy(() => import("./pages/ChatPage/ChatPage"));
const DispatchHistoryPage = lazy(() => import("./pages/DispatchHistoryPage/DispatchHistoryPage"));
const DispatchPage = lazy(() => import("./pages/DispatchPage/DispatchPage"));
const DispatchSchedulesPage = lazy(
  () => import("./pages/DispatchSchedulesPage/DispatchSchedulesPage"),
);
const HubModelsPage = lazy(() => import("./pages/HubModelsPage/HubModelsPage"));
const LocalModelsBrowserPage = lazy(
  () => import("./pages/LocalModelsBrowserPage/LocalModelsBrowserPage"),
);
const ModelsLandingPage = lazy(() => import("./pages/ModelsLandingPage/ModelsLandingPage"));
const AihubModelDetail = lazy(() => import("./pages/models/AihubModelDetail/AihubModelDetail"));
const HubImageModelDetail = lazy(
  () => import("./pages/models/HubImageModelDetail/HubImageModelDetail"),
);
const HubModelDetail = lazy(() => import("./pages/models/HubModelDetail/HubModelDetail"));
const HubOcrModelDetail = lazy(() => import("./pages/models/HubOcrModelDetail/HubOcrModelDetail"));
const HubSpeechModelDetail = lazy(
  () => import("./pages/models/HubSpeechModelDetail/HubSpeechModelDetail"),
);
const HubUpscaleModelDetail = lazy(
  () => import("./pages/models/HubUpscaleModelDetail/HubUpscaleModelDetail"),
);
const PlaygroundLandingPage = lazy(
  () => import("./pages/PlaygroundLandingPage/PlaygroundLandingPage"),
);
const PlaygroundModelDetail = lazy(
  () => import("./pages/PlaygroundModelDetail/PlaygroundModelDetail"),
);
const PlaygroundModelsPage = lazy(
  () => import("./pages/PlaygroundModelsPage/PlaygroundModelsPage"),
);
const PlaygroundSectionPage = lazy(
  () => import("./pages/PlaygroundSectionPage/PlaygroundSectionPage"),
);
const SettingsInferenceLandingPage = lazy(
  () => import("./pages/SettingsInferenceLandingPage/SettingsInferenceLandingPage"),
);
const SettingsLandingPage = lazy(() => import("./pages/SettingsLandingPage/SettingsLandingPage"));
const SettingsSectionPage = lazy(() => import("./pages/SettingsSectionPage/SettingsSectionPage"));
const SetupModelPage = lazy(() => import("./pages/SetupModelPage/SetupModelPage"));
const SetupRuntimePage = lazy(() => import("./pages/SetupRuntimePage/SetupRuntimePage"));
const SetupWelcomePage = lazy(() => import("./pages/SetupWelcomePage/SetupWelcomePage"));

/**
 * Single source of truth for the route tree. All route definitions live here; `App.tsx` only mounts
 * providers, global listeners and this component. The route metadata (titles, icons, landing cards)
 * is in `navigation/routes.ts` and must match these paths.
 *
 * Each main section has a landing page at its own path; sub-pages sit below it and show breadcrumbs.
 * - `/` Overview
 * - `/models` landing, `/models/playground` Playground models (no runtime needed), `/models/playground/:group/:modelId`
 *   one Playground model, `/models/playground/ocr/hub/:repoId` one Hugging Face model for OCR (`/models/playground/imageGeneration/hub/:repoId` and `imageToImage/hub/:repoId` for the image tools, `stt/hub/:assetName`, `tts/hub/:assetName` and `audioToAudio/hub/:assetName` one sherpa-onnx speech model, `upscale/hub/:fileName` one upscaling model file), `/models/local` installed models, `/models/local/:repoId` one installed model
 * - `/models/huggingface` Hugging Face browser, `/models/huggingface/:repoId` its detail
 * - `/models/aihub` Qualcomm AI Hub catalog, `/models/aihub/:id` its detail
 * - `/chat` default content, `/chat/history` every chat, `/chat/:sessionId` one conversation
 * - `/dispatch` the landing (recent conversations and the message field that starts one), `/dispatch/history` every
 *   conversation, `/dispatch/schedules` the schedules, `/dispatch/:taskId` one conversation
 * - `/playground` landing, `/playground/text-to-image|image-to-image|image-upscaling|ocr|audio` one tool each; the old
 *   `speech-to-text|text-to-speech|audio-to-audio` paths redirect to `audio` with `?task=`
 * - `/settings` landing, `/settings/app|runtimes|tools|logs|about` one page each, `/settings/inference` its landing and
 *   `/settings/inference/all|per-model|dispatch` one page each
 * - `/benchmarks` landing, `/benchmarks/prompts|suites|run|runs|compare` (benchmark sub-pages share one frame),
 *   `/benchmarks/prompts/new|:promptId` and `/benchmarks/suites/new|:suiteId` open their form in a drawer over the list,
 *   `/benchmarks/run/:suiteId`,
 *   `/benchmarks/runs/:runId` (one item each)
 * - `/setup` redirects to `/setup/welcome`; the first-run guide's steps `/setup/welcome|runtime|model` share a full-screen layout outside the shell
 * Route paths are absolute, even under a parent path: `navigation/routePaths.test.ts` compares them with
 * the route table as written.
 */
export default function Navigation() {
  return (
    <Routes>
      <Route path="/setup" element={<Navigate to="/setup/welcome" replace />} />
      <Route element={<SetupLayout />}>
        <Route path="/setup/welcome" element={<SetupWelcomePage />} />
        <Route path="/setup/runtime" element={<SetupRuntimePage />} />
        <Route path="/setup/model" element={<SetupModelPage />} />
      </Route>
      {/* The shell opens only once the first-run check has run: the setup guide comes first when it is due. */}
      <Route element={<SetupGuard />}>
        <Route element={<MainLayout />}>
          <Route path="/" element={<OverviewPage />} />
          {/* The pages below open without the GenieX CLI. The actions that need it (load, download, delete, run, send) are disabled on them. */}
          <Route path="/models" element={<ModelsLandingPage />} />
          <Route path="/models/playground" element={<PlaygroundModelsPage />} />
          <Route path="/models/playground/ocr/hub/:repoId" element={<HubOcrModelDetail />} />
          <Route
            path="/models/playground/imageGeneration/hub/:repoId"
            element={<HubImageModelDetail group="imageGeneration" />}
          />
          <Route
            path="/models/playground/imageToImage/hub/:repoId"
            element={<HubImageModelDetail group="imageToImage" />}
          />
          <Route
            path="/models/playground/stt/hub/:assetName"
            element={<HubSpeechModelDetail tool="stt" />}
          />
          <Route
            path="/models/playground/tts/hub/:assetName"
            element={<HubSpeechModelDetail tool="tts" />}
          />
          <Route
            path="/models/playground/audioToAudio/hub/:assetName"
            element={<HubSpeechModelDetail tool="audioToAudio" />}
          />
          <Route
            path="/models/playground/upscale/hub/:fileName"
            element={<HubUpscaleModelDetail />}
          />
          <Route path="/models/playground/:group/:modelId" element={<PlaygroundModelDetail />} />
          <Route path="/models/local" element={<LocalModelsBrowserPage />} />
          <Route path="/models/local/:repoId" element={<HubModelDetail isLocal />} />
          <Route path="/models/huggingface" element={<HubModelsPage />} />
          <Route path="/models/huggingface/:repoId" element={<HubModelDetail isLocal={false} />} />
          <Route path="/models/aihub" element={<AihubModelsPage />} />
          <Route path="/models/aihub/:id" element={<AihubModelDetail />} />
          <Route path="/chat" element={<ChatPage />} />
          {/* Before `/chat/:sessionId`, so `history` is not read as a conversation id. */}
          <Route path="/chat/history" element={<ChatHistoryPage />} />
          <Route path="/chat/:sessionId" element={<ChatPage />} />
          <Route path="/dispatch" element={<DispatchPage />} />
          <Route path="/dispatch/history" element={<DispatchHistoryPage />} />
          <Route path="/dispatch/schedules" element={<DispatchSchedulesPage />} />
          <Route path="/dispatch/:taskId" element={<DispatchPage />} />
          <Route path="/benchmarks">
            <Route index element={<BenchmarksLandingPage />} />
            {/* The sub-pages share one frame (padding, scrolling); the landing sits outside it. */}
            <Route element={<BenchmarkPage />}>
              <Route path="/benchmarks/prompts" element={<BenchmarkPrompts />} />
              {/* The list opens the form in a drawer: `new` has no id, so its params are empty. */}
              <Route path="/benchmarks/prompts/new" element={<BenchmarkPrompts />} />
              <Route path="/benchmarks/prompts/:promptId" element={<BenchmarkPrompts />} />
              <Route path="/benchmarks/suites" element={<BenchmarkSuites />} />
              <Route path="/benchmarks/suites/new" element={<BenchmarkSuites />} />
              <Route path="/benchmarks/suites/:suiteId" element={<BenchmarkSuites />} />
              <Route path="/benchmarks/run" element={<BenchmarkRun />} />
              <Route path="/benchmarks/run/:suiteId" element={<BenchmarkRunItem />} />
              <Route path="/benchmarks/runs" element={<BenchmarkRuns />} />
              <Route path="/benchmarks/runs/:runId" element={<BenchmarkRunDetail />} />
              <Route path="/benchmarks/compare" element={<BenchmarkCompare />} />
            </Route>
          </Route>
          <Route path="/playground" element={<PlaygroundLandingPage />} />
          <Route
            path="/playground/text-to-image"
            element={<PlaygroundSectionPage routeId="playground-text-to-image" />}
          />
          <Route
            path="/playground/image-to-image"
            element={<PlaygroundSectionPage routeId="playground-image-to-image" />}
          />
          <Route
            path="/playground/image-upscaling"
            element={<PlaygroundSectionPage routeId="playground-image-upscaling" />}
          />
          <Route
            path="/playground/ocr"
            element={<PlaygroundSectionPage routeId="playground-ocr" />}
          />
          <Route
            path="/playground/audio"
            element={<PlaygroundSectionPage routeId="playground-audio" />}
          />
          {/* The three audio tools before the Audio tool: each opens it on its task. */}
          <Route
            path="/playground/speech-to-text"
            element={<Navigate to={audioTaskUrl("transcribe")} replace />}
          />
          <Route
            path="/playground/text-to-speech"
            element={<Navigate to={audioTaskUrl("speak")} replace />}
          />
          <Route
            path="/playground/audio-to-audio"
            element={<Navigate to={audioTaskUrl("enhance")} replace />}
          />
          <Route path="/benchmark" element={<Navigate to="/benchmarks" replace />} />
          <Route path="/prompt-benchmark/*" element={<Navigate to="/benchmarks" replace />} />
          <Route path="/settings" element={<SettingsLandingPage />} />
          <Route path="/settings/app" element={<SettingsSectionPage routeId="settings-app" />} />
          <Route
            path="/settings/runtimes"
            element={<SettingsSectionPage routeId="settings-runtimes" />}
          />
          <Route path="/settings/inference" element={<SettingsInferenceLandingPage />} />
          <Route
            path="/settings/inference/all"
            element={<SettingsSectionPage routeId="settings-inference-all" />}
          />
          <Route
            path="/settings/inference/per-model"
            element={<SettingsSectionPage routeId="settings-inference-per-model" />}
          />
          <Route
            path="/settings/inference/dispatch"
            element={<SettingsSectionPage routeId="settings-inference-dispatch" />}
          />
          <Route
            path="/settings/tools"
            element={<SettingsSectionPage routeId="settings-tools" />}
          />
          <Route path="/settings/logs" element={<SettingsSectionPage routeId="settings-logs" />} />
          <Route
            path="/settings/about"
            element={<SettingsSectionPage routeId="settings-about" />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
