# Project decisions and terms

What the app is, its stack and its flows are in `README.md` (features, requirements) and `codebase-map.md` (stack, flows). This file keeps only the decisions, non-goals and terms that neither says.

## Decisions and constraints
- Models never run inside the app. Chat and OCR run through the GenieX server; image, speech and upscaling run through optional runtimes (`sd-cli`, sherpa-onnx). Image, speech and upscaling models do not use the NPU; the audio tool is CPU only.
- Hugging Face and AI Hub models are downloaded by the app and imported into GenieX with `--model-hub localfs`. The app never uses a hub pull.
- One GenieX server and one loaded chat model at a time. Dispatch runs one model turn at a time for the whole app.
- Qualcomm AI Hub code is read-only and still in progress. Do not expand it without a decision.
- `geniex` names stay where the external CLI or an existing install needs them (the `geniex` command, the legacy `geniex.db` file that startup renames). Other names use LocalGenie's own terms.
- No telemetry and no analytics SDK. Network access is limited to the services listed in `README.md` (Privacy).
- Two builds from one code base: the direct NSIS installer (GitHub, self-updating) and the Microsoft Store MSIX package (the Store updates it, and the app makes no update request). Features and data handling match, except the Store data folder and Start with Windows (see `codebase-map.md`).
- Tests are Rust `#[cfg(test)]` modules and Vitest unit tests on pure rules. There is one React component render test; UI changes are otherwise checked by hand (`manual-checklist.md`, local).

## Non-goals (for now)
- Platforms other than Windows on ARM (x64 is not built). The Microsoft Store package is built locally (`release.md`), not in CI.
- A free-form shell command tool for chat or Dispatch.
- Model downloads outside Hugging Face, AI Hub and the release lists named in `README.md`.

## Terms
- **GenieX**: Qualcomm's local inference CLI and server (`geniex serve`). The chat engine. Its own docs: `geniex-cli-reference.md` and `geniex-server-behaviour.md`.
- **Runtime**: an installable component listed in Settings > Runtimes. GenieX is required; stable-diffusion.cpp (`sd-cli`) and sherpa-onnx are optional.
- **Compute target**: CPU, GPU or NPU, chosen in the header. Sent as a load parameter, per server.
- **Load parameters**: `nctx`, `ngl`, `compute`, power mode and speculative settings. They must go with every request, or the model reloads.
- **Sidecar**: a companion file downloaded with a model, such as the vision projector (`mmproj`). Chosen by `pickSidecars`.
- **Capability scan**: probes that record what a model can do (thinking, tool calls, vision, audio). Stored per model.
- **Playground**: the page for image, speech, audio tool, upscaling and OCR models.
- **Dispatch**: background conversations on the loaded model, with the Dispatch tool set. Schedules start them only while the app is open or in the tray.
- **Tool server**: a second GenieX server on its own port, used by tool jobs (OCR), so the chat model stays loaded.
- **Tool grant**: an "Allow for this conversation" approval for one tool or one of its targets.
- **Hub model**: a model the user added from Hugging Face or the release lists (as opposed to a curated one).
