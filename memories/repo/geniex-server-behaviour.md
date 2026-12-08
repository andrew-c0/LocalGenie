# GenieX server behaviour (as LocalGenie depends on it)

Source: the official GenieX repo (github.com/qualcomm/GenieX, read-only), checked against `cli/server/**` and `cli/cmd/geniex/**` at GenieX CLI v0.9.3, as of 2026-10-22. The `/status` and content-part entries were re-checked on 2026-10-23 against the GenieX checkout at `C:\Work\GenieX`. Routes and request fields are in `memories/geniex-cli-reference.md`. The live result below was reported from a run against `geniex serve` v0.9.3 with `unsloth/Qwen3.5-0.8B-GGUF` Q8_K_XL (2026-10-22); knowledge-sync did not re-run it.

## One model in memory (model cache)
- The server holds one loaded model (`cli/server/service/keepalive.go`). A load request for another model drops the current one first (`destroy()`).
- Cache key = model name + `ModelParam` (nctx, ngl, device/compute, power mode, speculative settings). A request with the same key reuses the model; any change reloads it (the old one is destroyed).
- Changing only the conversation (session key) resets the KV cache but keeps the model loaded.
- Loaded models: `GET /status` returns `models[]` (`id`, `state`) for the loaded models (`cli/server/handler/status.go`). `GET /v1/models` lists every cached model, loaded or not, so it is not a loaded-model list. LocalGenie reads `/status` (`server.rs` `fetch_loaded_models`).
- There is no per-model unload route or CLI command. The model leaves memory only when the server stops or the keepalive sweep frees it after the idle timeout (`--keepalive`, default 300 s).
- Reported live result: a warmup and then a chat with identical load params did not reload. Changing `nctx` destroyed and reloaded the model.

- Several models at once (tested live; LocalGenie does not use it, scrapped 2026-10-31, see `memories/research/multi-model-plan.md`): one `geniex serve --host 127.0.0.1:<port>` per model. Tested live on 2026-10-30 (CLI v0.10.0): two servers on 18191 and 18192, Qwen3.5-2B Q4_0 on one and Gemma 4 E4B IQ4_XS on the other, both on CPU. Each answered a simultaneous chat request and `/status` on each showed only its own model. Mixed compute, same day: three servers at once, Qwen3.5-2B Q4_0 with `compute: npu`, Gemma 4 E4B IQ4_XS with `cpu`, and Qwen3.5-2B with `gpu`. All three answered a simultaneous request (2.8 s, 7.4 s and 5.8 s including model load). `/status` reports an empty `device`, so the unit actually used was not confirmed from the server, and the status check after the run came back empty. Not tried: RAM limits with large models.

## Consequences for LocalGenie
- Load parameters (`nctx`, `ngl`, `compute`, `power_mode`, `spec_*`) must be sent with the warmup and with every chat request, or the first message reloads the model (`commands/chat_helpers.rs` `apply_load_params`).
- Origins and keepalive are server-start options only; changing them restarts the server.
- Stopping the server is the only unload (`unload_all_models`). On Windows it stops every `geniex.exe` listening on the main port, so a server left by an earlier app run is stopped too (2026-12-05 working tree; `server::unload_server`; the user confirmed generate image runs after the fix).
- A second server for tool jobs: the OCR tool starts `geniex serve` on its own port (`tool_server_port`, default 18182) beside the main server, so the chat model stays loaded on the main one. Two servers on two ports were tested live (see "Several models at once"). Its model cache, keepalive and its load params are its own (`commands/tool_server.rs`). Whether the main server's keepalive sweep frees a model kept loaded during a long job is not checked (`known-issues.md`).
- A server left running by an earlier app instance answers on the port, so LocalGenie reuses it as external: its start options are unknown and its output is not captured (`utils/serverLogs.ts` `isExternalServer`). Stop server there is not a GenieX call: `force_stop_server` kills the `geniex.exe` processes listening on the port (Windows; other processes are never touched). Not run against such a server yet (2026-12-04).
- The benchmark runner (`commands/benchmark_runner.rs`) follows the same rule: every step request carries the model's load params and the model id from `/status`.

## Chat endpoint behaviour
- Defaults when a field is omitted (`cli/server/handler/chat.go`): `enable_think` true, `reasoning_format` "deepseek" (moves thinking to `reasoning_content`), `repetition_penalty` 1.0, `top_k` 0, `min_p` 0.
- LocalGenie sends `reasoning_format: "none"` so thinking stays inline in `content`; the UI splits `<think>` blocks.
- `stop` is not read by `/v1/chat/completions`. Only `/v1/completions` honours it (`cli/server/handler/completion.go`). LocalGenie offers no stop setting.
- `image_url`, `input_audio` content parts and `tools` are accepted by the chat endpoint (`cli/server/handler/chat_messages.go`; checked on 2026-10-25 against the local checkout at `C:\Work\GenieX`, version not recorded). LocalGenie sends `image_url` (a data URL) and `input_audio` (`data` plus `format`) parts in chat when the user attaches an image or audio clip, and in the settings scan probes (`capability_scan.rs`). The server writes each part to a temp file; an `input_audio` `data` without a `data:` prefix becomes `data:audio/<format>;base64,...`. An mp3 `format` is accepted by this code path but is not verified in a live run.
- Usage: with `stream_options.include_usage` set, the chat stream sends a usage chunk (`prompt_tokens`, `completion_tokens`) after the finish chunk and before `[DONE]` (`cli/server/handler/chat_stream.go`; code-read on 2026-10-25, not verified in a live run). LocalGenie sends the flag. `prompt_tokens` counts only the tokens processed for that request, so with the KV cache reused it is just the new part (a saved chat shows ~100 per turn while the conversation grows). It is not the context size: LocalGenie sums each reply's `completion_tokens` and estimates the other messages from their text (checked 2026-11-02 against a saved chat).
- A text-only model rejects `image_url` and audio parts with HTTP 400 `not support content part type` (`cli/server/handler/chat_messages.go`; reported live). The scan's vision and audio probes rely on this.
- A streamed client disconnect stops generation (reported live).
- llama.cpp keeps special tokens in the output: Gemma 4 thinking markers (`<|channel>thought` ... `<channel|>`) reach the reply content (reported live). The thinking parser in `shared/thinking-patterns.json` relies on this.
- `enable_think` and `tools` behaviour was tested live; the settings scan's `thinking` and `toolCalls` probes (`capability_scan/`) are the test code. Specific findings are not recorded here. That was the scan probes only; the full tool loop (see "Tool calls") has not been run against the real server.

## Tool calls (native tools; from the GenieX source and LocalGenie's unit tests, not yet confirmed against a real server run)
- Source: the GenieX checkout (`C:\Work\GenieX`, `cli/server/handler/`) as read on 2026-11-11 (`chat.go` `parseTools`, `chat_stream.go` `streamToolCall`, `chat_messages.go` `buildToolCalls`), and LocalGenie's tests for the same shapes. The plan's spike (phase 0) has not run, so the model-level reliability is unknown.
- `tools` is accepted on `/v1/chat/completions`; the server renders them through the model's chat template and parses the reply into calls. A model whose template has no tool support cannot call tools.
- Streaming: each call arrives whole in one `delta.tool_calls` chunk, then `finish_reason` `tool_calls`. Text before the call streams as normal content. LocalGenie still folds argument fragments by `index`, in case a call is split.
- History: an assistant message with `tool_calls` must be followed by `role: "tool"` replies that answer each call id. The server renders a tool reply only from the `tool_calls` of the turn before it, so the pairing must stay exact.
- No `tool_choice` handling (not found in the server): a request cannot force or forbid a call. "No tools" means the `tools` field is not sent.
- `parallel_tool_calls` defaults to true on the server; LocalGenie does not send it.
- Live, 2026-12-08 (CLI v0.12.2, `openbmb/MiniCPM5-15B-A2.5B-GGUF` Q4_K_M, direct requests, not through the app): the model writes calls as `<function name="..."><param name="...">value</param></function>` (CDATA for multi-line values) and the server returns them as normal `tool_calls`, streamed with `index` and with array, object, boolean and integer arguments typed. LocalGenie needs no parser of its own. Whether it calls at all depends on the prompt and on thinking: with `enable_think` false it often answers that it has no tools, with true it called in every try where a tool applied. The scan therefore retries the tool probe with thinking on (`capability_scan/probes.rs`).

## Runtimes in the AI Hub catalog (what the tab lists)
- `src-tauri/proto/shared/runtime.proto` values: 2 `QNN_DLC`, 3 `QNN_CONTEXT_BINARY`, 6 `GENIE`, 11 `GENIEX_QAIRT`, 12 `GENIEX_LLAMACPP`.
- The tab lists a model only with runtime 11 or 12 and a runnable asset (`commands/aihub.rs`). Runtime 11 is a QAIRT zip imported with `geniex pull ... --local-path <zip>`. Runtime 12 is a Hugging Face GGUF imported like any other GGUF.
- Reported on 2026-10-28 (maintainer, live; not re-run here): GenieX runs llama.cpp GGUF and QAIRT Genie bundles (`genie_config.json` plus `ctx-bins`; the QAIRT plugin reads these, `sdk/plugins/qairt/src/llm.cpp` in the checkout). Runtime 6 Genie bundles had no `metadata.json` and failed to load. Runtimes 2 (QNN DLC) and 3 (QNN context binary) failed on import or load. These are not listed in the tab.

## Local GGUF import rejects `mtp` in weight filenames
- `geniex pull <repo>:<precision> --model-hub localfs` skips any `.gguf` whose lowercased name contains `mtp` (`is_weight_gguf` in `sdk/model-manager/crates/core/src/manifest_builder.rs`, GenieX checkout, read-only). A repo whose only weight files have `mtp` in the name fails with "has no model files GenieX can load". Meant for separate MTP draft files, but it also hits a model name such as `Tiel-Coder-35B-A3B-MTP-UD-IQ4_XS.gguf`.
- Verified on the maintainer's machine (reported): renaming the folder and file to drop the `mtp` token made the same import succeed and the model load. Workaround and status: `known-issues.md`.
- LocalGenie's sidecar parser (`src/utils/gguf.ts` `findSidecarMarker`) treats `mtp` as a sidecar marker only at the start or end of a name, so an `MTP` inside a model name stays part of it.

## Gaps in the GenieX source (do not rely on these)
- Volces hub: in the SDK enum (`GENIEX_HUB_VOLCES`) but not exposed by the CLI; `sdk/model-manager/crates/ffi/src/pull.rs` falls back to Hugging Face.
- `geniex update` on Windows prints "Already up-to-date." when the installer is not code-signed, even if a newer version exists (`cli/cmd/geniex/update.go`).
- Keepalive does not unload for RAM/VRAM pressure (TODO at `keepalive.go`, the model is only replaced or swept).
- REPL history is not persisted (`cli/internal/readline/history.go`, TODO).
- `/metrics` returns 501 unless `serve --metrics` is set.
