# Runtime and compute compatibility

Which runtime runs which model type, and on which compute unit, on Windows ARM64 (Snapdragon X Elite: Oryon CPU, Adreno X1-85 GPU, Hexagon NPU). Results come from manual tests on that machine unless marked "(unverified)". "not tried" means nothing was run, not that it fails. Active limits: README.md (Known issues). Test steps: `manual-checklist.md` (local).

Legend: **yes** = works and offered. **experimental** = offered behind a warning. **works, not offered** = runs in a manual test, the app does not expose it. **no** = fails or unsupported. **not tried** = untested.

## Runtimes

| Runtime | Installed from | Runs | Used by |
|---|---|---|---|
| GenieX CLI and server (llama.cpp and QAIRT backends) | The GenieX installer | Language and vision-language models | Chat, Benchmarks, OCR |
| stable-diffusion.cpp (`sd-cli`, fork `andrew-c0/stable-diffusion.cpp`) | Settings > Runtimes | Diffusion image models, ESRGAN upscalers | Text to image, Image to image, Image upscaling |
| sherpa-onnx (prebuilt `shared-MT-MinSizeRel`) | Settings > Runtimes | ONNX speech models | Audio tool: speech to text, text to speech (incl. cloning), clean up or split |

## Matrix

| Model type | Runtime | Models in the app | CPU | GPU (Adreno) | NPU (Hexagon) |
|---|---|---|---|---|---|
| Chat LLM / VLM (GGUF) | GenieX, llama.cpp | Any GGUF the user downloads | yes | yes (Run on row) | yes (`Q4_0` has the best support). `hybrid` is a GenieX value, not in the Run on row |
| Chat LLM (AI Hub, QAIRT) | GenieX, QAIRT | AI Hub catalog downloads | no | no | yes (NPU only by design, unverified) |
| OCR (VLM, GGUF + projector) | GenieX server, llama.cpp | 6: PaddleOCR-VL 1.6, GLM-OCR, MiniCPM-OCR 1.0, Qwen3-VL-2B, dots.ocr, DeepSeek-OCR | yes | works for PaddleOCR-VL, slowest; MiniCPM-OCR not tried | works for both; decodes slower than CPU, starts sooner |
| OCR vision encoder | GenieX server (`vit_compute`) | same | yes (`CPU`) | no: the app sends only `CPU` or `HTP0` | yes (`HTP0`), about 3x faster than CPU. DeepSeek-OCR is always CPU (NPU output was bad on GenieX 0.12.0, unverified) |
| Text to image | stable-diffusion.cpp | 8: SD 1.5 (Q4), SD-Turbo (Q4), FLUX.2 klein 4B and 9B (Q4), SDXL base (Q4), SDXL-Turbo (Q8), Z-Image Turbo (Q4), FLUX.1 schnell (Q4) | yes (default) | experimental: slower than CPU on the models tried; blank images with CFG above 1 unless `--batched-cfg off` (sent for any non-CPU device) | no |
| Image to image | stable-diffusion.cpp | 6: SD 1.5, SD-Turbo, SDXL base, SDXL-Turbo (init image, re-draw); FLUX.2 klein 4B and 9B (reference edit) | yes | not tried | no |
| Image upscaling | stable-diffusion.cpp | 5: Real-ESRGAN x4plus anime 6B, 4xNomos2 hq MoSR, Real-ESRGAN x4plus, 4xNomosWebPhoto ESRGAN, 4xNomos8kSC | yes (about 10 to 16 s for 256 to 1024 px) | not offered (CPU-only row); a manual test aborted with `GGML_ASSERT(dst->extra)` in the OpenCL add kernel | no |
| Audio tool: speech to text | sherpa-onnx | 9: Whisper tiny.en, base.en, base, small.en, turbo; Moonshine tiny, base; SenseVoice; Parakeet TDT v3 | yes | no (CPU-only tool) | not tried |
| Audio tool: text to speech, cloning | sherpa-onnx | 8: Kitten nano, Piper Lessac, GLaDOS, LibriTTS-R, Matcha LJSpeech, Supertonic 3 (English), Kokoro multi-lang, Pocket TTS (cloning) | yes | no (CPU-only tool) | not tried |
| Audio tool: clean up or split | sherpa-onnx | 7: GTCRN simple, DPDFNet baseline, DPDFNet2, DPDFNet2 48 kHz, DPDFNet4, DPDFNet8, Spleeter 2 stems | yes | no (CPU-only tool) | not tried |

Model lists: `catalog.rs` (image), `ocr_catalog.rs`, `upscale_catalog.rs`, `audio_catalog.rs`, `speech_catalog/recipes.rs`. Counts match the code.

## Why some cells are missing

- **OCR vision on GPU:** the app's vision setting has only CPU and NPU (`VisionCompute`). A manual test found GenieX rejects `GPU`, `gpu`, `npu`, `HTP2` and `hybrid` for the encoder ("Invalid input parameters", unverified here).
- **Image GPU:** the OpenCL backend runs but is slower than CPU on the models tried, gives blank images without batched CFG off, and crashes in the upscaler. The cause inside ggml-opencl is not confirmed. The app defaults to CPU; the compute help text warns about GPU.
- **sherpa-onnx GPU and NPU:** the prebuilt ONNX Runtime has no DirectML provider (unverified). The QNN options need QNN-format models; the curated models are plain ONNX (unverified).
- **stable-diffusion.cpp NPU:** upstream has no Hexagon backend. A community fork runs two models on the NPU through ggml-hexagon; it is not our fork (unverified).
- **Video:** dropped. Wan, LTX and HunyuanVideo are too heavy here; no video route exists in `src/`.
- **AI Hub QAIRT on CPU or GPU:** a QAIRT bundle is built for the NPU, and the CLI coerces an explicit device list to NPU. Not tried on CPU or GPU.

## Notes on reading this table

- Timings are single runs on one machine. OCR figures are for a 900x520 test page.
- SD-Turbo (Q4) needs 4 steps on `sd-cli arm64-1f8133a` at 512 px, CFG 1 (code comment in `catalog.rs`; 2 steps gives noise).
- OCR NPU and GPU cells come from `geniex infer` runs. The app sends `compute` and `vit_compute` per request; end-to-end use is not verified.

## Model sources

- **OCR:** Hugging Face Hub (one repo holds model and projector), run through the GenieX server.
- **Image:** Hub files only for known families (`ImageFamily` in `image_hub.rs`: SD 1.5, SDXL, FLUX.1, FLUX.2 klein, Z-Image), since each needs its own VAE, encoder and flags. A fine-tune whose `base_model` names another base is not offered (unverified: no such check found in code).
- **Speech and audio:** sherpa-onnx GitHub release lists (`speech_hub_release.rs`). The Hub mirrors have no pipeline tag.
- **Upscalers:** curated models, plus GGUF files of `wbruna/upscalers-sdcpp-gguf`. Only 4x files run; others are listed with an `unsupportedReason`.
- Curated models come first; Hub results follow. Repos are not filtered by content (unverified).

## Candidates not used

Decision record; verdicts are not checked in code unless noted.

| Candidate | Verdict | Reason |
|---|---|---|
| ONNX Runtime with the QNN execution provider (AI Hub bundles) | Planned for NPU-only models; not built | Each model needs its own pipeline code. AI Hub, QAIRT, ORT and QNN EP versions must match. No spike done. |
| Windows ML | Not used | Same model range as ORT, but needs the Windows App SDK; Rust access unverified. |
| whisper.cpp | Not used | No QNN backend; sherpa-onnx already runs Whisper. |
| sherpa-onnx with QNN | Not used | The QNN guide targets Android; prebuilt QNN models target SM8850 (unverified). No GPU provider in the Windows ARM64 build (unverified). |
| stable-diffusion.cpp NPU through ggml-hexagon (community repo) | Not used | Runs FLUX.2 klein 4B and Z-Image Turbo, diffusion on NPU, text encoder and VAE on CPU. About 51 s on NPU against 125 s on CPU at 512 px (unverified). Single-author proof of concept, tied to GenieX and llama.cpp versions. |
| Own ggml-hexagon shim inside GenieX | Closed | The session opens with `ADSP_LIBRARY_PATH` set, then GenieX's DLL raises an access violation, even with a matching ggml build (unverified). Needs the Hexagon SDK. |
| QAIRT text-to-image (Genie LVM, SD 3.0, QAIRT 2.49) | Watch | Windows ARM64 support not confirmed; GenieX documents only LLM and VLM. |
| Video generation (Wan, LTX, HunyuanVideo) | Dropped | About 1000 times the compute of one image (estimate), no NPU path. |
| Community ARM64 forks of stable-diffusion.cpp | Not used | The app uses its own fork. |

Build and spike notes:

- The fork's CPU build uses Clang with `-march=armv8.7a+fp16+dotprod+i8mm` (unverified: flag not in this repo). A native build on the runner crashed with an illegal instruction on Snapdragon X; the Clang build ran about 9 times faster than the MSVC build (SD-Turbo, 512 px, 4 steps: about 24 s against 228 s, unverified).
- The fork patches `fflush(stdout)` so `--list-devices` prints after the OpenCL probe (unverified).
- `sd-cli` runs one process per job (`image_job.rs`); a persistent `sd-server` is a later option.
- sherpa-onnx 2.x ignores the espeak-ng data folder (`speech_args.rs`). Kitten, Piper and Matcha need the shared English lexicon `lexicon-en-us.txt`, passed as `--kitten-lexicon`, `--vits-lexicon` or `--matcha-lexicon`, kept once in `<models root>/k2-fsa--sherpa-onnx/`. Kokoro v0.19 needs espeak data and is not offered.
- The GTCRN denoiser writes 16 kHz output (`output_16k.wav`).
- Real-time factors of the sherpa-onnx programs on CPU (lower is faster): Whisper tiny.en 0.044, Moonshine base 0.02, Kokoro 0.84 (unverified).
- Image to image, manual test: SD 1.5 Q4 re-draw at 256 px, 10 steps, strength 0.6, about 28 s, rough. FLUX.2 klein 4B edit at 256 px, 4 steps, about 49 s, correct. Z-Image Turbo has no edit path.

## Speech models and upscalers not offered

`speech_hub_classify.rs` reads sherpa-onnx asset names before anything is downloaded. Order: curated recipe (always supported), other chip, streaming, voice cloning, then engine family. A refused asset shows one of four reasons: `Built for another chip`, `Streaming models are not supported`, `Needs a reference recording (voice cloning)`, `Model type not supported yet`.

Counts are a snapshot from 2026-12-16, not re-counted here (unverified). The release lists change.

| Class | Reason shown | Count (snapshot) | Why not offered |
|---|---|---|---|
| Speech to text for another chip (RKNN, Ascend, QNN, Axera, Hailo) | Built for another chip | 176 | Hardware-specific builds |
| Speech to text, model types not implemented (zipformer offline, conformer, most NeMo, others) | Model type not supported yet | 129 | Engine not implemented |
| Speech to text, streaming | Streaming models are not supported | 101 | Offline recognition only |
| Text to speech, model types not implemented (mostly non-English Piper, Coqui, Mimic3, MMS, others) | Model type not supported yet | 492 | Only English Piper and the listed families are wired |
| Text to speech, voice cloning from a reference clip (ZipVoice) | Needs a reference recording (voice cloning) | 4 | Only Pocket TTS is wired for cloning |
| Clean up speech, VoxLock | Model type not supported yet | 2 | Engine not implemented |
| Voice separation, UVR MDX-Net | Model type not supported yet | 18 | Not wired; licence unclear (unverified) |
| Upscalers that are not 4x (2x files, `.safetensors`, Acly GGUF repo) | `unsupportedReason` in the Hub list | n/a | Only 4x is accepted (`upscale_hub.rs`). `.safetensors` and the Acly repo are not in the code (unverified) |
