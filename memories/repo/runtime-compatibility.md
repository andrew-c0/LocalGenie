# Runtime and compute compatibility

Which runtime runs which model type in LocalGenie, and on which compute unit it works. Windows ARM64 (Snapdragon X Elite, Oryon CPU, Adreno X1-85 GPU, Hexagon NPU). Measured on that machine unless marked otherwise; "not tried" means nothing was run, not that it fails. Active limits are listed in README.md (Known issues); the test steps are in `manual-checklist.md` (local).

Legend: **yes** = works and is offered in the app. **works, not offered** = runs in a manual test but the app does not expose it. **no** = fails or is not supported. **not tried** = untested.

## Runtimes

| Runtime | Installed from | Runs | Used by |
|---|---|---|---|
| GenieX CLI and server (llama.cpp and QAIRT backends) | The GenieX installer | Language and vision-language models | Chat, Benchmarks, OCR |
| stable-diffusion.cpp (`sd-cli`, our fork `andrew-c0/stable-diffusion.cpp`, upstream code plus CI files) | Settings > Runtimes | Diffusion image models and ESRGAN upscalers | Text to image, Image to image, Image upscaling |
| sherpa-onnx (prebuilt `shared-MT-MinSizeRel`) | Settings > Runtimes | ONNX speech models | Audio tool: speech to text, text to speech (incl. voice cloning), clean up or split |

## Matrix

| Model type | Runtime | Models in the app | CPU | GPU (Adreno) | NPU (Hexagon) |
|---|---|---|---|---|---|
| Chat LLM / VLM (GGUF) | GenieX, llama.cpp | Any GGUF the user downloads | yes | yes | yes (Q4_0 has the best support); `hybrid` also exists |
| Chat LLM (Qualcomm AI Hub, QAIRT) | GenieX, QAIRT | AI Hub catalog downloads | no | no | yes (NPU only by design) |
| OCR (VLM, GGUF + projector) | GenieX server, llama.cpp | 6: PaddleOCR-VL 1.6, GLM-OCR, MiniCPM-OCR 1.0, Qwen3-VL-2B, dots.ocr, DeepSeek-OCR | yes | works for PaddleOCR-VL, but the slowest; MiniCPM-OCR not tried | works for both; decodes slower than the CPU but starts sooner |
| OCR vision encoder (the picture-reading part) | GenieX server | same | yes (`CPU`) | no | yes (`HTP0`); about 3x faster than CPU; DeepSeek-OCR is always on CPU (NPU gives garbage with GenieX 0.12.0) |
| Text to image | stable-diffusion.cpp | 8: SD 1.5, SD-Turbo (Q4), FLUX.2 klein 4B and 9B, SDXL base (Q4), SDXL-Turbo (Q8), Z-Image Turbo (Q4), FLUX.1 schnell | yes (default) | works, not offered by default: slower than the CPU, blank images with CFG above 1 unless `--batched-cfg off` | no |
| Image to image | stable-diffusion.cpp | SD 1.5 (re-draw), FLUX.2 klein 4B (instruction edit) | yes | not tried here; needs `--batched-cfg off` (always applied) | no |
| Image upscaling | stable-diffusion.cpp | 5: Real-ESRGAN anime 6B, 4xNomos2, Real-ESRGAN x4plus, 4xNomosWebPhoto, 4xNomos8kSC | yes (about 10 to 16 s for 256 px to 1024 px, newest build) | no: aborts with `GGML_ASSERT(dst->extra)` in the OpenCL add kernel | no |
| Audio tool: speech to text | sherpa-onnx | 9: Whisper tiny.en, base.en, base, small.en, turbo; Moonshine tiny, base; SenseVoice; Parakeet v3 | yes | no | not tried |
| Audio tool: text to speech, voice cloning | sherpa-onnx | 8: Kitten nano, Piper Lessac, GLaDOS, LibriTTS-R, Matcha LJSpeech, Supertonic 3 (English only), Kokoro multi-lang (voices), Pocket TTS (cloning) | yes | no | cloning tested by the user (quality limited by the small model) |
| Audio tool: clean up or split (denoise, split) | sherpa-onnx | 7: GTCRN, DPDFNet baseline, DPDFNet 2, DPDFNet 2 48 kHz, DPDFNet 4, DPDFNet 8, Spleeter 2 stems | yes | no | not tried |

## Why some cells are missing

- **sherpa-onnx GPU:** the prebuilt ONNX Runtime has no DirectML provider, so there is no GPU path. A custom ONNX Runtime build could add one; not planned.
- **sherpa-onnx NPU:** the CLI has QNN options, but they need QNN-format models (context binaries) and the QNN libraries. The curated models are plain ONNX. Not tried, not offered.
- **stable-diffusion.cpp NPU:** upstream has no Hexagon backend. A community fork runs two models (FLUX.2 klein, Z-Image Turbo) on the NPU through ggml-hexagon; it is not in our fork.
- **stable-diffusion.cpp GPU:** the OpenCL backend runs, but is slower than the CPU on the models tried, gives blank images when batched CFG is on, and crashes in the upscaler. The cause inside ggml-opencl is not confirmed; re-test after fork syncs. The app defaults to the CPU and the compute help text warns about the GPU.
- **OCR vision encoder on GPU:** GenieX accepts only `CPU` and `HTP0` here. `GPU`, `gpu`, `npu`, `HTP2` and `hybrid` all fail with "Invalid input parameters". The CLI reference lists `HTP2` as an example; it does not hold on this machine.
- **Video:** dropped. Video models (Wan, LTX, HunyuanVideo) are too heavy for local runs on this hardware and the tab is gone.
- **AI Hub QAIRT on CPU or GPU:** a QAIRT bundle is built for the NPU. The CLI reference says an explicit device list is coerced to the NPU with a warning; running one on CPU or GPU was not tried.

## Notes on reading this table

- Timings are one run on one machine; treat them as rough. OCR figures are for a 900x520 test page.
- SD-Turbo (Q4) needs 4 steps on sd-cli arm64-1f8133a (CPU, 512 px, CFG 1): 2 steps gives pure noise, 4 gives a clean image.
- The NPU/GPU cells for OCR come from `geniex infer` runs; the app sends the same settings per request to the server (`compute`, `vit_compute`), which is not verified end to end yet.
- Update this file when a runtime, a model or a compute path changes. Keep the reasons here.

## Routes by category (Hub versus curated)

- **OCR models:** from the Hugging Face Hub (one repo holds the model and its projector); they run through the GenieX server.
- **Image models:** from the Hub only for known families (SD 1.5, SDXL, FLUX.1, FLUX.2 klein, Z-Image), because each family needs its own VAE, encoder and flags. A GGUF repo of another family is not offered, and a fine-tune whose `base_model` tag names another base is not offered either.
- **Speech and audio models:** from the sherpa-onnx GitHub release lists. The Hub mirrors have no pipeline tag and loose files, so the engine would have to be guessed from the name.
- **Upscalers:** curated models, plus the GGUF files of `wbruna/upscalers-sdcpp-gguf` (only 4x runs).
- Curated models stay on top as the tested choices; Hub results are listed below them. Repos are not filtered by content.

## Candidates not used

| Candidate | Verdict | Reason |
|---|---|---|
| ONNX Runtime with the QNN execution provider (AI Hub bundles) | Planned for NPU-only models; not built | Each model needs its own pipeline code (tokenizer, scheduler). The AI Hub bundle, QAIRT, ORT and QNN EP versions must match. No spike done. |
| Windows ML | Not used | Same model range as ORT, but it needs the Windows App SDK and its Rust access is unverified. |
| whisper.cpp | Not used | No QNN backend, and sherpa-onnx already runs Whisper. |
| sherpa-onnx with QNN | Not used | The QNN guide is for Android (SM8350 and later); the prebuilt QNN models target SM8850. The Windows ARM64 build has no GPU provider. |
| stable-diffusion.cpp on the NPU through ggml-hexagon (community repo) | Not used | Runs FLUX.2 klein 4B and Z-Image Turbo, with the diffusion model on the NPU and the text encoder and VAE on the CPU. One device, about 51 s on the NPU against about 125 s on the CPU at 512 px. Tied to GenieX and llama.cpp versions; a single-author proof of concept. |
| Our own ggml-hexagon shim inside GenieX (2026-10-29) | Closed | HTP0 registers and the session opens with `ADSP_LIBRARY_PATH` set, then GenieX's DLL raises an access violation, even with the matching ggml build. A Hexagon host needs the Hexagon SDK. |
| QAIRT text-to-image (Genie LVM, Stable Diffusion 3.0, QAIRT 2.49) | Watch | Windows ARM64 support is not confirmed; GenieX documents only LLM and VLM. |
| Video generation (Wan, LTX, HunyuanVideo) in stable-diffusion.cpp | Dropped | Too heavy for this hardware (about 1000 times the compute of one image, by estimate) and no NPU path. The Video tab was removed. |
| Community ARM64 forks of stable-diffusion.cpp | Not used | The app builds its own fork (`andrew-c0/stable-diffusion.cpp`). |

Build and spike notes:

- The fork's CPU build uses Clang with `-march=armv8.7a+fp16+dotprod+i8mm`; a native build on the runner crashed with an illegal instruction on Snapdragon X. It ran about 9 times faster than the MSVC build (SD-Turbo, 512 px, 4 steps: about 24 s against 228 s).
- The fork patches `fflush(stdout)` so `--list-devices` prints after the OpenCL probe.
- `sd-cli` runs one process per job, which loads the model and frees it at the end. A persistent `sd-server` is a later option.
- sherpa-onnx 2.x removed espeak-ng. Kitten, Piper and Matcha therefore need the shared English lexicon (`lexicon-en-us.txt`, passed with `--kitten-lexicon`, `--vits-lexicon` or `--matcha-lexicon`; fetched once into `playground-models/k2-fsa--sherpa-onnx/`). Kokoro v0.19 needs espeak data and is not offered. Old espeak folders stay on disk.
- The GTCRN denoiser writes 16 kHz output (`output_16k.wav`), so the UI keeps that name explicit.
- CPU speed of the sherpa-onnx programs (real-time factor, lower is faster): Whisper tiny.en 0.044, Moonshine base 0.02, Kokoro 0.84.
- Image to image (2026-10-30): SD 1.5 Q4 re-draw at 256 px, 10 steps, strength 0.6, about 28 s and rough. FLUX.2 klein 4B edit at 256 px, 4 steps, about 49 s, correct. Z-Image Turbo has no edit path.

## Speech models and upscalers not offered

The classifier (`speech_hub_classify.rs`) reads the sherpa-onnx release asset names before anything is downloaded. Counts are from the 2026-12-16 snapshot; the release lists change.

| Class | Count | Why not offered |
|---|---|---|
| Speech to text built for another chip (RKNN, Ascend, QNN-only assets) | 176 | Hardware-specific builds for other chips |
| Speech to text, model types not implemented (zipformer offline, conformer, most NeMo models, others) | 129 | The engine is not implemented |
| Speech to text, streaming models | 101 | The app runs offline recognition only |
| Text to speech, model types not implemented (mostly Piper voices other than English, Coqui, Mimic3, MMS, others) | 492 | Only English Piper (with the shared lexicon) and the listed families are wired |
| Text to speech, voice cloning from a reference clip (ZipVoice) | 4 | Only Pocket TTS is wired for cloning |
| Clean up speech, VoxLock | 2 | The engine is not implemented |
| Voice separation, UVR MDX-Net | 18 | Not wired; the weights' licences are unclear |
| Upscalers: 2x models, `.safetensors` upscalers, the Acly GGUF repo | n/a | The app assumes 4x; the others were not tried |
