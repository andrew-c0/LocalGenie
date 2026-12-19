# GenieX server behaviour (as LocalGenie depends on it)

Source: the GenieX repo (github.com/qualcomm/GenieX, read-only): `cli/server/**` and `cli/cmd/geniex/**`, read at CLI v0.9.3 (2026-10-22; `/status` and content parts re-checked 2026-10-23), then newer versions where marked. Routes and request fields: `geniex-cli-reference.md`. "Live" means a run against a real server; "code-read" means the source only. Checked against the app's code: `codebase-map.md`.

## Model cache
- One loaded model per server (`cli/server/service/keepalive.go`). A load request for another model destroys the current one first.
- Cache key: model name plus `ModelParam` (nctx, ngl, device or compute, power mode, speculative settings). The same key reuses the model; any change reloads it. Changing only the conversation (session key) resets the KV cache and keeps the model. Live: a warmup and a chat with identical params did not reload; changing `nctx` did.
- `GET /status` returns `models[]` (`id`, `state`) for the loaded models (`cli/server/handler/status.go`). `GET /v1/models` lists every cached model, loaded or not, so it is not a loaded-model list.
- There is no per-model unload route or CLI command. A model leaves memory when the server stops, or when the keepalive sweep frees it after the idle timeout (`--keepalive`, default 300 s). Keepalive does not unload for RAM or VRAM pressure (TODO in `keepalive.go`).
- Origins and keepalive are server-start options: changing them restarts the server.
- Stopping the server is the only unload.

## What LocalGenie must send
- Load parameters (`nctx`, `ngl`, `compute`, power mode, `spec_*`) go with the warmup and with every chat request. Without them, the first message reloads the model. The benchmark runner follows the same rule and takes the model id from `/status`.
- A second server for tool jobs (OCR) runs on its own port beside the main one, with its own model cache, keepalive and load params. Live: two servers on two ports answered at once (CPU, and a mix of NPU, CPU and GPU on 2026-10-30, CLI 0.10.0). Not checked: whether the main server's keepalive frees a model kept loaded during a long job.
- One server per model, several at once: tested live (2026-10-30, CLI 0.10.0), each answered a simultaneous request and `/status` showed only its own model. Not used: CPU, GPU and NPU share system RAM and memory bandwidth, so parallel loads gained too little (decided 2026-10-31). `/status` reports an empty `device` for these, so the unit used was not confirmed from the server.
- A server started by an earlier run answers on the same port. Its start options are unknown to the app.

## Chat endpoint
- Defaults when a field is omitted (`cli/server/handler/chat.go`): `enable_think` true, `reasoning_format` "deepseek" (moves thinking to `reasoning_content`), `repetition_penalty` 1.0, `top_k` 0, `min_p` 0. LocalGenie sends `reasoning_format: "none"`, so thinking stays inline in `content`.
- `stop` is not read by `/v1/chat/completions`; only `/v1/completions` honours it (`completion.go`).
- Content parts `image_url` (data URL) and `input_audio` (`data` plus `format`) and `tools` are accepted by the chat endpoint (`cli/server/handler/chat_messages.go`, code-read). The server writes each part to a temp file. An `input_audio` `data` without a `data:` prefix becomes `data:audio/<format>;base64,...`. An mp3 `format` is accepted by this path but not run live.
- A text-only model rejects image and audio parts with HTTP 400 `not support content part type` (live). The settings scan's vision and audio probes rely on this.
- Usage: with `stream_options.include_usage`, the stream sends a usage chunk (`prompt_tokens`, `completion_tokens`) after the finish chunk and before `[DONE]` (`chat_stream.go`, code-read). `prompt_tokens` counts only the tokens processed for that request. With the KV cache reused it is just the new part, so it is not the context size. On 0.13.0 it counted processed plus cached tokens (99 against 95 processed), which differs from 0.9.3.
- A streamed client disconnect stops generation (live).
- Every `/v1` request runs behind one global lock, so requests queue without a limit and there is no request timeout. A non-streamed request is not cancelled when its client leaves (code-read, 2026-11-15). Dispatch therefore runs one model call at a time and always streams.
- Vision and audio flags exist only after a model loads (`geniex_vlm_get_capabilities`). `geniex_llm_get_model_info` gives the vocabulary size and embedding width. The CLI and HTTP do not expose either; `GET /v1/models/{id}` returns `model_type` only.
- QAIRT bundles silently ignore `nctx` and speculation (`keepalive.go`).
- llama.cpp keeps special tokens in the output: Gemma 4 thinking markers (`<|channel>thought` ... `<channel|>`) reach the reply content (live). The thinking parser in `shared/thinking-patterns.json` relies on this.
- `enable_think` and `tools` were tested live through the settings scan probes (`capability_scan/`). Specific findings are not recorded here.

## Tool calls
From the source (`chat.go` `parseTools`, `chat_stream.go` `streamToolCall`, `chat_messages.go` `buildToolCalls`, read 2026-11-11) and LocalGenie's tests. The full tool loop has not been run against a real server, so model-level reliability is unknown.
- `tools` is accepted. The server renders them through the model's chat template and parses the reply into calls. A model whose template has no tool support cannot call tools.
- Streaming: each call arrives whole in one `delta.tool_calls` chunk, then `finish_reason` `tool_calls`. Text before the call streams as normal content. The client folds argument fragments by `index` in case a call is split.
- History: an assistant message with `tool_calls` must be followed by `role: "tool"` replies that answer each call id. The server renders a tool reply only from the `tool_calls` of the turn before it, so the pairing must stay exact.
- No `tool_choice` handling: a request cannot force or forbid a call. "No tools" means the `tools` field is not sent.
- `parallel_tool_calls` defaults to true on the server; LocalGenie does not send it.
- Live, 2026-12-08 (CLI 0.12.2, `openbmb/MiniCPM5-15B-A2.5B-GGUF` Q4_K_M, direct requests): the model writes calls as `<function name="..."><param name="...">value</param></function>`, and the server returns them as normal `tool_calls` with typed arguments. Whether it calls depends on the prompt and on thinking: with thinking off it often says it has no tools; with it on it called wherever a tool applied. The scan retries the tool probe with thinking on.

## AI Hub runtimes (what the catalog lists)
- `src-tauri/proto/shared/runtime.proto` values: 2 `QNN_DLC`, 3 `QNN_CONTEXT_BINARY`, 6 `GENIE`, 11 `GENIEX_QAIRT`, 12 `GENIEX_LLAMACPP`.
- The catalog lists only runtime 11 or 12 with a runnable asset. Runtime 11 is a QAIRT zip, imported with `geniex pull ... --local-path <zip>`. Runtime 12 is a Hugging Face GGUF, imported like any other GGUF.
- Maintainer report (2026-10-28, live, not re-run here): GenieX runs llama.cpp GGUF and QAIRT Genie bundles (`genie_config.json` plus `ctx-bins`). Runtime 6 bundles had no `metadata.json` and failed to load. Runtimes 2 and 3 failed on import or load. None of them is listed.

## Local GGUF import rejects `mtp` in weight filenames
- `geniex pull <repo>:<precision> --model-hub localfs` skips any `.gguf` whose lowercased name contains `mtp` (`is_weight_gguf` in `sdk/model-manager/crates/core/src/manifest_builder.rs`). A repo whose only weights have `mtp` in the name fails with "has no model files GenieX can load". The rule targets separate MTP draft files but also hits a model name such as `Tiel-Coder-35B-A3B-MTP-UD-IQ4_XS.gguf`.
- Reported on the maintainer's machine: renaming the folder and file to drop the `mtp` token made the import and the load succeed. Workaround in README.md, Known issues.
- LocalGenie's sidecar parser (`src/utils/gguf.ts` `findSidecarMarker`) treats `mtp` as a sidecar marker only at the start or end of a name.

## Gaps in the GenieX source (do not rely on these)
- Volces hub: in the SDK enum (`GENIEX_HUB_VOLCES`) but not exposed by the CLI; `sdk/model-manager/crates/ffi/src/pull.rs` falls back to Hugging Face.
- REPL history is not persisted (`cli/internal/readline/history.go`, TODO).
- `/metrics` returns 501 unless `serve --metrics` is set.
- Measured on 0.13.0: a `--format json` call failed with `unknown flag: --format`. The call was recorded as `geniex model list --format json`, but `--format` is documented for `geniex list` (the cached models, which the app reads) and `geniex model list` lists AI Hub models. Not re-run.
- The first `geniex serve` start on 0.13.0 logged nothing for about 3.5 minutes, then listened; later starts took about 1 s. Not reproduced. The app does not pass `--skip-update`.

## Memory of a loaded model
Measured 2026-12-15 on GenieX 0.13.0, one run each unless stated. The app's estimate is in `codebase-map.md` (RAM); these figures are for checking it.
- MoE on CPU (MiniCPM5-15B-A2.5B Q4_K_M, file 8.49 GiB, window 4096, app estimate 9.3 GB). Default `load_mode=mmap`: free memory fell by about 14.7 GiB, working set 16.9 GiB, private 9.7 GiB, decode 25 tok/s. `--load-mode none`: free memory fell by about 8.9 GiB (private 9.9 GiB, decode 32 tok/s), which matches the estimate.
- MoE on CPU with `--load-mode mmap --no-repack --lazy-mode off` (two runs): resident memory grows with the experts used (working set 4.1 GiB after one token, 8.4 to 8.6 GiB, the file size, after 600 varied tokens). Private commit 1.4 GiB, decode 36 to 38 tok/s (the fastest). No lasting RAM saving: all weights end up resident. The gain is the removed private repacked copy and speed.
- Dense model on CPU (Qwen3.5-4B Q4_K_S, 2.4 GiB file plus 0.6 GiB projector, window 4096): default private commit 4.4 GiB; `mmap --no-repack --lazy-mode off` 1.9 GiB, first request 2.4 s faster, decode the same (about 22 tok/s); `none` 4.8 GiB. So `--no-repack` helps a dense model on the CPU only.
- GPU and NPU: the defaults are `load_mode=none` (CPU defaults to mmap with weight repacking), so their "default" runs are already `none`. GPU: private 5.2 GiB default against 4.7 with mmap, which also holds about 2 GiB more file-backed memory. NPU: private 0.6 GiB either way, decode 18 to 19 tok/s. Conclusion: leave the defaults on GPU and NPU. A MoE model on GPU with mmap dropped free memory to 1.1 GiB for no gain.
- The flags are per server, not per request, so a setting would have to follow the compute target.
- Memory pressure (MoE on CPU, about 5.8 GiB free held by a ballast process): all three modes still loaded and answered, 3 to 10 times slower (mmap `--no-repack` 2.8 to 4.9 tok/s against 36 to 38 without pressure; default 7 to 13; `none` 1.7 to 3.4, and one 600-token run timed out at 300 s). Load took 12 to 38 s. Repeat runs varied about 8 times, so no mode can be ranked. `--no-repack` used the least pagefile (3.1 GiB).
- Not measured: per-expert residency, cold-cache loads, disk throughput, dense models on GPU or NPU under pressure, and about 6.7 GiB that the process counters did not explain. The repack is inferred from `use_extra_bufts=false`; no repack line is logged at the default log level.
- `geniex serve` in 0.13.0 has `--load-mode` (none, mmap, mlock, mmap+mlock, dio, auto), `--lazy-mode` and `--no-repack`. The app passes none of them.

## Adreno GPU: vision encoder allocation limit (0.13.0)
Measured 2026-12-15 and 2026-12-16 on an Adreno X1-85 (driver 31.0.178.0).
- The failure is logged while the vision projector (mmproj) loads, not for the text weights or the KV cache, and it does not depend on the context window. It is the vision encoder's attention buffer for the worst case (default cap of 2116 image tokens): heads x (4T)^2 x 4 bytes, where T is the number of merged image tokens.
- The driver's `CL_DEVICE_MAX_MEM_ALLOC_SIZE` is 2 GiB, so a larger buffer fails with `CL_INVALID_BUFFER_SIZE` (err=-61).
- Qwen3.5-4B (16 heads) works at 1216x1216, 1280x960 and 2048x512, and returns HTTP 500 at 1248x1248, 1408x1056 and 1536x1152. Qwen3.5-0.8B (12 heads) works at 1280x1280 and fails at 1312x1312. A 2048 px picture returns HTTP 500 at once (`SDKError(Multimodal generation failed)`, log `encode: failed to allocate compute graph`).
- Text decode is unaffected and runs on the GPU.
- `--vit-compute cpu` removes the load warning and the 500s, but costs about 4.4 GB more committed memory, and its output was a repeated "G" at 1024 px and above (448 px was correct; cause unknown). Not a workaround.
- No upstream fix found. Playground pictures are capped at 1024 x 1024 (`utils/imageSizeBounds.ts`); the README lists the limit.
