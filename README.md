# LocalGenie

LocalGenie is a desktop app for running large language models on your own computer. It is a Tauri 2 interface for Qualcomm's GenieX CLI, which runs local models on the CPU, GPU and NPU. The app downloads models from Hugging Face and Qualcomm AI Hub, imports them into GenieX, starts the local GenieX server, and gives you a chat, a Playground for image, speech and OCR models, background tasks and benchmarks in one window.

LocalGenie is an independent project. It is not affiliated with, sponsored by or endorsed by Qualcomm Technologies, Inc. GenieX is Qualcomm's product.

<!-- Screenshot: to be added -->

## Features

- **Chat:** streamed replies, per-conversation settings, pictures, audio clips and text files as attachments, tool use with approval, optional summaries of long conversations, pinned conversations.
- **Model library:** downloads from Hugging Face (resumable) and the Qualcomm AI Hub catalogue, import into GenieX, a capability scan and a RAM estimate for each model.
- **Playground:** text to image, image to image, image upscaling, an audio tool (speech to text, text to speech including voice cloning, clean up or split), and OCR. Image, speech and upscaling models run in optional runtimes installed from Settings.
- **Tools and MCP:** file reading and writing in folders you allow, web page reading and search, and Model Context Protocol servers you add. Each tool is Off, Request approval or On.
- **Dispatch:** background conversations that keep running while the app is in the tray, with schedules, attached skills, a small memory, notes and approvals.
- **Benchmarks:** prompt library, test suites, saved runs, comparison charts with CSV and PNG export.
- **Tray and notifications:** optional keep-running-in-the-tray, desktop notices for finished background work and for new versions of the app and its runtimes.
- **Offline use:** local models and chat need no internet. Pages that read from the internet show a retry when the connection is down.

## Requirements

- **Windows on ARM (Snapdragon X series) is the supported target for now.** The app is built and tested only for that platform.
- **GenieX CLI:** install it from Settings > Runtimes. The app runs the CLI's installer and keeps it updated.
- **Internet access** to browse and download models, and for update checks. Local models and chat work without it.
- **Optional runtimes** (Settings > Runtimes): stable-diffusion.cpp for image models and sherpa-onnx for the audio tools. The audio tools run on the CPU only. Image models run on the CPU by default; the GPU is optional and slower on the models tried so far. Playground image, speech and upscaling models do not use the NPU. OCR models run through GenieX and can use the NPU for the picture part.
- **Disk space:** model files are often several gigabytes each.

## Install

Download the installer from the [GitHub Releases page](https://github.com/andrew-c0/LocalGenie/releases). It is a per-user installer and does not need administrator rights. The installer is not code-signed yet, so Windows SmartScreen shows a warning. The app checks for new versions and installs them when you agree.

## Build from source

Prerequisites:

- Node.js 20.19 or newer, or 22.12 or newer
- Rust 1.94 or newer
- The [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for Windows (Microsoft C++ build tools and WebView2)

```sh
npm install

npm run dev        # run the app in development (tauri dev)
npm run check      # TypeScript check (tsc --noEmit)
npm run lint       # Biome lint of src/
npm test           # Vitest

# in src-tauri/
cargo check
cargo clippy --all-targets
cargo test

npm run build      # build the installer (tauri build)
```

The CI workflow runs the same checks on a Windows ARM runner.

## Repository layout

| Path | What it is |
|---|---|
| `src/` | React 19 and TypeScript frontend: pages, components, stores and the service layer that calls the backend |
| `src-tauri/` | Rust backend: Tauri commands, the SQLite database (SeaORM), the runtimes, the tools and the GenieX server control |
| `scripts/` | Version bump and check, release and release-notes scripts, and a local updater test feed |
| `shared/` | Data read by both sides (the thinking-token patterns and their test cases) |
| `public/` | Static files served with the app (icon, boot script) |
| `docs/` | Project knowledge: `repo/` notes on the architecture, runtimes and the GenieX server, and the GenieX CLI reference |
| `.claude/` | Rules, agent and skill definitions for Claude Code |
| `.github/workflows/` | CI on every push and pull request, and the release workflows for version tags |

Start with `docs/repo/codebase-map.md`.

## Privacy

- **Your data stays on your computer.** Chats, settings, benchmark results and the database are kept in the app data folder (`%APPDATA%\com.localgenie.app`; the Microsoft Store build keeps it in the package's data folder instead). Chat models are stored in GenieX's model cache; Playground models are stored in the app data folder.
- **Network use is limited to these services:**
  - Hugging Face (`huggingface.co`), to browse and download models.
  - Qualcomm AI Hub's public asset storage, for the AI Hub catalogue and its downloads.
  - GitHub (`github.com`, `api.github.com`), for app and runtime update checks, runtime downloads, and the release lists of the sherpa-onnx speech models and the upscaler repository.
  - The web tools, only when you turn them on and a chat or Dispatch task uses them: pages you allow for `web_fetch`, and the search sources you enable (Wikipedia, DuckDuckGo, Hacker News, Stack Overflow, crates.io, npm).
  - MCP servers you add run with your permissions and contact whatever they are set up to contact.
- The GenieX server runs on your computer, on 127.0.0.1.
- **No telemetry.** The code and its dependencies contain no analytics or crash-reporting SDK.

## Roadmap

These items are planned, not promised:

- **NPU for the Playground:** run image, speech and upscaling models on the Snapdragon NPU. The planned route is ONNX Runtime with Qualcomm's QNN provider. Not started.
- **Dispatch memory suggestions:** the model suggests facts to remember on its own, not only when asked. You still accept or reject each one.
- **Dispatch file and notification tools:** find, append, create folder, move and rename files inside the folders you allow, a Windows notification tool for scheduled runs, and opening a page or file with approval. A free-form shell command tool is not planned.
- **Dispatch skills:** import and export of `SKILL.md` files, and skills the model can load itself.
- **Dispatch quiet checks:** a recurring task that reports only when something changed.
- **Web search:** more sources, such as arXiv and GitHub search.
- **Tool activity:** a list of recent tool calls in Settings > Tools.
- **Model cards:** a runtime verdict on each Hugging Face card, worked out from the model's architecture, so a card can say whether GenieX can run it.
- **Vision projector repair:** download only the missing projector for a model that was imported without one.
- **Load-time settings scan:** an opt-in scan of settings that only apply when a model loads. It reloads the model, so it is kept separate from the sampling scan.
- **Documents and audio in chat:** reading Word documents and audio files as text.
- **More speech and upscaling models:** 2x upscalers and streaming speech recognition (see `docs/repo/runtime-compatibility.md`).
- **Installer signing:** a code-signed installer, so Windows does not show a warning (the Microsoft Store package is signed by the Store).
- **Dispatch channels and agents:** a chat-app channel for Dispatch, and an external agent runner.

## Known issues

These are active limits that a user can see:

- **Adreno GPU and large pictures:** vision models fail with HTTP 500 on large pictures on the Adreno GPU, because the GPU driver limits a single buffer to 2 GiB. Playground pictures are capped at 1024 × 1024 pixels in area for now.
- **A model load can hang:** the warmup request in a model load may never get a reply, so the chat waits. Stop the server (Logs) and load the model again.
- **GPU in the Playground:** slower than the CPU on the models tried, and it can give blank white images with the CFG setting above 1. The app turns batched CFG off for the GPU, and the default is the CPU.
- **Speech text:** text to speech writes accented letters as plain letters and drops other scripts, because the speech program's command line cannot carry them. Most curated speech models are English only.
- **OCR and large pictures:** the OCR Run button stays enabled for a picture over 1024 px; the Upscale button blocks such a picture.
- **Some Hugging Face GGUF repos cannot be imported:** GenieX skips weight files with `mtp` in the name. Renaming the folder and files to remove `mtp` lets the import succeed.
- **Missing vision projector:** a model downloaded from a repo that had a projector-naming problem may have no vision projector and so no vision. Download it again; there is no projector-only action yet.
- **No single-model unload:** stopping the server is the only way to free a model.
- **No stop sequences:** the GenieX chat endpoint ignores the `stop` setting, so LocalGenie has none.
- **Cancelled GenieX install:** cancelling an install while its silent setup runs does not stop the setup, and Resume can start a second one.
- **Web search:** every search source is off until you enable it in Settings > Tools. The DuckDuckGo source is unofficial and rate limited, and it pauses for 15 minutes when DuckDuckGo challenges it.
- **MCP secrets:** environment values and headers of MCP servers, often API tokens, are stored as plain text in the local database.
- **Dispatch tool approval:** a tool with no saved setting runs without asking in Dispatch. Most Dispatch tools are On by default; file writes start Off.
- **Dispatch timing:** schedules run only while the app is open or in the tray. A run missed while the app was closed is skipped. A queue does not survive a restart; its conversations are marked interrupted and can be resumed.
- **Notices:** desktop notices have no click action. Windows can hide a notice (for example with Focus assist), and it is not sent again.
- **Microsoft Store data:** the Store build keeps its app data in the package's `LocalState` folder, which Windows deletes when the app is uninstalled. Settings > Storage > Delete app data removes it on purpose.
- **Downgrades:** the database is upgraded only forward. An older build cannot open a database that a newer build has changed, so keep a backup before you downgrade.
- **Windows only:** web page rendering, the GPU and NPU usage counters, power readings and the port lookup for the server work on Windows only.
- **Live testing:** not every feature has been run against a live model yet.

## Third-party software

| Component | Used for | Licence | Source |
|---|---|---|---|
| GenieX CLI (Qualcomm) | Runs the models, with llama.cpp and QAIRT backends | BSD 3-Clause | https://github.com/qualcomm/GenieX |
| stable-diffusion.cpp (LocalGenie uses the fork `andrew-c0/stable-diffusion.cpp`) | Image models and upscalers (`sd-cli`) | MIT | https://github.com/leejet/stable-diffusion.cpp |
| sherpa-onnx | Speech and audio models | Apache 2.0 | https://github.com/k2-fsa/sherpa-onnx |
| llama.cpp (inside GenieX) | Language and vision model inference | MIT | https://github.com/ggml-org/llama.cpp |

Models are downloaded from Hugging Face, Qualcomm AI Hub and the release lists named above. Each model keeps its own licence, which the app shows on the model's card. LocalGenie does not relicense any model. The app's Rust and JavaScript dependencies keep their own licences; see `Cargo.toml` and `package.json`.

## Contributing

LocalGenie is a work in progress and has no formal contribution guide yet. Read `CLAUDE.md` and `docs/repo/codebase-map.md` first, and run the checks listed under Build from source before you propose a change.

## License

MIT License. Copyright (c) 2026 andrew-c0. See [LICENSE](LICENSE).
