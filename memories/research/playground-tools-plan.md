# Playground tools as tools for the model (plan, 2026-12-05)

Goal: the chat or Dispatch model can generate an image, read text from a picture, speak text and
transcribe audio by calling tools, using the Playground's installed models.

## The one-model question

Only GenieX holds a single model (`geniex-server-behaviour.md`: a load for another model destroys the
current one). Three of the four tools never touch GenieX:

| Tool | Runs in | Touches the chat model? |
|------|---------|--------------------------|
| Generate image | `sd-cli` process (stable-diffusion.cpp), started per job | No |
| Speak / transcribe | `sherpa-onnx` process, CPU, started per job | No |
| Read text from a picture (OCR) | the GenieX server, as a chat request with the OCR model | Yes: it replaces the chat model |

So for image and speech there is nothing to "get back to": the chat model stays loaded in GenieX and
waits while the separate process runs. While a tool call runs the model is not generating, so compute
does not clash; the only shared resource is memory.

### Memory guard (image and speech)
Before a job starts, compare the job's model files (plus a margin) with free RAM. If it does not fit,
the tool returns an error the model can read ("Not enough free memory to run <model> next to the chat
model; about N GB needed, M GB free") instead of letting Windows page or the job crash.

### Keepalive
GenieX frees an idle model after `--keepalive` (default 300 s). An image job longer than that (1024 px
on the CPU took 266 s) can let the chat model be swept; the next request then reloads it with the
same load params (they go with every request), which costs a load and carries the warmup-hang risk.
To test: whether the sweep happens mid-conversation, and if so, raise the keepalive the app starts the
server with while tool jobs are enabled.

### OCR options
- **A. Second GenieX server for OCR (recommended).** One `geniex serve` per model was tested live
  (2026-10-30, `multi-model-plan.md`): two and three servers answered at once. Start a tool server on
  another port when an OCR call comes, run the job there, stop it after the job (or after an idle
  minute). The chat model and its KV cache stay untouched. Costs: RAM for both models, a second process
  to manage and clean up at exit.
- **B. Swap on the one server.** OCR request loads the OCR model (the chat model is dropped), then the
  next chat request reloads the chat model automatically. Simple, but two loads per call, the warmup-hang
  risk twice, and the server's prompt cache is lost, so a long Dispatch conversation has to re-read its
  whole context after every OCR call.
- **C. Leave OCR out of the tools.** A vision chat model can already read an attached picture
  (`read_image` attaches it). OCR as a tool only helps text-only chat models.

## Model swap manager (user's proposal, 2026-12-05)

One queue that owns "what is loaded" for every tool job:
1. Record the active model: its id and load params (`nctx`, `ngl`, `compute`, ...), and which
   conversation (Chat or Dispatch) is waiting.
2. Free it if the job needs it (see the policy below).
3. Run the tool job (sd-cli, sherpa-onnx, or the OCR model on GenieX).
4. Free the tool model: sd-cli and sherpa-onnx exit on their own when the job ends; the OCR model is
   dropped by the reload in step 5.
5. Reload the recorded chat model with the same load params, warm it up, and hand the tool result
   back to the conversation, which continues.

Facts that shape it:
- GenieX has no per-model unload. Freeing the chat model for sd-cli or sherpa-onnx means stopping the
  server; restoring means starting it and loading the model (the same path as Load). For OCR,
  loading the OCR model on the same server drops the chat model by itself.
- A restore costs a model load, a warmup (with the known warmup-hang risk) and the loss of the
  server's prompt cache: the next turn re-reads the whole conversation. For a long Dispatch
  conversation that can be a minute or more per tool call. To measure.

Policy per job, so the cost is only paid when it buys something:
- **Keep loaded** when the tool model fits in free RAM next to the chat model (the memory guard
  above). Fastest, no reload, cache kept.
- **Swap** when it does not fit, and always for OCR on the one server.
- A setting in Settings > Tools: "Unload the chat model while a tool runs": Only when memory is
  short (default) / Always.

What the manager also handles:
- One job at a time across Chat, Dispatch and the Playground tab; others wait in order.
- Stop during a job: cancel the job, then still restore the chat model.
- A failed restore: the conversation shows the load error with Try again; the tool result is kept, so
  the turn continues after a successful load instead of re-running the tool.
- App exit or crash mid-swap: the recorded model is part of the Dispatch resume record, so the resume
  dialog reloads it.
- The tool card shows the phases: "Unloading chat model", "Generating image (step 3/4)",
  "Reloading <model>".

## Tools

| Tool | Arguments | Result to the model | Shown in the app |
|------|-----------|---------------------|------------------|
| `generate_image` | `prompt`, optional `negative_prompt`, `width`, `height`, `steps`, `seed` | "Generated a W×H image, saved as <path>." | the picture inline on the tool card |
| `speak_text` | `text`, optional `voice` | "Saved N s of speech as <path>." | an audio player on the tool card |
| `transcribe_audio` | `path` (allowed folders or a chat attachment) | the transcript, cut to the result budget | the transcript |
| `read_text_from_image` | `path`, optional `mode` | the text, cut to the result budget | the text |

- Model and settings: each tool uses a model picked in Settings > Tools (defaults to the Playground's
  current pick for that tab), with that tab's saved settings (compute, steps, voice). The model cannot
  pick the model or the compute.
- Offered only when the runtime is installed and the tool has an installed model; otherwise the card in
  Settings says what is missing.
- Defaults: Off in Chat and Dispatch, Off / Ask / On like the other tools, with a "Heavy" badge.
- Inputs (transcribe, OCR): a path inside the allowed folders or a file attached to the conversation.
- Outputs: saved where the Playground saves, returned as a tool attachment (the `ToolAttachment` that
  `read_image` already uses), so they appear in the conversation and stay after a restart.

## Running the job from a tool call
- Reuse the Playground job slots (image, speech, OCR). If the Playground tab is running a job in that
  slot, the call waits for it (the tool card says "Waiting for the Playground"), up to a limit.
- The tool card shows the progress the Playground already reports (steps for images).
- Stop in Chat or Dispatch cancels the job (`playground_cancel_*`).
- Time limits: image 15 min, speech 5 min, OCR 10 min (the existing OCR timeout).
- Dispatch: the call runs while the app sits in the tray, like any other tool.

## Phases
1. `generate_image` and `speak_text` (no GenieX involvement): Rust tool wrappers around the existing
   jobs, a wait-for-result path, the memory guard, Settings model pickers, the attachment on the card.
2. `transcribe_audio` (same speech slot, input file handling).
3. `read_text_from_image` with the option picked above.
4. `edit_image` (image to image) and `upscale_image`: built 2026-12-06 (unit-tested, not run in the app). Facts and the size cap: `memories/repo/codebase-map.md`, "Playground tools".

## Decided (2026-12-05)
- The swap manager above, with "Only when memory is short" as the default and "Always" as the option.
- OCR runs on a second GenieX server (option A) when it fits next to the chat model; when it does not,
  the swap manager stops the main server, runs OCR on the second server, and restores the chat model.
- The second server's port is a setting next to the main server's port in Settings > Application &
  Runtime > Server (main default 18181; second default 18182). The two must differ; a port already in
  use gives a clear error when the server starts. The second server starts only for an OCR job and
  stops after it (or after an idle minute), and is stopped at app exit like the main one.

## Open questions
- Whether the model may set width, height and steps, or only the prompt (with the Playground's
  settings for the rest).
- Default state: Off, or Ask.
