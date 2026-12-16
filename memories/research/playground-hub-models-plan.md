# Playground models from Hugging Face (plan, 2026-12-16, not started)

## Goal
Browse Playground models like the Hugging Face tab (search, sort, rows, detail page, download), limited to the Playground tools.

## The constraint
A Playground model today is a hand-written recipe in `src-tauri/src/commands/playground/*catalog.rs`, not just a repo:
files (sometimes from several repos), runtime flags, defaults, prompts, engine file names. A Hub repo gives only files and tags.

## What works per category (from the code and a short look at the Hub API)

| Category | From the Hub? | Why |
|---|---|---|
| OCR (vision GGUF) | Yes | One repo with model and projector, and a pipeline tag. Prompts, modes and output cap become generic. Some will not load in GenieX. |
| Text to image, Image to image | Partly | A GGUF repo usually has the diffusion model only. VAE, text encoder and flags depend on the family, so only known families (SD 1.5, SDXL, FLUX.1, FLUX.2 klein, Z-Image) can be set up. |
| Speech to text, Text to speech | Partly, weak metadata | sherpa-onnx repos (mostly `csukuangfj`) have no pipeline tag and hold loose files; the engine must be guessed from the name. The app downloads GitHub `.tar.bz2` releases today. |
| Upscaling, Clean up, Split | No | Very few Hub files in a format the runtimes load. |

So replacing the curated list outright would lose tools. Proposal: **curated models stay, pinned as "Recommended" (tested), with Hub results below.**

## Design
- Models > Playground models gets the Hugging Face tab's toolbar (search, sort, filters) plus the existing tool chips. Rows and detail page are the shared components; downloads go to the download drawer.
- A repo with no recipe is listed greyed out with the reason (family not supported, engine cannot run it, files missing) and no download.
- Rust: a recipe builder per tool (repo to recipe), and a table of user-added models so installed ones survive restarts and offline use. Commands keep taking a model id. Recipe fields are `&'static str` today and become owned.
- Frontend: the Hub browse store becomes one instance per page; a row adapter per tool; a detail route for Hub Playground models.

## Phases (each shippable)
1. OCR from the Hub, with the shared browse UI and the added-models table.
2. Text to image and Image to image for the known families.
3. Speech to text from the GitHub release list (the engine types the app has: Whisper, Moonshine, SenseVoice, NeMo).
4. Upscaling and the audio tools stay curated.

## Decided (2026-12-16)
- Tested curated models stay as cards on top; Hub results below.
- "Uncensored" repos are not filtered out.
- Speech to text starts from the sherpa-onnx GitHub release list, not the Hub.
- Models the app cannot run are shown greyed out with the reason.
- Text to speech later uses the same GitHub source (proposed).
