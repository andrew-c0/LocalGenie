# LocalGenie

Tauri 2 desktop UI (React 19 + TS frontend in `src/`, Rust backend in `src-tauri/`) for Qualcomm's GenieX CLI, which runs local LLMs on CPU/GPU/NPU. Models are downloaded directly by the app (Hugging Face GGUF, and Qualcomm AI Hub assets: QAIRT zips from the public bucket, and llama.cpp GGUF files from Hugging Face), then imported through GenieX's local import (`--model-hub localfs`), not hub-pulled. The AI Hub tab is a read-only catalog with per-asset download (zip import for runtime 11; GGUF download for runtime 12). The Playground's text-to-image, image-to-image and upscaling models run in stable-diffusion.cpp (`sd-cli`) and its speech to text / text to speech (incl. voice cloning) / audio-to-audio models in sherpa-onnx (CPU only); both are optional runtimes installed from Settings > Runtimes, not run through GenieX, and their files are not imported. The Playground's image, speech, transcription and OCR models are also tools the chat model and Dispatch can call (off by default). The GenieX CLI is itself a runtime in that same list (installed, updated and removed there). The Playground's OCR tab is the exception: its vision-language models (HF GGUF) are downloaded and imported into GenieX like Models tab downloads, and run through the GenieX server. Dispatch (the `/dispatch` page) runs background conversations on the loaded model with the tools set for Dispatch, one turn at a time, and keeps going while the app runs in the tray. Dispatch schedules (`/dispatch/schedules`) start conversations on a timer, only while the app is open or in the tray; a run missed while the app was closed is skipped, not made up. Project is a work in progress.

## Read first
- `memories/repo/codebase-map.md` - architecture, commands, events, DB, flows, invariants and technical debt (start here)
- `memories/repo/ui-guidelines.md` - design and UX rules for any new or changed page
- `memories/geniex-cli-reference.md` - full `geniex` CLI flags (kept as written; updated when the CLI changes)
- `memories/repo/` - the one source for repo knowledge and explanations of changes: `project-overview.md`, `runtime-compatibility.md` (which runtime runs which model, and why not the others), `geniex-server-behaviour.md` (GenieX server facts LocalGenie depends on), `db-architecture.md`, `cli-update.md`, `code-quality.md`, `release.md`, `ui-guidelines.md`
- `README.md` - public overview, with the Roadmap and the Known issues (active user-visible limits)
- Rules and agents live in `.claude/`

## Agents and routing
Working agents: `.claude/agents/` (`rust-expert`, `react-expert`, `geniex-specialist`, `repo-default`, `knowledge-sync`). Skills: `.claude/skills/rust-quality`, `.claude/skills/typescript-react-quality`.
- Work under `src-tauri/` goes to `rust-expert`. Work under `src/` goes to `react-expert`. CLI, `geniex` or server behaviour goes to `geniex-specialist`.
- A change that crosses `src/` and `src-tauri/` (an IPC contract change) goes to `repo-default`, which splits it between the specialists.
- Docs sync goes to `knowledge-sync`.
- For a change in one area, delegate to that agent. Do not hand back a change that spans both halves without saying so.
- External references, read on demand (public, not copied into the repo): Hugging Face Hub API https://huggingface.co/docs/hub/api and its OpenAPI document https://huggingface.co/.well-known/openapi.json; GGUF file format https://github.com/ggml-org/ggml/blob/master/docs/gguf.md
- `tasks.md` - current backlog. `tasks.md`, `tasks-ordered.md` and `manual-checklist.md` (the manual tests, ordered by effort, each with a stable ID `Tnnn`) live at the repo root, are gitignored and stay local: never commit or push them; docs in the repo only name them

## Commands
`npm run dev` (tauri dev) - `npm run check` (tsc) - `npm run lint` (biome) - `npm test` (vitest) - `cargo check` / `cargo clippy` / `cargo test` in `src-tauri/` - `npm run build`.

## Essentials
- `invoke()` only in `src/services/`; routes only in `src/Navigation.tsx`; `App.tsx` stays scaffolding.
- Rust commands return `Result<T, String>`, no panics; one domain per module; never edit applied migrations.
- Changing a `#[tauri::command]` signature is an IPC contract change: update `src/services/*`.
- Anything that loads from the internet is built with offline handling: skeleton while loading, a Try again block on failure, a classifiable error from Rust (details in the `react-expert` and `rust-expert` agents).
- Model load/chat has a known warmup-hang risk; validate that path, don't assume it is fixed.
- Keep docs short; don't duplicate facts across files.

## Keeping knowledge current
After new commits, run the `knowledge-sync` agent (`.claude/agents/knowledge-sync.md`). It reads git history since `.claude/knowledge-sync.state` and updates the codebase map, the notes, the Known issues section of `README.md` and the Technical debt list in the codebase map.
