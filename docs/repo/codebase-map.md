# Codebase map

Snapshot: last verified commit: `c56ad03`. The 2026-12-23 pass re-read the Store channel, data root, notifications, startup status, download discard, CLI discovery and install diagnostics. Earlier facts were checked at `3d4a8ef`; items not re-checked are marked (unverified). Sync cursor: `.claude/knowledge-sync.state`. Known limits: README.md (Known issues). App checks still to do: `manual-checklist.md` (local, gitignored).

## Contents
1. [Stack](#stack)
2. [Layout](#layout)
3. [Frontend](#frontend)
4. [Backend](#backend)
5. [Events](#events)
6. [IPC contract](#ipc-contract)
7. [Key flows](#key-flows)
8. [Dispatch](#dispatch)
9. [Native tools](#native-tools)
10. [Playground tools](#playground-tools)
11. [MCP servers](#mcp-servers)
12. [Background running](#background-running)
13. [Exit prompt](#exit-prompt)
14. [Notifications](#notifications)
15. [App updater and release](#app-updater-and-release)
16. [Setup guide](#setup-guide)
17. [Invariants and gotchas](#invariants-and-gotchas)
18. [Limits and constants](#limits-and-constants)
19. [Tests](#tests)
20. [Technical debt](#technical-debt)
21. [Docs/agents landscape](#docsagents-landscape)
22. [Known doc drift](#known-doc-drift)

Other repo notes hold the detail: `db-architecture.md` (columns), `geniex-server-behaviour.md`, `ui-guidelines.md`, `code-quality.md`, `release.md`, `runtime-compatibility.md`, `project-overview.md`.

## Stack
- App: Tauri 2 desktop app, Windows ARM64 primary. Identifier `com.localgenie.app`. Version 1.0.0 in `package.json`, `src-tauri/Cargo.toml` and `tauri.conf.json`. Vite dev port 1420 (HMR 1421 with a host).
- Two builds, one code base: the direct NSIS installer (GitHub release, self-updating) and the Microsoft Store MSIX package (`channel` `store`). See "Distribution channel" under App updater and release.
- Frontend: React 19; TypeScript 7.1 (`npm run check`); Vite 8 + `@vitejs/plugin-react` 6; Fluent UI v9 (`@fluentui/react-components` ^9.62, `@fluentui/react-charts`); zustand 5; react-router-dom 7 (MemoryRouter); react-markdown 10 + rehype-highlight 7; vitest 5; Biome 2.
- Tauri pins: crate `tauri` 2 (lock 2.13.1); npm `@tauri-apps/api` and `@tauri-apps/cli` `~2.13.0`; plugin npm pins must match the crate plugins (`plugin-notification` `~2.8.0`, `plugin-updater` `~2.14.0`, `plugin-process` `~2.4.0`, `plugin-shell` `^2.2.2`). Tauri refuses to build when npm and crate minors differ.
- Rust: sea-orm 2 (`sqlx-sqlite`; raw SQL via `*_raw`), reqwest 0.13 (`native-tls`), tokio 1, sysinfo 0.33, image 0.25 (jpeg, png, webp), zip 9 (`deflate` only), bzip2 0.6, prost 0.14 (protox 0.10 and prost-build 0.14 compile `src-tauri/proto/*.proto` in `build.rs`; no `protoc`), rmcp 3.9 (MCP client), pdf-extract 0.12, dom_smoothie 0.19 (Readability), dom_query 0.29 (`markdown`; htmd rejected, it would add a second html5ever), flate2, encoding_rs, url, uuid, sha2, base64.
- Plugins: shell (`open` only, scoped to mailto, tel, http(s), the Store listing and `ms-settings:notifications`; see `tauri.conf.json`), dialog, notification (`notification:default`; the Rust side calls it on the direct channel, the frontend does not import it), updater 2 (`native-tls`, `system-proxy`, `zip`; no rustls, it needs clang on Windows ARM64), process, autostart and single-instance (desktop only).
- Windows only: `windows` 0.61 (IP Helper, performance counters: `port_owners.rs`, `system_usage.rs`); `windows-062` (with `ApplicationModel`) for `startup_task.rs` and `webview2-com` 0.39 for `commands/tools/web/render/webview.rs`; `tauri-winrt-notification` `~0.8.1` (approval toast and Store notices, `toast.rs`); kernel32 package queries (`distribution.rs`, declared with `extern`).
- Profiles: dev `opt-level = 2` for dependencies; release `panic = "unwind"` (a PDF reader panic ends one tool call).
- Bundle: direct build NSIS only (currentUser install, hooks `src-tauri/windows/hooks.nsh`; updater install mode `passive`). Store build: MSIX from `scripts/build-msix.mjs` (`npm run msix:build`), identity and StartupTask in `src-tauri/gen/windows/bundle.config.json`; steps in `docs/repo/release.md`.
- Window: frameless, created hidden (`background::init` shows it unless `--minimized`), custom chrome `shell/TitleBar`.
- CSP (`tauri.conf.json`): `default-src 'self'; connect-src 'self' ipc: http://ipc.localhost https://huggingface.co http://127.0.0.1:* ws://127.0.0.1:*; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'`. Rust HTTP is outside CSP. Test: `utils/contentSecurityPolicy.test.ts`.
- Capabilities (`capabilities/default.json`, window `main` only): window controls, `shell:allow-open` (the scope above), `dialog:allow-open|save`, `notification:default`, `updater:default`, `process:allow-restart`.
- Ports: GenieX main server 18181 (`DEFAULT_PORT`; setting range 1024 to 65535); tool server 18182.
- Shipped data: `src-tauri/probe-assets/` (red-96.png, one-two-three.wav), `src-tauri/testdata/aihub/`, `shared/thinking-patterns.json` and `thinking-cases.json`.
- No `.nvmrc` or `engines` field: no Node version is documented (unverified).

## Layout
```
src/            App.tsx (scaffolding only), main.tsx, Navigation.tsx (the only route table)
  navigation/   route metadata (routes, modelRoutes, benchmarkRoutes, settingsRoutes, playgroundRoutes, routeMeta, routeUtils)
  components/   shell, chat, dispatch, playground, models, settings, benchmark, overview, setup, ui (shared), ToolRun, ModelSettings
  pages/        one folder per route page; landings; setup steps
  hooks/        React hooks; useTauriEvent (hooks/index.ts) is the only event hook
  stores/       zustand stores (state and setters; listeners live in *Runtime components)
  services/     the only invoke() and event-API callers; dispatchRunner/ is a folder
  utils/        pure rules and copy; *.test.ts beside most files
  types/        one file per domain
src-tauri/src/  lib.rs (startup, handler list), main.rs, commands/ (one domain per module or folder), entities/ (one file per table),
                migrations/ (42), gguf/, model_settings.rs, model_capabilities.rs, ram_estimate.rs, tray.rs, approval_toast.rs, toast.rs, aihub_proto.rs
shared/         JSON read by TypeScript and Rust; public/theme-boot.js (theme before first paint; key localgenie.theme)
scripts/        version, release, release notes, updater test; .github/workflows/ (ci, release, release-notes)
```
Folder rule: a component with its own styling is a folder named after it, with `X.tsx` and `X.css`.

## Frontend
### Boot and shell
- `main.tsx`: `ThemedProvider` (Fluent `webLightTheme`|`webDarkTheme`) in `ErrorBoundary`; the provider takes the CSP nonce (`utils/cspNonce.ts`).
- `App.tsx`: MemoryRouter > `AppBootstrap` > `Navigation` + `Toaster` (`app-toaster`) + `ToastRegistrar` + `DownloadRuntime` (download pipeline, mounted once).
- `AppBootstrap`: one-time reads, no listeners (runtime list, sessions summaries, models, server status, chipset, sidebar, theme, setup decision, Dispatch skills, memory, schedules, then the scheduler starts, reply stats, tool settings, MCP list). Four named startup steps (`setup`, `conversations`, `models`, `server`; `utils/startupSteps.ts`) run through `startupStore`; a failed step keeps its error and Try again.
- `SetupGuard` shows `shell/StartupStatus/` (the step the app is on) while the first-run check is pending, instead of the shell.
- `Navigation.tsx`: the only route declarations; every page except Overview is `lazy`; `SetupLayout` for `/setup/*`, `SetupGuard` > `MainLayout` for the rest.
- `MainLayout`: TitleBar, Sidebar, Header, Breadcrumbs (portal actions slot), `<Outlet/>`, and runtimes that keep work going on every page: `ChatRuntime`, `PlaygroundRuntime`, `BenchmarkRuntime`, `McpRuntime`, `AppUpdateRuntime`, `RuntimeUpdateRuntime`, `TrayStatusRuntime`, `ApprovalToastRuntime`; guards `CloseGuard`, `ExitGuard`, `DispatchResumeGuard`; `ToolApprovalDialog`.
- Sidebar: Overview, Models (count), Chat, Dispatch (running and queued badge; attention colour when one needs you), Playground, Benchmarks, Settings. 240 px or 56 px rail (`sidebar_collapsed`). Header: model selector (chat or Playground), connection badge, Downloads drawer.
- Page content is capped at 80% of width, centred above 1600 px.

### Routes (`Navigation.tsx`; `routePaths.test.ts` checks the table against it)
| Path | Page |
|---|---|
| `/` | Overview |
| `/models`, `/models/local`, `/models/local/:repoId` | Models landing; installed GenieX models; installed model detail |
| `/models/huggingface[/:repoId]`, `/models/aihub[/:id]` | Hugging Face browser and detail; AI Hub catalog and detail |
| `/models/playground[/:group/:modelId]` | Playground models (`?source=huggingface`); curated detail |
| `/models/playground/{ocr,imageGeneration,imageToImage}/hub/:repoId`, `…/{stt,tts,audioToAudio}/hub/:assetName`, `…/upscale/hub/:fileName` | Hub detail per Playground kind |
| `/chat`, `/chat/history`, `/chat/:sessionId` | start page; history; conversation |
| `/dispatch`, `/dispatch/history`, `/dispatch/schedules`, `/dispatch/:taskId` | Dispatch landing, history, schedules, conversation |
| `/playground`, `/playground/{text-to-image,image-to-image,image-upscaling,ocr,audio}` | landing and tools; `speech-to-text`, `text-to-speech`, `audio-to-audio` redirect to `audio?task=` |
| `/benchmarks` with `prompts`, `suites`, `run`, `runs`, `compare` (and `new`, `:id`, `run/:suiteId`, `runs/:runId`) | Benchmarks sections; forms are drawers |
| `/settings` with `app`, `runtimes`, `tools`, `logs`, `about`; `/settings/inference` with `all`, `per-model`, `dispatch` | Settings sections |
| `/setup`, `/setup/{welcome,runtime,model}` | first-run guide |
| `/benchmark`, `/prompt-benchmark/*`, `*` | redirect to `/benchmarks`; `*` to `/` |

Gone: `/models/browse`, `/models/:repoId`, `RuntimeGuard` (no route is guarded by the CLI; controls are locked, see Runtime locks).

### Navigation and landings
- `navigation/routes.ts` and the section files (type `RouteMeta` in `routeMeta.ts`) drive sidebar items, landing cards (`childrenOf`) and breadcrumbs (`routeUtils.ts`). `useBreadcrumbLabel` sets the last crumb.
- Landings use `ui/SectionLanding`: Models, Settings, Inference, Benchmarks, Playground; chat start is `ChatWelcome`; Overview is `pages/OverviewPage`.

### Stores (state and setters)
| Store | Holds |
|---|---|
| `modelStore` | `compute` (next load), `loadedCompute`, `loadedContext`, `serverPort`, `serverOptions`, `chipset`, `cliInstalled` (null until read), `selectorOpen` |
| `chatStore` | sessions and messages; `messagesLoaded`, `messageCount`; `activeStream`, `compactingSessionId`, `toolRunSessionId`; `ensureMessagesLoaded` |
| `dispatchStore`, `dispatchSkillStore`, `dispatchMemoryStore`, `dispatchScheduleStore` | Dispatch conversations (`runningTaskId`), skills, memory, schedules |
| `downloadStore` | drawer entries: GGUF, AI Hub zip, `runtime:<id>`, `playground:<id>`; `enqueue`, `enqueueAihub`, `enqueueRuntime`, `requeue`, retry fields |
| `toolStore`, `toolApprovalStore`, `toolJobStore`, `toolScopeStore` | tool states `off|ask|on`, folders, search sources, chat switches, grants, Dispatch states; approvals; running calls; Chat or Dispatch scope |
| `mcpStore` | MCP servers by id, `busyIds`, `applyStatus` |
| `playgroundStore`, `speechStore`, `ocrStore`, `upscaleHubStore`, `speechHubStore`, `hubListStore`, `hubBrowseStore`, `ocrHubBrowseStore`, `imageHubBrowseStore` | per tool: catalog, selection, form, running job, last result; `resetXWork` |
| `runtimeStore` | installed runtimes, `updateChecks`, `removingIds` |
| `ramEstimateStore`, `benchmarkRunStore`, `benchmarkUiStore` | stored RAM per model; active run; Runs and Compare UI |
| `backgroundStore`, `runtimeNoticeStore`, `appUpdateStore`, `replyStatsStore`, `serverSettingsStore`, `themeStore`, `setupStore`, `sidebarStore`, breadcrumb stores | tray and autostart; notices; app update; reply stats; server; theme; first run; sidebar; breadcrumbs |
| `notificationSettingsStore`, `startupStore`, `startupTaskStore` | the notifications master switch and runtime notice switch; the startup steps (`runStep`, `retryStep`); the Store Start with Windows entry (`unavailable` hides the row) |

### Services and helpers
- Invoke wrappers: `geniex.ts` (CLI, server, chat, logs), `modelLoad.ts` (load, reload, unload; refuses during a tool model swap), `models.ts`, `modelRam.ts`, `ramHeadroom.ts`, `database.ts` (sessions, messages, preferences, model settings), `download.ts`, `aihub.ts`, `dispatch*.ts` and `dispatchRunner/`, `chatSend.ts`, `chatRun.ts`, `chatHistory.ts`, `chatCompaction.ts`, `compaction.ts`, `tools.ts` (the only tool wrapper), `toolGrants.ts`, `toolLoop.ts`, `toolCallRun.ts`, `appToolCalls.ts`, `playground.ts`, `runtimes.ts`, `mcp.ts`, `benchmark.ts`, `storage.ts`, `system.ts`, `background.ts`, `trayStatus.ts`, `approvalToast.ts`, `events.ts` (`listenEvent`), `window.ts`, `setup.ts`, `appUpdate.ts`.
- Not invoke wrappers: `hubApi.ts` (Hugging Face REST through `hubFetch`, 30 s timeout), `chatEvents.ts` (system lines), `microphone.ts` (`getUserMedia`), `notifications.ts` (`notifyResult` and `notify`: the master switch, then `notification_show`; never throws), `distribution.ts` (`getDistributionChannel`, read once per session; a failed read counts as `direct`), `appInfo.ts`, `fileDrop.ts`.
- `playgroundPageJob.ts`: Playground page jobs (image, speech) run through the tool swap manager (see Playground tools).
- `utils/dateTime.ts`: every date and time the UI shows (rules in `ui-guidelines.md`).
- Hooks: `useTauriEvent` (one listener per event); `useAsyncData` (`loading|ready|error`, `retry`; stale results dropped); `useOnlineStatus`, `useRetryWhenOnline`; `useLiveSystemMemory` (5 s while visible); `useConversationMessages`; `useFileInput`; `useChatSend`; `useRuntimeLocks`, `useCliLock`; `useRunningWork`.
- Settings save: `utils/autoSave.ts` `createAutoSaver` (`schedule`, `commit`, `flush` before leaving, `cancel`; one write queue). Server rows save on Enter or blur.
- Offline classifier: `utils/networkError.ts` `classifyNetworkError` gives `offline | rate-limited | timeout | other` (offline when `navigator.onLine` is false, or by text: `Failed to fetch`, `Failed to reach`, `Could not reach`).

### Runtime locks
- `utils/runtimeGuards.ts` (`lockedReason`, `cliActionReason`); text: "Needs the GenieX CLI. Install it in Settings > Runtimes."
- Locked controls: model load (all entry points), Remove, Clean cache, chat and Dispatch send, benchmark Run, Hub and AI Hub Download, OCR download and delete. Playground rows lock per tool without its runtime. An unread state locks nothing.

### Components (folders under `components/`)
- Chat: `ChatInput` (`ui/MessageComposer`, `FileComposer`, `AttachMenu`, `ToolsChip`), `ChatArea` > `chat/MessageList` (shared with Dispatch), `MessageBubble` (Retry on the last user message; Delete with everything after it), `ChatContextButton` (window = saved `nctx` else native capped at 8K; always an estimate), `ChatHeaderActions` (rename, `ChatSettingsDrawer`, Compact now), `ToolRun/`, `SystemEventLine` (never sent), `ThinkingBlock/`, `MissingFileBanner/`, `CompactionOverride/`.
- Model settings: `ModelSettings/` (`PerModelPage`, `sections/`), `ModelProfileCard/`; load-time settings are locked while the model is loaded.
- Dispatch: `components/dispatch/` (`DispatchLanding`, `NewConversation`, `ConversationView`, `DispatchInput`, `ToolActivityPanel`, `QuickReplies`, schedule components, `SkillsChip`, `MemorySuggestionsLine`).
- Playground: `PlaygroundRuntime/` (`usePlaygroundEvents`: the seven events for the app's lifetime), `ToolShell/` (stage, advanced bar, `ToolNotices`, `ToolComposer`), `ImageGeneration/`, `TextToImagePanel/`, `ImageToImagePanel/`, `ImageUpscalingPanel/`, `OcrPanel/`, `AudioPanel/`; selector `PlaygroundModelSelector` (nothing preselected); tab reset `usePlaygroundTabReset` (`RESET_WHEN_LEFT` typed per tool).
- Models: `ModelListRow/` (one row; data `utils/modelListRow.ts`), `InstalledModelRow`, `HubModelBrowser/` (`HubFacetPanel/`), `GGUFVariantList/`, `AihubBrowser/`, `PlaygroundHubList/`, `PlaygroundModelsCatalog/`, `ModelFilesSection/`, `ModelCardPanel/`, `ModelFacts/`, `ModelSpecSection/`, `CapabilitiesSection`.
- Download drawer: `DownloadDrawer/` (`useDownloadPipeline`, `downloadPipeline.ts`, `resumeDownload.ts`, `useDownloadAutoRetry`, `playgroundDownloads.ts`, `DownloadItemCard/`).
- Settings: `components/settings/` (`AppSettings`, `RuntimesCard/`, `ToolsSettings/` with `MediaTools/`, `McpServersCard/`, `AllowedFoldersCard/`, `SearchSourcesBlock/`; `CompactionGroup/`, `DispatchSamplingGroup/`, `DispatchContextGroup/`, `DispatchSkillsGroup/`, `DispatchMemoryGroup/`, `RamHeadroomGroup/`, `ServerLogsCard/`, `StorageGroup/`, `AboutSettings/`, `BackgroundRows/`, `NotificationRows/`). Pattern: `SettingsSection`, `SettingsRowCard`, `SettingsExpander`, `SettingsReset`; no save bars.
- Store-only rows (`channel === "store"`, `useDistributionChannel`): `AppUpdateRows/StoreUpdateRow` (links to the Store listing), `BackgroundRows/StartWithWindowsStoreRow`, `StorageGroup/StoreDataDeleteRow`. The direct build shows the updater and the registry autostart switch instead.
- Settings > Application & Runtime > Notifications (`NotificationRows`): master switch, runtime update notice switch, test notice, link to Windows notification settings.
- Overview: `components/overview/` (`NeedsYou/` answers a question with at most 4 options of at most 32 characters; `ContinueSection/`, `RecentActivity/`, `ThisPcCard/`, `ActiveWork/`, `ComingUp/`, `MakeSomething/`).
- Benchmarks: `components/benchmark/` (`SuiteRun/`, `BenchmarkRuntime/`, `Compare*`, `RunResponses/`, `BenchmarkList/`, forms as drawers).
- Setup: `components/setup/` (`RuntimeInstallCard`, `SetupFooter`, `SetupStepIndicator`).
- Shared UI: `components/ui/` (`FormDrawer`, `ConfirmDialog`, `RenameDrawer`, `OptionDropdown` (`""` is a real option), `MultiSelectDropdown`, `SegmentedControl`, `PickList`, `ChipPopover`, `CompactSlider`, `ItemRow`, `ItemRowMenu`, `ConversationLanding`, `ConversationHistory`, `ConversationMenu`, `MessageComposer`, `ContextButton`, `OverlayBar`, `OverlayPanel`, `RetryBlock`, `Skeletons`, `StateBlock`, `SectionLanding`, `Breadcrumbs`, `ImagePreviewDialog`, `MarkdownContent`, `Typography`, `LockedTooltip`, `InfoTooltip`, `HelpLabel`, `PageHeader`, `Pager`).

## Backend
### Startup (`lib.rs`)
- Data root (`commands/data_root.rs`, `app_data_root`): the package's `LocalState` on the Store channel, the Tauri app data folder otherwise. The cache root (`app_cache_root`) is `cache` under `LocalState` on the Store channel, else the Tauri cache folder. `<app data>` in these notes means the data root. Database `localGenie.db` (`DATABASE_FILE`) sits in it; `startup_database_path` renames a legacy `geniex.db` (with `-wal`, `-shm`) and falls back on failure. Migrations run next.
- Managed state: `AppState` (`server_process`, `tool_server_process`, `tool_server_port`, `keep_running_in_tray`), `DownloadRegistry`, `ReleaseCache`, `PlaygroundJobs`, `SpeechJobs`, `OcrJobs`, `SpeechReleaseCache`, `UpscaleHubCache`, `AihubCache`, `BenchmarkRunState`, `McpManager`, `LogStore`.
- Plugins: single-instance first (a second launch shows the window and exits); autostart with `--minimized`; updater and process under `#[cfg(desktop)]`.
- Startup work (failures logged): `interrupt_unfinished` (Dispatch tasks queued, running or needs-you become interrupted), `benchmark_files::sweep_orphans`, `sweep_stale_setup_files`, `start_enabled_servers` (MCP, background).
- Headless `LocalGenie.exe --uninstall-cleanup [--delete-data]` runs before the Tauri builder (`uninstall_cleanup.rs`); the NSIS PREUNINSTALL hook calls it. Log `%TEMP%\LocalGenie-uninstall.log`.
- Exit: `background::cleanup_children` (on `main` `Destroyed`, `app_exit`, `RunEvent::Exit`) stops the GenieX server, the tool server, Playground jobs and MCP servers (`kill_all_sync`).

### Module map (`commands/`)
| Module | Role |
|---|---|
| `models.rs` | `list_models` (`geniex list --format json`; stored rows without the CLI), `remove_model`, `clean_models` |
| `server.rs`, `tool_server.rs` | main `geniex serve` child; tool server (see GenieX server and model state) |
| `chat.rs`, `chat_helpers.rs`, `sse.rs`, `compaction.rs` | load, unload, streamed chat, think token; `SseLines` (the only SSE reader); compaction |
| `capabilities.rs`, `capability_scan/`, `model_capabilities.rs`, `model_settings.rs` | GGUF summary, context memory, settings scan, scan results, per-model settings |
| `ram_store.rs`, `model_ram.rs`, `ram_estimate.rs`, `gguf/` | RAM columns; GGUF header reader and KV-cache estimate |
| `download.rs`, `import.rs` | downloads with URL allowlist; GGUF and AI Hub import |
| `database/` | sessions, messages, message_delete, message_search, reply_stats, chat_errors, settings, preferences, downloaded_models, facets |
| `files.rs`, `attachments.rs`, `system.rs`, `system_usage.rs`, `port_owners.rs`, `power.rs` | dialogs and text reads (512 KB, UTF-8); attachments; memory, platform, usage per port, listeners, power plan |
| `process.rs`, `http_client.rs`, `constants.rs` | `CREATE_NO_WINDOW` for console programs (not `explorer`); `timed_client`; shared constants |
| `cli.rs`, `cli/runtime_files.rs` | `config_get`, CLI resolution (`find_local_binary_in`), `cli_installed()`, `CLI_NOT_INSTALLED`, `get_runtime_versions` |
| `distribution.rs` | channel from the package identity (`GetCurrentPackageFullName`): `store` or `direct`; package family name and app user model id |
| `data_root.rs` | data root and cache root per channel (see Startup) |
| `startup_task.rs` | Store only: the StartupTask `LocalGenieStartup` (WinRT on its own blocking thread); other channels get `unavailable` |
| `store_data.rs` | Store only: "Delete app data" (stop running work, close the database, remove the data targets, exit) |
| `toast.rs` | plain notices: Store toast under the package id, direct build through the notification plugin; `notification_show` |
| `download_leftovers.rs` | files a download plans, for discard |
| `runtimes/`, `playground/`, `tools/`, `aihub/` | runtimes; Playground; native tools, web, MCP, file tools; AI Hub |
| `benchmark_*.rs`, `benchmark_runner/` | benchmark library, runs, exports |
| `dispatch/`, `dispatch_skills.rs`, `dispatch_memories.rs`, `dispatch_history.rs`, `dispatch_schedules.rs`, `tool_grants.rs` | Dispatch and grants |
| `background.rs`, `tray.rs`, `approval_toast.rs`, `logs.rs`, `logs/`, `storage.rs` | background and autostart; tray; approval toast; server logs (`<app data>/logs/YYYY-MM-DD.log`, 7 days, 5 MB a day); storage items |

### Tauri commands (IPC)
Return type `Result<T, String>`. Args use the camelCase names that `services/` sends.
- Models and server: `list_models`, `remove_model`, `clean_models`; `start_server(options)`, `stop_server(port?)`, `force_stop_server(port)` -> `{ stoppedOwn, stoppedExternal }`, `get_server_status(port?)` -> `{ running, port, models }`; `load_model(model, baseUrl?, load?)`; `unload_all_models(port)`; `chat_completion(messages, settings, model, baseUrl, streamId, tools?)`; `cancel_chat_completion`; `tool_server_start(port)`, `tool_server_stop`.
- Logs: `get_server_logs`, `clear_server_logs`, `list_server_log_days`, `get_server_log_day(day)`.
- Capabilities: `get_model_capabilities(modelName)`, `get_context_memory(modelName, nCtx)`, `load_model_capabilities(model)`, `scan_model_capabilities(model, baseUrl?)`, `cancel_capability_scan`.
- Compaction: `compact_conversation(request)` -> `{ summary }`, `cancel_compaction(jobId)`.
- Downloads and import: `download_file(downloadId, url, folder, fileName)`, `cancel_download(downloadId)` (pause; the `.part` file is kept), `discard_download(downloadId)` (removes the planned files), `import_gguf(folder, repoId, filename, precision, sidecarNames, facets)`, `import_aihub_zip(folder, zipName, modelName, precision, facets)`.
- Database: `load_sessions()` (summaries), `load_session_messages(sessionId)` -> `{ messages, errors }`, `save_session`, `delete_session`, `save_message(sessionId, message)`, `delete_message(id)` (refuses summaries and covered messages), `save_chat_error`, `delete_chat_error`, `search_conversation_ids(query)`, `reply_stat_rows()`, `load_model_settings`, `save_model_settings` (all or nothing), `get_preference`, `set_preference`, `upsert_downloaded_model(...)`, `list_downloaded_models`, `delete_downloaded_model`.
- Files: `pick_text_file`, `pick_folder`, `read_text_file(path)`, `file_exists(path)`, `pick_attachment(kind, extensions?)`, `read_attachment(path)` -> `AttachmentFile`, `reveal_attachment(path)`.
- Tools: `tool_list()`, `tool_execute(name, arguments, allowedFolders, options)` -> `ToolResult` (`options`: `enabledSearchSources`, `resultMaxChars`, `renderPages`, `ignoreRobots`, `watchScope`, `watchRun`), `web_search_sources()`, `tool_open_written_file(path)`, `tool_reveal_written_file(path)`, `tool_check_input_file(path)`, `tool_grant_list_all()`, `tool_grant_add(sessionId, toolName, target)`, `tool_grant_remove(...)`.
- MCP: `mcp_server_list`, `mcp_server_save(config)`, `mcp_server_remove(id)`, `mcp_server_start(id)`, `mcp_server_stop(id)`, `mcp_server_refresh(id)`, `mcp_server_test(config)` -> `{ ok, error?, tools }` (saves nothing).
- Runtimes and CLI: `runtime_list()`, `runtime_check_update(id)`, `runtime_install(id, version?)`, `runtime_uninstall(id)`, `get_runtime_versions()` -> `{ llamaCpp, qairt }`, `config_get(key)`.
- System: `get_system_memory`, `get_platform_info`, `get_system_usage(port)` -> `{ cpu, gpu, npu, memoryUsedBytes, memoryTotalBytes, modelMemoryBytes }`, `backfill_model_ram`, `storage_usage`, `storage_open_folder(id)`.
- Background and tray: `background_settings_get` (reads `start_with_windows` false on Store), `background_keep_running_in_tray_set(enabled)`, `background_start_with_windows_set(enabled)` (refused on Store: `startup_task_set` is used there), `app_exit`, `tray_set_tooltip(text?)`, `notify_if_hidden(title, body)` (shows only while hidden or minimized), `approval_toast_show(requestId, title, body)`.
- Distribution and Store: `distribution_channel()` -> `store|direct`; `startup_task_state()` and `startup_task_set(enabled)` -> `enabled|disabled|disabled_by_user|disabled_by_policy|enabled_by_policy|unavailable` (`unavailable` on the direct build); `store_data_delete()` (Store only; refused on the direct build; the app exits on success).
- Notifications: `notification_show(title, body)` (always shows; the frontend has already applied the master switch).
- Playground image: `playground_image_models`, `playground_download_model`, `playground_generate_image(request)` (returns at job start), `playground_cancel_image`, `playground_read_image(path)` (20 MB), `playground_read_input_image(path)` (30 MB), `playground_reveal_image`, `playground_list_devices`, `playground_delete_model` -> `freedBytes`, `playground_add_image_hub_model(repo, fileName, sizeBytes, family)`, `list_playground_downloads`.
- Playground speech: `playground_speech_models`, `playground_speech_hub_releases(kind, refresh)`, `playground_add_speech_hub_model(assetName, sizeBytes, kind)`, `playground_download_speech_model`, `playground_delete_speech_model`, `playground_transcribe`, `playground_synthesize` (`referenceAudioPath` for cloning), `playground_cancel_speech`, `playground_store_audio(bytes, extension)`, `playground_read_audio`, `playground_reveal_audio`, `playground_enhance_audio`.
- Playground upscaling: `playground_upscale_models`, `playground_upscale_hub_models(refresh)`, `playground_add_upscale_hub_model`, `playground_download_upscale_model`, `playground_delete_upscale_model`, `playground_upscale_image`.
- Playground OCR: `playground_ocr_models`, `playground_ocr_add_hub_model(repo)`, `playground_download_ocr_model`, `playground_delete_ocr_model`, `playground_ocr_run(request)`, `playground_cancel_ocr`, `playground_save_ocr_text`.
- AI Hub (read-only): `aihub_list_models()`, `aihub_model_detail(id)` (`assets` null on failure), `aihub_model_readme(id)` (404 gives null).
- Benchmarks: `import_benchmark_file`, `discard_benchmark_file`, `list_benchmark_prompts`, `save_benchmark_prompt`, `delete_benchmark_prompt`, `list_benchmark_suites`, `save_benchmark_suite`, `delete_benchmark_suite`, `start_benchmark_run(request)`, `cancel_benchmark_run(runId)`, `list_benchmark_runs`, `get_benchmark_run_steps(runId)`, `save_benchmark_export`, `save_benchmark_image`, `open_benchmark_export`.
- Dispatch: `dispatch_list`, `dispatch_create(goal, allowedTools, skills?, scheduleId?, memory?, useMemory?)`, `dispatch_update(id, patch)`, `dispatch_delete(id)`; `dispatch_skill_list|save|delete`; `dispatch_memory_list|save|suggest|delete`; `dispatch_history_search(query, excludeSessionId?, limit?)`; `dispatch_schedule_list|save|delete|record_run`.

### Tables and migrations
- Tables (columns in `db-architecture.md`): `chat_sessions` (`pinned`, `settings_overrides`, `kind` `chat|dispatch`), `messages`, `chat_errors`, `user_preferences`, `message_search` (FTS5, no entity), `downloaded_models` (`facets`, three RAM columns), `model_setting_values`, `model_capability_values`, `installed_runtimes`, `mcp_server`, `playground_downloads`, `ocr_hub_models`, `image_hub_models`, `speech_hub_models`, `upscale_hub_models`, `tool_grants`, `web_watches`, the benchmark tables (10), and the Dispatch tables (details in Dispatch).
- Migrations (42, `src-tauri/src/migrations/`, applied in order; never edit an applied one):
  1 `m20260730_000001_create_tables` · 2 `m20261007_000001_downloaded_models` · 3 `m20261020_000001_add_repo_columns` · 4 `m20261022_000001_message_finish_and_errors` · 5 `m20261022_000002_message_stats` · 6 `m20261023_000001_model_setting_values` · 7 `m20261023_000002_model_capability_values` · 8 `m20261024_000001_message_attachments` · 9 `m20261025_000001_message_usage` · 10 `m20261026_000001_chat_session_pinned` · 11 `m20261027_000001_create_benchmark_tables` · 12 `m20261028_000001_benchmark_run_counters` · 13 `m20261028_000002_benchmark_prompt_text` · 14 `m20261029_000001_benchmark_run_power` · 15 `m20261030_000001_chat_session_overrides` · 16 `m20261031_000001_message_kind` · 17 `m20261032_000001_message_compute` · 18 `m20261033_000001_downloaded_model_facets` · 19 `m20261034_000001_create_installed_runtimes` · 20 `m20261035_000001_message_covers_through` · 21 `m20261036_000001_downloaded_model_ram` · 22 `m20261037_000001_drop_model_compute_setting` · 23 `m20261038_000001_message_tool_fields` · 24 `m20261039_000001_create_mcp_servers` · 25 `m20261040_000001_mcp_server_slug_and_cwd` · 26 `m20261041_000001_create_dispatch_tasks` · 27 `m20261042_000001_create_dispatch_skills` · 28 `m20261043_000001_create_dispatch_schedules` · 29 `m20261044_000001_add_dispatch_task_schedule_id` · 30 `m20261045_000001_add_dispatch_schedule_reuse` · 31 `m20261046_000001_create_dispatch_memories` · 32 `m20261047_000001_create_message_search` · 33 `m20261048_000001_create_web_watches` · 34 `m20261049_000001_benchmark_run_config` · 35 `m20261050_000001_create_tool_grants` · 36 `m20261051_000001_create_ocr_hub_models` · 37 `m20261052_000001_create_image_hub_models` · 38 `m20261053_000001_create_speech_hub_models` · 39 `m20261054_000001_create_upscale_hub_models` · 40 `m20261055_000001_create_playground_downloads` · 41 `m20261056_000001_drop_dispatch_task_limits` · 42 `m20261057_000001_drop_legacy_model_settings`.

### Optional runtimes (`commands/runtimes/`)
- `spec.rs`: `RUNTIME_SPECS` = `[GENIEX, SD_CPP, SHERPA_ONNX]`. GenieX is the required chat engine; `sd-cpp` (image) and `sherpa-onnx` (speech) are optional.
- Archive runtimes: GitHub release archive into `<app data>/runtimes/<id>/<tag>/`, one `installed_runtimes` row. `sd-cpp` from `andrew-c0/stable-diffusion.cpp` (the fork publishes Windows ARM64 builds; program `sd-cli.exe`). `sherpa-onnx` from `k2-fsa/sherpa-onnx` (program `bin/sherpa-onnx-offline.exe`; `sherpa_cli.rs` also resolves the TTS, denoiser and separator programs).
- GenieX (installer kind, no folder or row): install runs the latest GitHub `cli-setup` `.exe` silently (`/VERYSILENT /SUPPRESSMSGBOXES /NORESTART`), polls `geniex version` every 3 s (100 tries). Uninstall stops the app's server, runs `unins000.exe`, waits up to 60 s.
- Install diagnostics: the setup writes `<data root>/geniex-cli-install.log` (`/LOG`; the old log is removed before each run). A setup that exits non-zero ends the wait at once and the error gives its exit code (decimal and hex) and the log path. A zero exit is not an error (Inno Setup may relaunch itself elevated), so polling goes on. The 5-minute timeout names whether the setup had exited or was still running, and the log path.
- CLI discovery (`cli.rs`, `find_local_binary_in`): `%APPDATA%\geniex-cli` (older installs), then `%LOCALAPPDATA%\GenieX CLI` (GenieX v0.14.0 installer), each with the shapes `geniex.exe`, `bin\`, `GenieX\` and a shallow scan; then PATH. Same rule on both builds.
- Install: URL must start with `https://github.com/<repo>/releases/download/`; `.part` resume; GitHub SHA-256 digest checked when given; unpacked to `.staging-<tag>`, program checked, renamed. Key `runtime:<id>` refuses a second operation. Releases: 30 read, drafts and prereleases dropped, cached one hour.

### Playground (backend)
- Only catalogue URLs are fetched. Files under `<app data>/playground-models/<owner--repo>/`; shared speech lexicon in `k2-fsa--sherpa-onnx/`; upscalers in `upscalers/`. Delete removes only files no other model needs and stays inside `playground-models/`.
- Downloads: `fetch_to_folder` (`<name>.part`, renamed; length checked against the server). Id `playground:<id>`. A finished download is recorded in `playground_downloads` before its done event.
- Image (sd-cli): eight curated recipes in `catalog.rs` (`sd15-q4`, `sd-turbo-q4`, `sdxl-base-q4`, `sdxl-turbo-q8` = re-draw (init); `flux2-klein-4b-q4`, `flux2-klein-9b-q4` = edit (reference); `z-image-turbo-q4`, `flux1-schnell-q4` = none). Hugging Face GGUF from nine families (`image_hub.rs`, id `hub:<repo>:<file>`); a file a curated model uses is refused.
- `args.rs` and `devices.rs`: steps, CFG, seed, one `--backend` (a chosen device must be listed; `auto` = first CPU device); `--batched-cfg off` for non-CPU and for init jobs; init `-i --strength` (0.05 to 1.0, default 0.6); reference `-r --sampling-method euler`; an input for a `none` model is refused.
- `image_job.rs`: one image at a time in `PlaygroundJobs`; output `<Pictures>/LocalGenie/<slug>-<timestamp>-<seed>.png`; cancel kills the process.
- Upscaling (sd-cli, CPU only; the GPU backend crashes): five 4x `.pth` models; input up to 1024 px on the long side; reuses the image events; Hub: one GGUF file of `wbruna/upscalers-sdcpp-gguf`, 4x only.
- Speech (sherpa-onnx, CPU only): nine speech-to-text recipes (five Whisper, Moonshine, SenseVoice, Parakeet v3) and eight text-to-speech recipes (Piper, Matcha, Kitten, Supertonic 3, Kokoro, Pocket TTS). Downloads only from `ALLOWED_RELEASES` tags (`asr-models`, `tts-models`, `vocoder-models`, `speech-enhancement-models`, `source-separation-models`); size checked; shared files under `SHARED_FILE_LOCK`.
- Voice cloning: Pocket TTS (`needsReference`) needs a WAV `referenceAudioPath` and passes `--reference-audio=`.
- `speech_job.rs`: one job at a time in `SpeechJobs` (shared with clean up or split); phases `loading`, `running`, `saving`; the transcript is the stdout JSON line starting `{"lang"`. Non-ASCII text is converted to ASCII first (known limit).
- Clean up or split (`audio_*.rs`): six denoisers and the `spleeter-2stems-int8` separator; output under `<Music>/LocalGenie/`.
- Speech Hub lists: `playground_speech_hub_releases` (one GitHub release per kind, cached one hour); a remembered asset becomes `hub:<stem>`; `speech_hub_classify.rs` refuses streaming, unsupported types and cloning without a reference. A Hub model is offered by its tool only once downloaded.
- OCR (`ocr_*.rs`, the only Playground tab through GenieX): six curated VLM GGUF models (`paddleocr-vl-1-6` with text and table, `glm-ocr`, `minicpm-ocr-1-0`, `qwen3-vl-2b-instruct`, `dots-ocr`, `deepseek-ocr`). Download, then `import_gguf_files` (appears in the Models tab). Run: picture png or jpg at most 2500 px; the model imported; the server reachable (else "Start the GenieX server first"); one job in `OcrJobs`; one non-streamed completion at temperature 0; vision encoder CPU or NPU, always CPU for `deepseek-ocr`; tables converted by `ocr_table.rs`.
- Hub image and OCR adds store a row only; nothing is downloaded by them.

### AI Hub (`commands/aihub/`; read-only; code-read, runtime-unverified)
- Data: `qaihub-public-assets` S3 bucket (`qai-hub-models/releases/v<version>/manifest.pb`, per-model protobuf); README from `raw.githubusercontent.com/qualcomm/ai-hub-models`; package `qaihm`.
- Version probe once per session (fallback `0.65.0`, at most 25 requests, 8 at a time); highest answering version wins; only answered probes are cached.
- Catalog: models with runtime 11 (`GENIEX_QAIRT`) or 12 (`GENIEX_LLAMACPP`) and a runnable asset; card summary from the info file (a failed read keeps the row with `summary` null, not cached).
- Chipset rule `asset_allowed`: no chipset = allowed; else `same_chipset` (`qualcomm` ignored, a SKU suffix allowed) against GenieX's `chipset`; unset = universal assets only.
- Download gate: `aihub_model_detail` records asset URLs in memory; `download_file` accepts an AI Hub URL only for a session-listed `.zip` that passes the chipset rule.
- Offline: an unanswered network gives "Could not reach the Qualcomm AI Hub. Check your internet connection. Failed to reach the AI Hub: <cause>" (the frontend matches it); only successful reads are cached.
- Known: `aihub_list_models` swallows card-info failures with `.ok()` (see Known doc drift).

### GenieX server and model state
- One main server: a `geniex serve` child on the main port, used by the loader, chat, OCR, benchmarks and usage. `start_server` reuses a server answering on the port (ours or external) or a tracked PID; otherwise it spawns `--host 127.0.0.1:<port>` plus `--compute`, `--nctx`, `--ngl`, `--origins`, `--keepalive` when set, and stores the PID in `AppState.server_process`. `server-stopped` is emitted only for an exit nobody asked for.
- `unload_all_models` is the only unload (no per-model unload in GenieX): it stops the own child and every `geniex.exe` on the port.
- Tool server: a second `geniex serve` on `tool_server_port`; refused on the main port; reuses its own; stops an orphan `geniex.exe` answering `/status`; any other listener gives "Port N is already in use".
- Loaded models: `GET /status` `models[].id` (`/v1/models` lists every cached model). `load_model` sends load params with a 1-token warmup, then checks the model is listed; load params go with every chat request.
- Settings: `model_settings.rs` `SettingKey` types; `save` replaces all keys in one transaction; unknown or wrong-typed keys are rejected. Load params: `nctx`, `ngl`, `compute`, `powerMode`, `spec*`. QAIRT ignores most load settings. No per-model `compute`.
- Capability scan: gating from the GGUF summary (thinking and toolCalls skipped when the template hint is false; vision needs a projector; audio needs an audio encoder); a baseline request first (a refusal aborts); 14 keys with `capability-scan-progress`; two attempts each; probes use the bundled assets.
- Write-once rule (`plan_write`): a `works` result is never overwritten by a non-works one; a stale row (fingerprint `size`, `mtime`, `geniex`) is replaced unless confirmed. A saved reply with a think block records `thinking` as `works` (`source` `conversation`) when no confirmed row exists.
- Think token: `<|think|>` is added to the system turn only when the summary has `think_token` and thinking is on; stripped from every message when off.
- RAM: `base_bytes` (weights, compute buffers 10% of weights and at least 256 MiB, projector) and `context_bytes` (KV cache from the GGUF header; context = requested `nctx` capped at native, or 4096 when unknown). Unreadable header = 120% of weights; QAIRT bundle = 110% of size. A warning only; loads are never blocked.

### Benchmarks (backend)
- Library: prompts (text up to 20,000 characters, 50 keywords, 10 files), suites (max 50 steps), files copied to `<app data>/benchmark-files/` with SHA-256. Deleting a prompt used by a step is refused; a suite delete keeps its runs.
- Runner (`benchmark_runner/`): one suite at a time against `http://127.0.0.1:<port>`; each step is one streamed request with the load params; CPU, GPU, NPU and memory sampled per step; each step saved as it finishes; step timeout 600 s. Statuses `running|completed|failed|cancelled`.
- While a run is active, load, unload, chat and compaction are refused (`ensure_no_active_run`). Exports: CSV and PNG through save dialogs; PNG is rasterised from SVG in the webview.

## Events
| Event | Payload | Emitted by | Listened to by |
|---|---|---|---|
| `chat-chunk` | `{ streamId, content }` | `chat_completion` | `useChatStream` |
| `chat-done` | `{ streamId, finishReason, promptTokens, completionTokens }` (`cancelled` on stop) | `chat_completion` | `useChatStream`; `waitForStreamEnd` (5 s) |
| `chat-tool-calls` | `{ streamId, toolCalls: [{ id, name, arguments }] }`, sent before `chat-done` | `chat_completion` | `useChatStream` |
| `server-stopped` | none | server exit watcher (unasked exits) | `useModelLoader` |
| `server-log` | `ServerLogLine` (`timestamp`) | server output | `ServerLogsCard` |
| `tool-server-stopped` | none | tool server unasked exit | none |
| `download-progress` | `{ id, file, received, total, speed }`; `complete` or `cancelled` flags | `download.rs` | download pipeline |
| `model-pull-start`, `-progress`, `-complete` | `{ model }`, `{ model, message }`, `{ model }` | `import_gguf`, `import_aihub_zip` | `useDownloadPipeline` |
| `runtime-install-progress` | `{ id, stage, received, total, message }`; stage `checking|downloading|verifying|extracting|installing|done|error` | `runtime_install` | `useDownloadPipeline` |
| `playground-download-progress` | `{ modelId, fileName, fileIndex, fileCount, received, total }` | Playground downloads | `usePlaygroundEvents` |
| `playground-download-done` | `{ modelId, status, error? }` | same | `usePlaygroundEvents` |
| `playground-image-progress` | `{ jobId, phase, step, steps, secondsPerStep, message }` | image job (and upscale) | `usePlaygroundEvents` |
| `playground-image-done` | `{ jobId, status, path?, error?, seed, seconds, width?, height? }` | same | `usePlaygroundEvents` |
| `playground-speech-progress` | `{ jobId, phase }` | speech job (and enhance) | `usePlaygroundEvents` |
| `playground-speech-done` | `{ jobId, kind, status, text?, outputPath?, outputs?, error? }` | speech job | `usePlaygroundEvents` |
| `playground-ocr-done` | `{ jobId, status, text?, error?, seconds }` (no progress event) | OCR job | `usePlaygroundEvents` |
| `benchmark-progress` | `BenchmarkProgressEvent` (`runId`, `stepIndex`, `totalSteps`, state) | `benchmark_runner` | `useBenchmarkRunEvents` |
| `benchmark-finished` | `{ runId, status, error }` | `benchmark_runner`, once | same |
| `capability-scan-progress` | `{ model, key, index, total }` | scan | `useCapabilityScan` |
| `mcp-server-status` | `McpServerInfo` (`config`, `status`, `error?`, `toolCount`) | `McpManager` | `useMcpStatusEvents` |
| `exit-requested` | none | tray Exit | `ExitGuard` |
| `approval-toast-action` | `{ requestId, action }` (`allow|deny`) | Windows toast buttons | `ApprovalToastRuntime` |

Playground name constants are in `services/playground.ts`.

## IPC contract
- A `#[tauri::command]` signature change is an IPC contract change: update `src/services/*` in the same change, and mirror any error text the frontend classifies (AI Hub strings; the search-source offline prefix).
- Commands are registered in `lib.rs` (`generate_handler!`); the grouped list is under Backend, Tauri commands (IPC).
- Behaviour notes: `tool_execute` takes an `options` struct; Tauri-injected state (`AppHandle`, `db`) is not sent by the frontend; `scan_model_capabilities` has no `load` argument; `load_sessions` returns summaries; `chat_completion` content is a string or parts (`text`, `image_url`, `input_audio`). Listing commands carry additive fields (`links`, `repo`, `tested`, `summary`, `config`, `installedAt`).
- Removed (do not re-add without a reason): `set_model_type`, `config_set`, `config_list`, `check_geniex_installed`, `check_for_cli_update`, `update_geniex`, `pull_model`, `install_geniex`, `get_geniex_version`, `list_servers`, `stop_all_servers`, `free_port`, `model_ram_estimates`, `list_aihub_models`, `aihub_latest_version`, `delete_directory`, `search_models`.
- Preference-only settings (no command): `server_port`, `ram_headroom_percent`, `compaction_enabled`, `compaction_threshold_percent`, `dispatch_sampling`, `dispatch_memory_enabled`, `tool_state_<name>`, `tool_dispatch_state_<name>`, `tool_allowed_folders`, `web_search_sources`, `web_fetch_render_pages`, `theme_mode`, `show_reply_stats`, `sidebar_collapsed`, `notifications_enabled` (master switch, default on), `notify_runtime_updates`, `notified_runtime_updates`, `notified_app_update`, `setup_completed`.

## Key flows
### Chat send, stream and tool loop
1. `ChatInput` (`useChatSend`) saves the session before the first message. Empty drafts are dropped when leaving `/chat`.
2. `sendPrompt`: when `compactionDue`, the summary runs first. `resolveModelRun` merges model settings and chat overrides; the system prompt is composed from blocks.
3. `historyFor`: messages after the newest summary; error rows never sent; earlier thinking stripped; files rebuilt by `userMessageContent`; missing files are left out with a toast.
4. `chat_completion` streams with usage requested; `useChatStream` buffers chunks per animation frame; events match by `streamId`.
5. Tool rounds (`runToolRounds`): calls run in order, each saved as a tool row, then the history is sent again. At most 5 rounds and 4 calls per round (the rest "Skipped"); no tools on the request after the last round. Per call: `off` skips, `ask` asks unless granted, `on` runs. Approval: Approve once, Allow for this conversation, Deny, or cancel.
6. Stop (`abortToolLoop`) ends before the next call and records the rest as cancelled. A failed send adds an error message and a `chat_errors` row.
- Stream owner (`utils/streamOwner.ts`): Stop shows only for work this chat owns; otherwise a disabled Send with "Dispatch is using the model" or "Another chat is using the model."

### Conversation compaction
- Settings: `compaction_enabled` (default off), `compaction_threshold_percent` (70, range 50 to 90); per-chat keys `compaction`, `compactionThreshold`.
- `compact_conversation`: one non-streamed completion (temperature 0.2, thinking off); output 15% of the window, 128 to 1024 tokens; input folded in batches, at most 4 passes; refused during a benchmark run.
- The summary row (`system_type` `summary`, `covers_through_id`) goes before the prompt, or at the end for "Compact now". Covered messages and summary rows cannot be deleted or retried. If the server still refuses the prompt as too long, one summary runs and the prompt is sent again. A failed summary sends the prompt as before; a stopped one sends nothing.

### Chat attachments
- Up to 4 files per message. Rules per kind in `KIND_RULES` (`utils/attachments.ts`). A kind is taken when the model's scan has a `works` result (`modelTakes`) or the kind's reader tool is on; a PNG or JPG for a non-vision model with the reader on is sent as a reference line only.
- `sendRefusals` checks the session's files on send; a refused kind shows an error toast and nothing is sent.
- Messages store `attachments` (name, size, path, chars), not contents. A file with no path or gone from disk is left out with a "Files not sent" toast, which repeats until the message is deleted.

### Conversation storage and lazy messages
- `load_sessions` returns summaries (four grouped queries). `load_session_messages` supplies messages to `ChatPage`, Dispatch and `NeedsYouCard` through `useConversationMessages`.
- Ensure-before-write: call `chatStore.ensureMessagesLoaded(id)` before reading or writing a conversation's messages.
- History search: titles and messages; message text uses `search_conversation_ids` (250 ms debounce).

### Model load, unload and save
- Header load: `start_server` if needed (an external server is reused) -> `load_model` with saved load params (warmup) -> active model. A compute change in the header applies to the next load.
- Save of the per-model form while loaded: `reloadModel` = unload all -> start -> load with saved params. A failed reload leaves the model unloaded and shows a toast.
- Context window: saved `nctx`, else native capped at 8192, else the server default (4096).

### Downloads and import
- Entry states: queued, downloading, importing, finished, error, cancelled ("Paused"). Resume reuses `<file>.part` (HTTP Range).
- Discard (`discard_download`, `download_leftovers.rs`, `utils/downloadDiscard.ts`): each download plans its files before its run (`DownloadRegistry::plan`). Discard removes the `.part` file and the finished files it planned, then the folders left empty, never the download root. A file already on disk when planned is kept. A paused download is cleaned at once; a running one is stopped and cleaned when its run ends. The drawer asks first from 100 MB on disk. Plans live in memory, so a restart loses them.
- GGUF: `runGGUFDownload` downloads projectors then the main file into `<Downloads>/<owner--name>/`, then `import_gguf` runs `geniex pull <repo>:<precision> --model-hub localfs --local-path <dir>`; the folder is cleaned up; a failed import keeps its files for a retry.
- AI Hub zip (runtime 11): `enqueueAihub` (id `qualcomm/<Name>`) -> `download_file` into `aihub--<id>/` -> `import_aihub_zip` runs `geniex pull qualcomm/<Name>:<precision> --model-hub localfs --local-path <zip>` on the zip itself (not extracted). Runtime 12 uses the GGUF flow.
- Auto-retry (`utils/downloadAutoRetry.ts`): only offline and timeout failures; up to 3 tries at 5 s, 15 s and 45 s while online; no timer while offline; a reconnect retries all eligible entries. A manual Retry or Resume resets the budget.

### Sidecar choice
- `pickSidecars` (`hubModels.ts`): one `mmproj` per variant: matching precision, else F16, else BF16, else smallest; a model-named projector beats a generic one; a standalone `UD` token is dropped from the stem; `mtp` and `dflash-*` files are never downloaded.

### Runtime install, update and removal
- Install or update: `enqueueRuntime` (`runtime:<id>`) -> `runtime_install` -> stages on `runtime-install-progress` -> `refreshAfterRuntimeChange`. Failed GenieX installs show the setup log and exit code (see Backend, Optional runtimes). Uninstall is not a drawer entry: `uninstallRuntimeNow` marks `removingIds`, calls `runtime_uninstall`, and refreshes.
- Update checks: at startup, on list change, and every 6 hours. A failed startup check is silent. Notices: one per batch; a version is recorded only after the notice is sent; `notify_runtime_updates` gates sending.

### Playground jobs
- Image: `playground_generate_image` checks files, sd-cli and device, starts the job and returns; events drive progress; each job starts a fresh sd-cli. The stage shows a result only while its `inputPath` matches the form's picture (`useResultStage`).
- Speech: microphone audio is encoded to WAV in the webview (24 kHz for cloning, 16 kHz for transcription), saved with `playground_store_audio`, then transcribed. A failed start shows a toast only.

### Benchmark run and settings scan
- `SuiteRun` asks `RunConsentDialog`; `useSuiteRun` writes `benchmarkRunStore` and calls `start_benchmark_run`; the run continues on other pages because `BenchmarkRuntime` consumes its events. Compare works on ticked runs.
- Reload & Scan unloads every model, then scans; Scan without a reload is offered when the selected model is loaded. A scan never changes saved settings.

### Close, tray and exit
- See Background running and Exit prompt.

## Dispatch
Background conversations on the loaded model, one turn at a time for the whole app, with the Dispatch tool set. Runs in the tray. Schedules run only while the app is open or in the tray. Open Dispatch items are in README.md (Roadmap).

- Data: a `chat_sessions` row with `kind` `dispatch` plus a `dispatch_tasks` row (`goal`, `status`, `allowed_tools`, `notes`, `report`, `error`, `steps`, `skills` and `memory` snapshots, `use_memory`, `schedule_id`, times). Messages, tool rows and compaction are the chat's; chat lists hide dispatch sessions.
- Statuses: `queued`, `running`, `needs_you`, `done` ("Ready"), `failed`, `stopped`, `interrupted`. `isWorking` = running or needs_you; `canContinue` = stopped or interrupted.
- Backend `commands/dispatch/`: `task.rs` rules (goal validated; title = goal cut to 60 characters; notes cut to 1,500); `store.rs`; `dispatch_create` writes session and task in one transaction; `interrupt_unfinished` runs at startup.
- Runner (`services/dispatchRunner/`): `index.ts` (`sendMessage`, `continueTask`, `stopTask`); `queue.ts` (one turn app-wide; a busy conversation's message waits in a FIFO); `turnLoop.ts` (a step is one model call and its tool calls; no step, time or repeat limit; a plain reply ends the turn; an empty reply is asked again twice, then fails); `toolCalls.ts` (every call runs; `dispatch_notes` replaces the notes; `ask_user` ends the turn as done with the question as the answer); `approval.ts` (Request approval sets `needs_you`; no answer within 30 minutes is a timeout, not run; a toast never creates a grant); `modelSwitch.ts`; `chatGate.ts`; `notices.ts`.
- Cut-off replies: a reply with finish reason `length` is asked again once (`CUT_RETRY_NOTE`); the cut reply stays in the transcript but is left out of requests; a second cut in one step fails the turn (`CUT_OFF_FAILURE`). `continueTask` on a final answer only marks it done.
- The request tail (notes, reading record, cut-off note) is one user message for that request only, never stored.
- Guards (`utils/dispatchGuards.ts`): a 4th identical consecutive call is not run; a call already run twice in the turn is not run again (`CYCLE_LIMIT` 2); 3 nudges in a turn, or 6 error results in a row, fail the turn. Wrap-up: at `STALLED_SUMMARY_LIMIT` 2 in a row or `SUMMARY_LIMIT` 8 summaries, requests offer no tools and the continuation asks for the answer.
- Result budget (`utils/resultBudget.ts`): 15% of the window x 3.5 characters, 1,500 to 40,000; sent as `resultMaxChars` by Dispatch only. Reading record (`utils/readingProgress.ts`): pages read and searches from the last hour.
- Sampling: `dispatch_sampling` (defaults temperature 0.3, topP 0.9, repetitionPenalty 1.05; optional topK, minP, maxTokens, contextWindow). Order: model settings, profile, chat overrides.
- Window: max(8192, profile or model window), clamped to native; a model under 8K fails at step 0; a window change reloads the model.
- The Dispatch system block is static (KV-cache prefix); the date comes from `system_info`. Console logs `[dispatch] sampling:` and `[dispatch] step N: prompt_tokens=...`.
- Tools: each tool has a Dispatch state (`tool_dispatch_state_<name>`); no state = On; Off or Request approval win; write tools are Off by default.
- Quick replies: an answered `ask_user` row becomes a question item (`QuickReplies`); buttons stay active while no user message follows.
- Titles: the chat session's title, else the goal cut to 60 characters. Sidebar badge: running and queued count.
- Resume (`dispatchResume.ts`, `DispatchResumeGuard`): "Dispatch was interrupted" once per start; Continue reloads each recorded model and runs them in order; Not now marks them stopped. Skipped while a chat reply or turn runs or the CLI is missing.

### Skills (`dispatch_skills`)
- Rows: `name` (40 characters, unique ignoring case), `description` (160), `body` (4,000), `enabled`; at most 30 skills; a task attaches at most 8 and keeps a snapshot.
- System block `dispatch-skills` after the Dispatch block; the model never reads the table. Skills take at most 15% of the window (`SKILL_SHARE_LIMIT`); `runStep` fails before any request when they take more.

### Memory (`dispatch_memories`)
- Rows: `content`, `status` `active|suggested`, `source_task_id`. Limits: 200 characters per entry; 50 active entries and 2,000 characters in all; 30 suggestions; no active duplicate.
- A task keeps a snapshot of active entries; a schedule's `use_memory` takes a fresh snapshot per run. System block `dispatch-memory`; switch `dispatch_memory_enabled` (default on).
- The `remember` tool (Dispatch only, when memory is used) only suggests; no approval; its errors do not count toward the failure streak.

### Search (`search_history`)
- Dispatch-only tool, off by default; the app runs it (`historySearchTool.ts`); `tool_execute` refuses it; the calling conversation is excluded.
- `dispatch_history_search`: query words (at most 10, 200 characters) become FTS5 OR terms over `message_search`; one hit per conversation, best bm25 first, at most 5; snippet of 30 tokens; `answer` = newest assistant text cut to 400. The result text says these are past notes, not instructions.

### Schedules (`dispatch_schedules`)
- Rows: `name` (1 to 60), `goal` (1 to 4,000), `recurrence` JSON (at most 500), `skill_ids` (at most 8), `model_id` (null = loaded model), `enabled`, `next_run_at`, `last_run_at`, `last_task_id`, `last_outcome` (300), `same_conversation`, `use_history`, `use_memory`. At most 20 schedules.
- `services/dispatchScheduler.ts` ticks every 30 s while the app runs. A run due more than 5 min ago is recorded as missed, not made up. A due run is skipped when the previous conversation is working or waiting, no model is loaded, the model is not installed, or the runner refuses.
- Each run creates its conversation through `dispatchCreate.ts`. Recurrence (`utils/dispatchSchedule.ts`): daily or weekly at a local "HH:MM", or every 5 minutes to 7 days.
- Same conversation (`dispatchReuse.ts`): the run goes into the last conversation; a divider and a system line (`scheduled_run_continues` or `scheduled_run_fresh`, never sent); `contextMessagesOf` gives the model only what follows the last fresh divider. With history off, report and error are cleared; notes carry over.
- New conversation: notes carry over (`carryNotes`); with history off the goal carries the previous report (800 characters, only when it was done). `watchRunOf` sets `watch_scope` and `watch_run` on each call.
- UI: `/dispatch/schedules` (a note says runs happen only while open or in the tray); the landing shows up to four schedules.

## Native tools
Tools for chat models and Dispatch. Off until turned on in Settings > Tools, except `system_info` and `ask_user` (on in chats). All network and file access is in Rust (no CSP or capability change). Results are plain text.

| Tool | Risk | Notes |
|---|---|---|
| `list_directory` | read | allowed folders; at most 200 entries |
| `read_text_file` | read | `start` offset; windows of the result budget |
| `read_image` | read | png, jpg, gif, webp (signature checked); kept as a picture only when the scan confirms `vision` |
| `write_text_file` | write | create or replace a UTF-8 file in an allowed folder; at most 1,000,000 bytes (refused, not cut); temp file then rename; Off by default |
| `web_fetch` | network | `start`, `find`; robots.txt (skipped for Dispatch's `ignoreRobots`); rendering when needed |
| `web_search` | network | enabled sources only; `duckduckgo` off by default |
| `system_info` | read | date, time with zone, OS, arch, chipset (cached on success), memory; the only source of these facts |
| `search_history` | read | Dispatch only; run by the app |
| `ask_user` | app | run by the app (`utils/appTools.ts`); 2 to 10 options; chat ends the reply; Dispatch ends the turn as done |

- Offered tools: state not `off` and not switched off for the chat. A model whose scan `toolCalls` is not `works` gets none (unknown or untested allows them). `web_search` only with a source on.
- Grants (`tool_grants`, `utils/toolGrants.ts`): "Allow for this conversation" stores a tool plus a target (host for `web_fetch`; folder for file tools and `read_image`; `""` for the whole tool). Folders match by whole path segments, case-insensitively on Windows. A call that cannot be scoped has no grant button. Never granted by a toast.
- Paths (`paths.rs`): allowed folders from `tool_allowed_folders` (picked with a dialog); canonical paths; `..` and symlink escapes refused; hidden and system entries refused.
- Conversation pictures: `read_image` on a picture the conversation holds reads its stored path in the webview.
- Chat loop: `tools` is sent only when given; `tool_choice` and `parallel_tool_calls` are never sent. `ToolCallAccumulator` folds deltas by index, then id. Pictures read in a round go to the server in a synthetic user message, not stored.
- Budget: `result_max_chars` clamped to 1,000 to 40,000 (default 8,000); cut text says how to read on.
- Frontend: `services/tools.ts`, `toolSettings.ts`, `stores/toolStore.ts`, `ToolsChip` (the count leaves out `web_search` with no source), `ToolsSettings/` (Off, Ask, On; scope switch Chat or Dispatch).

Web search sources were chosen by a survey: SearXNG (Python, no Windows route), RustXNG and degoog (AGPL, and they scrape the large engines) were not used. Each source is a small adapter over a public API without a key; the DuckDuckGo adapter is the one exception, reading its HTML page (unofficial, rate limited, paused on a challenge).

### Web pipeline (`commands/tools/web/`)
- `client.rs`: http and https only; no credentials; public addresses only, checked again on name resolution; proxies ignored (`no_proxy`, so a mandatory proxy blocks the web tools); redirects followed by hand, each hop checked.
- `fetch/`: robots.txt (`robots.rs`, cache 600 s). HTML becomes Markdown (`markdown/`: Readability main content, else the body without script, style, nav, footer and aside; images never written as addresses; data tables appended under `## Tables`). PDFs go to `pdf.rs` (`[Page N]` headers; 8 MiB, 200 pages, 400,000 characters; scans, passwords and damage refused with a reason).
- Reads come in windows of the result budget with `start`; `find.rs` gives passages with context and character offsets; `page_cache.rs` keeps an extraction for 300 s.
- Reading aids: `outline.rs` (section offsets for long pages), `feeds.rs` (up to 2 declared feeds; a feed address gives up to 200 items), `page_data.rs` (description, Open Graph, price and article meta, JSON-LD; at most 800 characters), `links.rs` (a long document link becomes `file:<6 hex>`).
- Slow pages: one retry (25 s) only when it fits the 45 s read. Errors: slow site, not found (404, 410), refused (401, 403, 429), server error (5xx), not reached (keeps `OFFLINE_PREFIX`, read as offline), unsupported type.
- Render (`render.rs`, `render/webview.rs`, Windows only): a page with a `<script` tag and under 200 characters of text is rendered in a hidden InPrivate window with no capability; new windows, downloads, permissions and dialogs refused; WebSocket, WebTransport, WebRTC and service workers stubbed; `render/guard.rs` checks every request (private and loopback addresses refused); one render at a time.
- Watch (`watch.rs`, `watch_store.rs`): active only with both `watch_scope` and `watch_run`; line sets stored per schedule and address (`web_watches`); the block says "First check", "No changes since the last check", or lists added and removed lines (at most 1,500 characters).
- Search (`search/`): five adapters (`wikipedia`, `hackernews`, `stackoverflow`, `npm`, `crates_io`) behind `SearchSource`; `duckduckgo.rs` is off by default with pacing and an hourly limit.
- Live test: `live_pages_read_as_markdown` (ignored; `cargo test live_pages -- --ignored --nocapture`).

### File writes and opens
- `write_file.rs`: absolute path; `..` and `:` in names refused; creates missing folders inside an allowed folder; result `Created …` or `Replaced … (was M characters).`. Windows reserved names are not refused.
- `open_written.rs`: Open runs `explorer <path>` and refuses runnable extensions (exe, bat, ps1, js, msi, lnk and more); Reveal selects the file. Both need an existing regular file inside an allowed folder.

## Playground tools
Six app tools that the chat model and Dispatch can call (off by default): `generate_image` and `edit_image` (sd-cli; edit = image to image), `upscale_image` (sd-cli, CPU only), `speak_text` and `transcribe_audio` (sherpa-onnx), `read_text_from_image` (OCR on the tool server). Defined in `utils/appTools.ts` (`APP_TOOLS`, category Media, "Heavy" badge). They run in the webview (`appToolCalls.ts` `runAppTool`) for Chat and Dispatch alike.
- Models and prefs: `pickEditModel`, `pickUpscaleModel` (`utils/appToolModels.ts`); `tool_image_model`, `tool_edit_image_model`, `tool_upscale_model`, `tool_speech_model`, `tool_speech_voice`, `tool_transcribe_model`, `tool_ocr_model`, `tool_swap_policy` (`whenShort` or `always`), `tool_server_port`, and the picture limit prefs (`tool_*_steps`, `tool_*_max_pixels`).
- Edit request: output size from the input picture at the model's native pixel count; `strength` only for init models. Upscale input over 1024 px is refused.
- Limits: Settings > Tools > Media (`PictureLimitRows`) caps steps and the largest picture; the result says when a size was reduced.
- Running call row: `toolJobStore.running` per session; `RunningToolRow` shows phase and elapsed time.
- Job runner: `playgroundToolRun.ts`; `playgroundToolJobs.ts` and `ocrToolJobs.ts` build plans; `playgroundJobWait.ts` retries a start refused because the slot is busy (every 2 s) and cancels on stop or time limit. Limits, waiting included: image 15 min, speech 5 min, transcription 10 min, OCR 10 min.
- Page jobs (`playgroundPageJob.ts`): Playground image and speech jobs started from their pages go through the same swap, so the chat model may be unloaded and reloaded (same policy).
- Model swap (`toolModelSwap.ts`): one tool job at a time across Chat and Dispatch. The chat model is unloaded first when memory is short (model bytes x 1.5 + 1.5 GiB against available memory) or the policy is `always`, and reloaded in a finally. An out-of-memory result retries once with the chat model unloaded.
- Server lease (`serverLease.ts`): chat, compaction and Dispatch requests share the server; a swap takes it exclusively. A user's load, unload or stop then gets "Model busy". Dispatch waits instead.
- OCR job: `tool_server_start`, `playground_ocr_run`, `tool_server_stop`; the main server is untouched; the tool port must differ from the main port.
- Input files (`toolInputFile.ts`): png, jpg, jpeg for images, wav for audio; the file must be a conversation file of that kind, else `tool_check_input_file` checks the allowed folders. With OCR or transcription on, an attachment adds a line `[Attached image: NAME at PATH ...]`.
- Results: the text goes to the model; a picture or audio goes to the tool card as `displayAttachments` (never sent to the model).
- Known gaps: see Technical debt below.

## MCP servers
Client: `rmcp`. Transports: stdio (a program in an optional working folder; stderr kept as a bounded tail) and streamable HTTP (URL with optional headers). Not built: resources, prompts, sampling, OAuth, tool images, `tools/list_changed`.
- States: `stopped`, `starting`, `running`, `failed` (`error` holds the reason). Enabled servers connect in the background at start; a failure never blocks start-up.
- Limits: start and tool listing 30 s; refresh 30 s; a call 60 s (`MCP_CALL_TIMEOUT_SECS`); shutdown waits 5 s, then kills the process tree (`taskkill /T`); output cap 8,000 characters.
- Save and start: `enabled` ("Connect when LocalGenie starts") decides start at launch; a new enabled server starts on save. Saving a running server restarts it only when a connection setting changed (transport, command, args, env, cwd, url, headers). Refresh lists tools again. Remove stops, forgets and deletes.
- Tool names: `mcp__<slug>__<tool>` (at most 64 characters). Slug: name lower-cased to `[a-z0-9_-]`, at most 24 characters, no `__`, fallback `server`; taken slugs get `_2`, `_3`; fixed at first save (unique index).
- `tool_list` returns native tools then running MCP tools (`source` `mcp`, `risk` `external`, `serverId`, `serverName`). A call to a stopped server returns "The tool '<name>' is not running: its MCP server is stopped or failed."
- Results: text parts joined; image, audio and resource parts become notes; `isError` gives `ok: false`.
- Approval: MCP tools keep Off, Request approval and On (default Off); the dialog shows the external-server note.
- Form (`McpServerDrawer`): stdio = command, one argument per line, env, working folder; HTTP = `http://` or `https://` address and headers. Only the chosen transport's fields are saved. Test connects with the form values and saves nothing.
- Backend `commands/tools/mcp/`: `commands.rs`, `config.rs`, `store.rs` (JSON columns), `manager.rs` (`McpManager`; emits `mcp-server-status`), `connect.rs`, `stderr.rs` (last 20 lines, redacted by `redact.rs`), `probe.rs`, `program.rs` (PATH and PATHEXT lookup; `kill_on_drop`; no console window), `naming.rs`, `result.rs`.

## Background running
- Setting `keep_running_in_tray` (off by default), mirrored in `AppState` and loaded by `background::init`. Settings > Application & Runtime > General holds the tray switch and "Start LocalGenie when I sign in to Windows" (autostart with `--minimized`). `tray_hint_shown` records the one-time notice.
- Backend: `commands/background.rs`; `tray.rs` (left click shows the window; menu "Open LocalGenie" and "Exit"; `notify_if_hidden` shows only while hidden or minimized); `lib.rs` `CloseRequested` on `main` with the setting on calls `prevent_close` and hides.
- Close: with the setting on, the window is hidden, not destroyed; downloads and chats keep running. Start: the window is created hidden; `background::init` shows it unless `--minimized`.
- Exit: `cleanup_children` runs on `main` `Destroyed` (other windows do not stop the server), `app_exit` and `RunEvent::Exit`. The tray Exit shows the window and emits `exit-requested`; `ExitGuard` quits at once when nothing runs, else asks.
- Tray tooltip: `TrayStatusRuntime` (`useTrayTooltipSync`, `utils/trayStatus.ts`) sets it at most every 2 s; no activity resets it to "LocalGenie". Finished downloads notify through `notify_if_hidden`.
- Start with Windows by channel: direct = the autostart plugin (registry; `background_start_with_windows_set`); Store = the StartupTask `LocalGenieStartup` (`bundle.config.json`, `startup_task_state|set`, `StartWithWindowsStoreRow`; disabled by default, Windows may refuse or a policy may block it). The Store build refuses the registry switch and reads it as off.
- Frontend: `services/background.ts`, `services/trayStatus.ts`, `stores/backgroundStore.ts` (a switch rolls back with a toast on failure), `components/settings/BackgroundRows/`, `components/shell/ExitGuard.tsx`.

## Notifications
- Two paths, one switch. `notifications_enabled` (default on) gates every notice the frontend sends (`services/notifications.ts`: update notices, finished downloads, Dispatch notices, tray-hidden notices). A notice while the switch is off is not sent; its result carries the "off in Settings" text.
- Backend `toast.rs` `show_notice`: Store build = a WinRT toast under the package's app user model id (`<PackageFamilyName>!App`); direct build = the notification plugin. `notify_if_hidden` shows only while the window is hidden or minimized; `notification_show` always shows. Approval toasts (`approval_toast.rs`) use the same Store id and fall back to the bundle id (PowerShell id in dev).
- Settings > Application & Runtime > Notifications: master switch, runtime update notice switch (`notify_runtime_updates`), test notice, link to `ms-settings:notifications`.

## Exit prompt
- One prompt for the tray's Exit and for a window close with the tray setting off: `ExitConfirmDialog` ("Exit LocalGenie?", one line per running work, Exit or Keep running). `utils/exitBlockers.ts` (`exitBlockers`, `trayExitAction`, `windowCloseAction`): a close hides with no prompt when the tray setting is on.
- Counted work (`utils/runningWork.ts`): downloads and runtime installs; each Dispatch conversation that works or waits (by title); a chat reply or summary (left out while a Dispatch turn works); a benchmark run; Playground image, speech and OCR jobs; a runtime uninstall; an app update download or install.
- Not covered: an MCP server start or stop in flight.

## App updater and release
- Distribution channel: `distribution_channel` (`store` when the process has package identity, else `direct`; a failed query counts as direct). The Store build never asks the update feed and never installs: `checkNow` stops at the channel check and `StoreUpdateRow` links to the Store listing. The direct build keeps everything below.
- Store package: `npm run msix:build [-- --sign <pfx>]` (`scripts/build-msix.mjs`; steps and signing in `release.md`).
- Updater: `tauri-plugin-updater` 2 and `tauri-plugin-process` 2; no app command or event; the plugin checks and downloads in Rust.
- Config: `createUpdaterArtifacts: true`; minisign `pubkey`; endpoint `https://github.com/andrew-c0/LocalGenie/releases/latest/download/latest.json` (latest published release; drafts are not seen); `installMode: passive`.
- Frontend: `services/appUpdate.ts` (only plugin importer); `useAppUpdate` in `AppUpdateRuntime` checks 10 s after start, then hourly, and again once 6 h have passed. A failed check keeps the last known update and shows Try again. One notice per new version (`notified_app_update`).
- Install: `AppUpdateRows` > `ConfirmDialog` (only when `useRunningWork` lists work a restart would cut off) > `downloadAndInstallAppUpdate` > `relaunchApp` (best effort).
- Release: `ci.yml` runs on every PR and push to `main` on `windows-11-arm`. `release.yml` runs on tags `v*`: checks secrets and that the tag matches the version files, builds the NSIS installer with `tauri-apps/tauri-action`, creates a draft with installer, `.sig` and `latest.json`; publishing is manual. `release-notes.yml` copies the release notes into `latest.json`.
- Scripts: `scripts/version-files.mjs`, `npm run version:bump -- <x.y.z|patch|minor|major>`, `npm run version:check`, `npm run release -- <bump> [--dry-run]`; the `/release` skill wraps it. Steps and gotchas: `docs/repo/release.md`. Local feed: `scripts/updater-test/` (`serve-feed.mjs` on `127.0.0.1:8765`).

## Setup guide
- Trigger: `readFirstRunFacts` (preference `setup_completed`, GenieX installed, a downloaded chat model) -> `firstRunAction`: a saved preference decides; with GenieX installed and a model downloaded the guide is marked done silently; otherwise it shows. `SetupGuard` redirects to `/setup/welcome` when due. Finish and Skip write the preference and go to `/`.
- Steps: Welcome; Runtime (`RuntimeInstallCard`: GenieX "Chat engine" required; `sd-cpp` "Image engine" and `sherpa-onnx` "Speech engine" optional; Next waits for the chat engine only); Model (`RECOMMENDED_CHAT_MODELS`: unsloth Qwen3.5-0.8B-GGUF, gemma-4-E2B-it-GGUF, Qwen3-4B-GGUF, gemma-4-E4B-it-GGUF; `pickSetupVariant` takes Q4_0, else Q4_K_M, else another 4-bit file; Finish never waits for the load).
- The download pipeline runs from `App.tsx`, so downloads continue on the setup screens. Reopen: Settings > Application & Runtime, "Run setup".

## Invariants and gotchas
- Routes live only in `src/Navigation.tsx`; `App.tsx` stays scaffolding; `invoke()` and event APIs only in `src/services/`.
- Rust commands return `Result<T, String>`; no panics in commands; one domain per module; never edit an applied migration.
- IPC contract: a signature change updates `src/services/*` in the same change, and mirrors any error text the frontend classifies.
- Offline rule: anything from the internet shows a skeleton while loading, a Try again block (`RetryBlock`) on failure, and a classifiable error from Rust (`useAsyncData`). Installed-model pages read only the database.
- Warmup hang risk: `load_model`'s warmup and the streamed reply can hang when the server stops answering. A known risk, not a fixed one; validate this path when it changes (README, Known issues).
- Benchmark lock: `ensure_no_active_run` refuses load, unload, chat and compaction during a run.
- One main server; loading replaces the model; `unload_all_models` is the only unload.
- Write-once capability rule (`plan_write`): a `works` result is never overwritten by a non-works result.
- Archives (`runtimes/archive.rs`): every entry path checked before the first write (no absolute paths, drive prefixes, `..`, NUL bytes, backslashes); links and special entries refused; zip entries all checked (count, name, symlink, declared size) before writing; entry count and bytes capped; permission bits never applied; a failed unpack removes its output; unpack to `.staging-<tag>`, renamed only once the program is found.
- Download allowlists: `download_file` accepts `https://huggingface.co/` and the AI Hub prefix (session-listed zips only); runtime installs require `https://github.com/<repo>/releases/download/`.
- SSE: `commands/sse.rs` `SseLines` is the only SSE line reader.
- `kill_on_drop`: sd-cli, sherpa-onnx and MCP stdio children. The GenieX server is killed by PID through `cleanup_children`.
- Console windows use `CREATE_NO_WINDOW` (`commands/process.rs`), except `explorer`.
- Job slots (`JobSlot<T>`): one job per slot; image and upscale share one slot; speech and enhance share one.
- Stream ownership: `streamId` matches a stream to the session that started it.
- Settings save through `createAutoSaver`; flush before leaving a page or model.
- Think token: `<|think|>` only with thinking on; stripped when off.
- Matched error texts: `Failed to reach`, `Could not reach` and `OFFLINE_PREFIX` (offline); `CLI_NOT_INSTALLED`; "Port N is already in use"; "The tool '<name>' is not running"; "Start the GenieX server first".
- Windows-only code: render, port owners, GPU and NPU counters, power plan, IP Helper; other platforms get empty values or errors.
- Approval toast buttons (`approval_toast.rs`) work only in an installed build; dev builds use the PowerShell app id, the Store build its package id. Clicking a notification does not open the app on desktop.
- Folder paths typed by the model are checked by Rust; the webview only supplies the allowed-folder list.
- Migrations are forward-only: an older build cannot open a database a newer build has migrated.
- Data root (`data_root.rs`): the direct build keeps the Tauri app data folder (`%APPDATA%\com.localgenie.app`). The Store build uses the package's `LocalState` (`%LOCALAPPDATA%\Packages\<family>\LocalState`), because the Store's file view redirects `%APPDATA%` and `%LOCALAPPDATA%` writes into the package, and the GenieX setup and its tools (child processes) do not see that copy. If the `LocalState` folder cannot be created, the Store build silently uses the Tauri folder instead (no message). The data root holds the database, `playground-models`, `runtimes`, `benchmark-files` and `logs`; the speech recordings sit in the cache root.
- The app never removes Downloads or Pictures. The GenieX CLI is found by the rule under Optional runtimes. Its model cache (`%USERPROFILE%\.cache\geniex\models`, or `GENIEX_DATADIR`) belongs to GenieX and is never a LocalGenie target. The direct uninstaller asks about LocalGenie's data and about GenieX separately (`uninstall_cleanup.rs`). Store "Delete app data" removes the data root's files (GenieX setup leftovers included) and keeps the CLI, the model cache and the user's folders (`store_data.rs`, `plan_store_data`).
- Hugging Face API quirks: `downloads` is the last 30 days (`downloadsAllTime` is the total); `siblings` gives file names without sizes (sizes come from `/api/models/{id}/tree/main`); `usedStorage` covers the whole repo, so it misleads for GGUF repos; the context length comes only from `gguf.context_length`.
- Downloads skip MTP and DFlash draft files (`services/hubModels.ts`), which GenieX does not import with the model.
- Dispatch tools default to On unless listed in `DISPATCH_DEFAULT_STATES` (`utils/dispatchTools.ts`): a tool with no saved setting runs without asking. File writes and long media jobs start Off.
- Speech text: the sherpa-onnx command line cannot carry non-ASCII text, so `speech_args.rs` writes accents and typographic marks in ASCII and turns other characters into spaces.
- Playground busy and failure detection matches the wording of Rust errors (`utils/appToolText.ts`: `isSlotBusyMessage`, `isRuntimeMissingMessage`, `isOutOfMemoryMessage`); changing a message breaks the match.

## Limits and constants
| Item | Value | Where |
|---|---|---|
| Tool rounds, calls per round | 5, 4 | `utils/toolLoop.ts` |
| Dispatch cycle, stall, summary limits | 2; 2 in a row; 8 in all | `utils/dispatchGuards.ts` |
| Dispatch approval timeout | 30 min | `utils/dispatchGuards.ts` |
| Dispatch skill share | 15% of window | `utils/dispatchSkills.ts` |
| Auto-retry | 3 tries; 5 s, 15 s, 45 s | `utils/downloadAutoRetry.ts` |
| Tool result budget | 8,000 default; 1,000 to 40,000 | `commands/tools/output.rs` |
| File tools, web fetch, search timeouts | 10 s; 65 s (45 s read); 60 s | `commands/tools/limits.rs` |
| Text read, image read, write | 1 MiB; 5 MiB; 1,000,000 bytes | `commands/tools/limits.rs` |
| Attachments | 4 per message; media 10 MB; text 512 KB | `utils/attachments.ts`, `commands/attachments.rs` |
| Picture caps | 1024 x 1024 area; steps 1 to 50 | `utils/imageSizeBounds.ts` |
| Compaction | threshold 50 to 90 (default 70); 128 to 1024 output tokens | `utils/compactionSettings.ts`, `commands/compaction.rs` |
| Benchmark step timeout | 600 s | `benchmark_runner/` |
| Runtime release cache | 1 hour | `runtimes/release.rs` |
| Hub request timeout | 30 s | `services/hubApi.ts` |

## Tests
- Frontend: vitest (`npm test`), `*.test.ts` beside most `utils/`, `services/`, `stores/` files; `routePaths.test.ts` reads `Navigation.tsx` as text; `contentSecurityPolicy.test.ts` reads `tauri.conf.json`. One component test: `PlaygroundHubDetailContent.test.tsx` (static markup); no other UI component tests.
- Rust: inline `#[cfg(test)]` modules, including migrations, `database/orm_roundtrip_tests.rs`, the Store and channel modules (`data_root`, `distribution`, `toast`, `startup_task`, `store_data`, `download_leftovers`), the GenieX install messages and CLI discovery (`cli.rs`), `commands/tools/**`, `commands/dispatch/tests.rs`, `commands/aihub/*_tests.rs`, `commands/playground/**`, `runtimes/`, `capability_scan/tests.rs`, `model_settings.rs`, `model_capabilities.rs`, `chat_helpers.rs`.
- Commands: `npm run check`, `npm run lint`, `npm test`, `npm run build`; `cargo check`, `cargo clippy`, `cargo test` in `src-tauri/`. CI runs the same on `windows-11-arm`.

## Technical debt
Open engineering items, verified in the code on 2026-12-19. Items dated 2026-12-23 were added with the Store channel work. Each is small unless noted.
- Audit: `cargo audit` reports no vulnerabilities after the SeaORM 2 upgrade. Five unmaintained transitive crates remain and none can be fixed here: chrono (direct, and via sea-orm), ttf-parser (via pdf-extract), zbus_names, zvariant and zvariant_derive (via zbus 5, through tauri-plugin-notification).
- Picture area cap `IMAGE_MAX_AREA` (1024 x 1024, `utils/imageSizeBounds.ts`) is a stopgap; remove it when large sizes work. A 2048 px CPU job ran over 9 minutes in one test.
- OCR size gate missing: `ocrBlockedReason` (`utils/ocr.ts`) has no size check; `upscaleBlockedReason` does (the README lists this as a known issue).
- Migration `m20261020_000001_add_repo_columns` ignores every ALTER error (`let _ =`), so a failed column add is silent. Applied migration: do not edit it.
- `DEFAULT_BASE_URL` (`commands/constants.rs`) repeats `DEFAULT_PORT` as a literal.
- `list_downloaded_models` (`commands/database/downloaded_models.rs`) returns the full `model_card` text the grid does not need.
- `updateLastAssistantMessage` (`stores/chatStore.ts`) rebuilds the message and `contextChars` on each flush (once per animation frame).
- The start sequence for a model server is repeated by hand in `components/playground/OcrPanel/startOcrServer.ts` and `shell/Header/useModelLoader.ts`; a change to one must be mirrored.
- Typed event payloads and typed errors are not in place: the UI matches error text (`utils/chatError.ts`, `utils/appToolText.ts`), so a changed message breaks the match.
- `aihub_list_models` drops card-info read errors (`commands/aihub/catalog.rs`, `card_info(...).ok()`): a network drop lists models without card facts and shows no error. Those rows are not cached, so the next open reads them again.
- Playground model downloads are checked against the length the server states, not a hash; a wrong file of the same length passes.
- GenieX install cancel: `runtimes/geniex/install.rs` leaves the silent setup running after a cancel, and the operation lock is released, so Resume or Uninstall can run beside it (README lists it as a known issue).
- RAM estimate constants (10% compute buffer with a 256 MiB floor, 120% and 110% factors, 8192 context cap, 4096 fallback in `ram_estimate.rs` and `model_ram.rs`) are not checked against measured memory.
- `toolStore.refreshTools` sets the tool list without `loaded`: after a failed first load, a status event can fill the list while Settings still shows its retry.
- Benchmarks do not record bandwidth, thermals or VRAM (no source in `src/` or `src-tauri/`). Compute and power recording are not yet checked against a live model.
- `hasAudioEncoder` (`clip.has_audio_encoder`, from `get_model_capabilities`) is unverified against a real projector file.
- Keepalive: a long Playground job can let the main server free the chat model (`services/toolModelSwap.ts`, kept-model path). Not checked against a real server.
- Installer: `src-tauri/windows/English.nsh` is copied from Tauri's dev branch and may drift from the bundler's pinned version. The GenieX Inno silent flags and the uninstaller name are assumed, not tested on a clean machine.
- Store delete: a failure after the database closed leaves the app running with no database; only a restart recovers (`store_data.rs`; the message asks for it). The step is not rolled back.
- Store notices and the StartupTask were checked by the owner on one PC (2026-12-23); other PCs and a clean install are not checked.
- Discard plans are in memory (`DownloadRegistry`): a discard of a partial file left by an earlier app session removes nothing (code-read; whether the UI can reach such a file is unverified).
- MCP: no `tools/list_changed` handling; a server that changes its tools keeps the old list until Refresh. Output redaction is partial (`redact.rs`, module comment).

## Docs/agents landscape
- `docs/repo/*`: repo knowledge, maintained by `knowledge-sync`. `db-architecture.md`, `geniex-server-behaviour.md`, `ui-guidelines.md`, `code-quality.md`, `release.md`, `runtime-compatibility.md`, `project-overview.md`.
- `docs/geniex-cli-reference.md` (full `geniex` CLI flags, kept as written).
- Public references, not local copies: Hugging Face Hub API docs https://huggingface.co/docs/hub/api (OpenAPI: https://huggingface.co/.well-known/openapi.json); GGUF spec https://github.com/ggml-org/ggml/blob/master/docs/gguf.md.
- Plans and research are not kept in the repo (the record is in git history). Open items are in README.md (Roadmap); the findings are in `runtime-compatibility.md`, `geniex-server-behaviour.md` and this map. README.md also holds Known issues: `knowledge-sync` updates that section and the Technical debt list below.
- `CLAUDE.md`: essentials and routing. `tasks.md`, `tasks-ordered.md`, `manual-checklist.md`: root, local, gitignored.
- `.claude/agents/`: `repo-default`, `rust-expert`, `react-expert`, `geniex-specialist`, `knowledge-sync`. `.claude/skills/`: `rust-quality`, `typescript-react-quality`, `ship-main` and `release` (user-invoked).- `.github/workflows/`: `ci.yml`, `release.yml`, `release-notes.yml`. `scripts/`: version, release and updater-test scripts.

## Known doc drift
- No agent in `.claude/agents/` mentions Dispatch (grep). `geniex-specialist` does not record the runtime 11 and 12 split or the runtime 2, 3 and 6 results (unverified this pass; see `geniex-server-behaviour.md`). Agents are not edited by knowledge-sync.
- `src-tauri/src/model_settings.rs`: `SystemBlock` still has `Datetime` and `Platform` kinds (a test uses `datetime`); the frontend drops them on read (`knownBlocks`). Code in `src-tauri/`, not edited here.
- `src-tauri/src/migrations/m20261024_000001_message_attachments.rs`: the doc comment gives the attachment JSON as `{ id, kind, name, size, ... }`; the frontend also stores `path` and `chars`. Code comment, not edited here.
- `src-tauri/src/commands/aihub/catalog.rs` (about line 80): `card_info(...).await.ok()` hides a card read failure, so `aihub_list_models` can list models without card facts and no error during a network drop (code-read, not run). Not fixed here.
- `runtimes/geniex/install.rs` says a failed install keeps the setup file for a retry (a retry downloads it again); `runtimes/spec.rs` says the user runs the setup program (the app runs it silently) (unverified this pass).
- `utils/runtimeSpecifics.ts` says the GenieX uninstall leaves model files alone; the uninstaller's effect on them is not checked.
- `shared/thinking-patterns.json` says Gemma 4 markers are unconfirmed in a live run; work notes say verified. Owner to update (unverified this pass).
- Two width hooks: `src/hooks/useElementWidth.ts` and `src/components/playground/AudioWaveformPlayer/useExactElementWidth.ts` differ in rounding (unverified this pass).
- `DownloadStatusBadge` labels every cancelled entry "Paused"; a GenieX install cancelled during its silent setup may still run.
- `tasks.md` backlog item "graph on the sidebar showing CPU/GPU/NPU history" looks implemented by `SystemUsage/`; the collapsible menu and collapsed progress bar were not found. For the user to confirm.
- Typography: some files still use Fluent `Text`, `Caption1`, `Body1`, `Title3` or `Subtitle1` instead of `ui/Typography` (count not redone; unverified).
- Removed from this list in this rewrite: the `dispatchStore` comment (names `services/dispatchRunner/`, correct); the `formatContextLength` doc (matches `8K`); the orphan comments in `imageToImageText.ts` (not found).
- `README.md` (Overview, "Your data stays on your computer") gives the data folder as `%APPDATA%\com.localgenie.app` for both builds; the Store build uses the package's `LocalState` (`data_root.rs`). Outside Known issues, so the owner updates it (2026-12-23).
- `PRIVACY.md` section 2 (direct table) says GenieX is "installed under your user profile"; the code finds it under `%APPDATA%\geniex-cli` or `%LOCALAPPDATA%\GenieX CLI` (`cli.rs`). The install location is set by GenieX's installer, not checked here. Owner decides (2026-12-23).