# Database architecture

Tables and the one-line migration list: `codebase-map.md`, "Backend > Tables and migrations". This file holds columns, constraints, the FTS index and query notes. `<app data>` below is the data root (the database's folder; Store and direct builds differ, see `codebase-map.md`, Invariants). Entities are in `src-tauri/src/entities/`; migrations in `src-tauri/src/migrations/` (never edit an applied one).

## Summary
- SQLite through sea-orm 2 (sqlx 0.9, bundled SQLite via libsqlite3-sys).
- sea-orm 2 API: `query_all`, `query_one` and `execute` take a SeaQuery statement; raw SQL (`Statement`) goes through `query_all_raw`, `query_one_raw` and `execute_raw`.
- Startup runs pending migrations. Migrations are forward only.
- Database access is through Tauri command handlers and typed service wrappers.

## Chat
- `chat_sessions`: `pinned` (bool, default false; pinned first), `settings_overrides` (JSON text object with only the keys the chat overrides; null = the model's settings), `kind` (`chat` or `dispatch`; Dispatch sessions are hidden from chat lists).
- `messages`: chat messages tied to a session.
  - `attachments` (JSON text: files sent with a user message: `id`, `kind`, `name`, `size`, `path`, `chars`; null when none; file contents are not stored).
  - `prompt_tokens`, `completion_tokens` (the server's exact counts for an assistant reply; null for older rows and stopped replies).
  - `kind` (`text` default, or `system` for a system line) and `system_type` (set only for system lines, e.g. `model_changed`).
  - `compute` (`npu`, `gpu` or `cpu` an assistant reply was generated on; null when not kept).
  - `tool_calls` (JSON array of the calls an assistant reply made) and `tool_record` (JSON of one `tool` row; its result text is in `content`). Both null otherwise.
- `chat_errors`: saved chat errors, one row each (`load_session_messages` returns them with the messages).
- `tool_grants`: one "Allow for this conversation" grant per row, unique (`session_id`, `tool_name`, `target`); `target` is "" for the whole tool. `session_id` is a foreign key to `chat_sessions` with ON DELETE CASCADE. `created_at` in epoch ms. Written by `commands/tool_grants.rs`.

## Full-text search
- `message_search`: FTS5 virtual table with no entity. `content` is indexed; `message_id` and `session_id` are stored, not indexed. Tokenizer `unicode61 remove_diacritics 2`.
- Holds the text of `messages` rows with role `user` or `assistant` and kind `text`. Three triggers on `messages` (insert, update, delete) keep it; the update trigger deletes and re-inserts the row.
- Saves must stay upserts (`INSERT ... ON CONFLICT (id) DO UPDATE`): `INSERT OR REPLACE` would index a message twice.
- A later migration that rebuilds `messages` must recreate the three triggers.
- Read by `commands/dispatch_history.rs` (`dispatch_history_search`).

## Settings and models
- `user_preferences`: key-value app settings (for example `server_port`).
- `model_setting_values`: one row per setting per model. PK (`model_id`, `key`); `value` is the setting's JSON text; `model_id` is the name without `:precision`. Keys and Rust types are in `src-tauri/src/model_settings.rs`. `save` replaces a model's keys in one transaction. The frontend sees one object per model (`load_model_settings`, `save_model_settings`). The compute target is not a per-model key; it is the header's.
- `model_capability_values`: one row per scan key per model. PK (`model_id`, `key`); `value` is the result JSON (`status`, `detail`, `probedAt`, `fingerprint`, `source`). Written only by `model_capabilities::save`, which applies the write-once rule: a `works` row is never overwritten by a non-works result and never removed.
- `downloaded_models`: GGUF models imported into GenieX. `name` is the primary key; precision, `context_size`, `param_count`, `repo_url`, `model_card`, timestamps.
  - `base_ram_bytes`, `context_ram_bytes` (big integers) and `ram_approximate` (bool): null until computed. Written only by `commands/ram_store.rs` (at import, when the saved `nctx` changes, and by `backfill_model_ram` at startup for rows with a null base column).
  - `facets` (text, null): the Hub facet summary as a JSON object (`task`, `library`, `license`, `paramCount`, `paramCountApproximate`, `baseRelation`, `baseRepo`, `quantBits`; shape in `utils/hubModelInfo.ts`). Checked to be a JSON object on write (`validate_facets`). Rows saved before it are null.
  - `facets.source` (`hf` or `aihub`, written by the import paths). Rows without it fall back to a name guess. AI Hub rows have `library` `QAIRT`.
- `installed_runtimes`: one row per optional runtime. PK `runtime_id` (e.g. `sd-cpp`). `version` (release tag), `install_path` (`<app data>/runtimes/<id>/<version>`), `source_url` (the GitHub asset), `sha256` (the archive as downloaded), `backend` (null; unused), `installed_at` (epoch ms; `runtime_list` returns it only for the installed version's row). Written only by `commands/runtimes/store.rs`: an install replaces the row, an uninstall deletes it. Older version folders on disk have no row. The GenieX CLI has no row.

## Playground and tools
- Curated Playground image models have no table. Their state is read from files under `<app data>/playground-models/`; generated images are plain PNG files with no row.
- `image_hub_models`: PK (`repo`, `file_name`); `size_bytes` (the Hub file size, above 0), `family` (one of nine family keys), `added_at` (epoch ms). Written by `commands/playground/image_hub.rs`. Curated image models have no row.
- `speech_hub_models`: PK `asset_name`; `size_bytes`, `added_at`. One row per sherpa-onnx GitHub release asset the user added. Written by `commands/playground/speech_hub.rs`.
- `upscale_hub_models`: PK `file_name`; `size_bytes`, `added_at`. One row per GGUF upscaler file added from `wbruna/upscalers-sdcpp-gguf`. Written by `commands/playground/upscale_hub.rs`.
- `ocr_hub_models`: PK `repo` (`owner/name`), `added_at`. One row per Hugging Face repo added as a Playground OCR model. Written by `commands/playground/ocr_hub.rs`. Curated OCR models have no row.
- All four Hub tables above: no foreign key; `add` writes the row only (nothing is downloaded), `forget` deletes it.
- `playground_downloads`: one row per finished Playground download of an image, speech, audio or upscale model. PK (`kind`, `model_id`); `kind` is `image` | `stt` | `tts` | `audio` | `upscale`; `name`; `downloaded_at` (epoch ms, moves forward on a re-download). No foreign key. Written by `commands/playground/download_history.rs` (`record_if_finished`), removed by the delete paths, read by `list_playground_downloads`. OCR models are not recorded, and earlier downloads are not backfilled.
- `mcp_server`: one row per MCP server the user added. PK `id` (UUID text). `name`, `transport` (`stdio` or `http`), `command` (stdio only), `args` (JSON array text), `env` (JSON object text), `cwd` (stdio only; null = the app's folder), `url` (http only), `headers` (JSON object text), `enabled` (connect at app start), `slug` (not null, unique index `idx_mcp_server_slug`: the short name used in tool names; set at the first save and kept by updates), `created_at` (epoch ms, kept on update). Written only by `commands/tools/mcp/store.rs`. Env values and headers are stored as plain text. Running state is not stored; it lives in `McpManager`.
- `web_watches`: page versions for the change comparison of a scheduled `web_fetch`. PK (`scope`, `url`). `scope` is the schedule id as text, with no foreign key; rows are removed by `dispatch_schedule_delete` in the same transaction (`web/watch_store.rs` `delete_scope`). Columns: `baseline_text` and `baseline_at` (null until a second run), `current_text`, `current_run`, `current_at` (epoch ms). Texts are normalised lines joined by newlines, capped at 100,000 characters; at most 20 addresses per schedule. Entity `entities/web_watch.rs`.

## Dispatch
- `dispatch_tasks`: `id`, `session_id`, `goal`, `status`, `allowed_tools`, `skills` and `memory` (snapshots), `use_memory` (bool), `schedule_id` (nullable), `notes`, `report` (nullable), `error` (nullable), `steps` (int), `created_at`, `started_at` and `finished_at` (nullable). The `limits` column was dropped (`m20261056_000001_drop_dispatch_task_limits`); its down migration re-adds it with a zeros default.
- `dispatch_skills`: `id`, `name` (unique ignoring case), `description`, `body`, `enabled` (bool), `created_at`, `updated_at`.
- `dispatch_memories`: `id`, `content`, `status` (`active` or `suggested`), `source_task_id` (nullable), `created_at`, `updated_at`.
- `dispatch_schedules`: `id`, `name`, `goal`, `recurrence` (JSON text), `skill_ids` (text), `model_id` (null = the loaded model), `enabled`, `same_conversation`, `use_history`, `use_memory` (bool), `next_run_at`, `last_run_at` (nullable), `last_task_id` (nullable), `last_outcome` (nullable), `created_at`, `updated_at`.
- Behaviour of these tables (limits, statuses, runner, schedules): `codebase-map.md`, "Dispatch".

## Benchmarks
- Library: `benchmark_files` (name, kind, size, chars, `stored_path` under `benchmark-files/<id>/`, `sha256`), `benchmark_prompts` (name, description, `text`, `match_rule`, `run_count`), `benchmark_prompt_keywords`, `benchmark_prompt_files` (ordered links).
- Suites: `benchmark_suites` (mode, warmup and repetition counts, `run_count`), `benchmark_suite_steps` (ordered, one prompt each), `benchmark_step_files`.
- Runs: `benchmark_runs` (`suite_id` nullable with `suite_name` kept, model name and key, `compute`, status, timestamps, `windows_power_plan`, `on_battery`, speculative decoding columns `spec_type`, `spec_draft_model`, `spec_n_max`, `spec_n_min`, `spec_p_min`, and `config_recorded`; null on runs saved before them), `benchmark_run_steps` (per step: repetition index, warmup flag, prompt name and text, timings, status), `benchmark_run_step_files`.
- Foreign keys: deleting a prompt used by a suite step is refused; deleting a suite keeps its runs. Files are removed by the app (`remove_if_unreferenced`), not by the database.

## Legacy
- `model_settings` (the old one-JSON-row-per-model table): its rows were copied into `model_setting_values`, and the table was dropped (`m20261057_000001_drop_legacy_model_settings`; the down migration recreates it empty). No entity.
- The per-model `compute` setting was removed from `model_setting_values` by a migration; the compute target is the header's.

## Patterns
- Versioned schema changes use `MigrationTrait`.
- Entities live in `src-tauri/src/entities/`.
- Idempotent writes use `INSERT ... ON CONFLICT ... DO UPDATE`.
- Respect foreign keys; avoid destructive cascades when updating sessions.
