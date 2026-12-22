mod approval_toast;
mod aihub_proto;
mod commands;
mod gguf;
pub mod model_capabilities;
pub mod model_settings;
mod ram_estimate;
mod toast;
mod tray;

pub mod entities;
pub mod migrations;

use commands::aihub;
use commands::attachments;
use commands::background;
use commands::benchmark_files;
use commands::benchmark_prompts;
use commands::benchmark_runner;
use commands::benchmark_runs;
use commands::benchmark_suites;
use commands::capabilities;
use commands::capability_scan;
use commands::chat;
use commands::cli;
use commands::compaction;
use commands::database;
use commands::dispatch;
use commands::dispatch_history;
use commands::dispatch_memories;
use commands::dispatch_schedules;
use commands::dispatch_skills;
use commands::distribution;
use commands::files;
use commands::import;
use commands::logs;
use commands::models;
use commands::playground;
use commands::runtimes;
use commands::server;
use commands::startup_task;
use commands::store_data;
use commands::system;
use commands::tool_grants;
use commands::tool_server;
use commands::system_usage;
use commands::tools;
use tauri::Manager;
pub fn run() {
    // The NSIS uninstaller runs `LocalGenie.exe --uninstall-cleanup [--delete-data]` once, before
    // it removes the app files. That path needs no window, so it exits before the Tauri builder.
    if let Some(args) = commands::uninstall_cleanup::parse_args(std::env::args().skip(1)) {
        std::process::exit(commands::uninstall_cleanup::run(args));
    }
    let builder = tauri::Builder::default();
    // Single instance is registered first: a second launch hands over to the running app and exits.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        tray::show_main_window(app);
    }));
    let builder = builder
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init());
    // Updater, process (restart) and autostart are desktop-only. The updater reads `plugins.updater`
    // from tauri.conf.json when it is initialised, so the app will not start until that block exists.
    // Autostart starts the app with `--minimized`, so the window stays hidden at Windows sign-in.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![background::MINIMIZED_ARG]),
        ));
    builder
        .setup(|app| {
            // Resolve DB path in the app data directory. A database under its legacy name is renamed first.
            let db_dir = commands::data_root::app_data_root(app.handle())?;
            std::fs::create_dir_all(&db_dir)?;
            // Server output history: one file per day in <app data>/logs, written in the background.
            app.manage(std::sync::Arc::new(logs::LogStore::start(
                db_dir.join(logs::history::LOGS_DIR),
            )));
            // Finished GenieX setup programs from earlier runs are removed in the background, so the
            // window is not delayed. Nothing installs at startup, so no install is in flight.
            let setup_dir = db_dir.clone();
            tauri::async_runtime::spawn_blocking(move || {
                commands::runtimes::geniex::sweep_stale_setup_files(&setup_dir);
            });
            let db_path = commands::storage::startup_database_path(&db_dir);
            let db_url = format!("sqlite:{}?mode=rwc", db_path.display());

            let db = tauri::async_runtime::block_on(database::init_database(&db_url))?;
            let startup_db = db.clone();

            // Remove benchmark files that no prompt uses (left behind by a crash or an
            // unsaved editor). A failure here is logged; the app still starts.
            let benchmark_root = db_dir.join(benchmark_files::STORE_DIR);
            if let Err(e) =
                tauri::async_runtime::block_on(benchmark_files::sweep_orphans(&db, &benchmark_root))
            {
                eprintln!("[benchmark] startup sweep failed: {e}");
            }

            // A Dispatch task that was queued or running when the app last closed is interrupted.
            // A failure is logged; the app still starts.
            if let Err(e) = tauri::async_runtime::block_on(dispatch::interrupt_unfinished(&db)) {
                eprintln!("[dispatch] startup sweep failed: {e}");
            }

            app.manage(db);
            background::init(app);
            // MCP servers: the manager emits status events, and enabled servers start in the background.
            app.manage(tools::mcp::McpManager::new(app.handle().clone()));
            tools::mcp::commands::start_enabled_servers(app.handle().clone(), startup_db);
            tray::init(app)?;
            Ok(())
        })
        .manage(commands::AppState::default())
        .manage(aihub::AihubCache::default())
        .manage(commands::download::DownloadRegistry::default())
        .manage(commands::runtimes::release::ReleaseCache::default())
        .manage(playground::PlaygroundJobs::default())
        .manage(playground::SpeechJobs::default())
        .manage(playground::OcrJobs::default())
        .manage(playground::SpeechReleaseCache::default())
        .manage(playground::UpscaleHubCache::default())
        .manage(commands::benchmark_runner::BenchmarkRunState::default())
        .invoke_handler(tauri::generate_handler![
            // Model management
            models::list_models,
            models::remove_model,
            models::clean_models,
            capabilities::get_model_capabilities,
            capabilities::get_context_memory,
            capability_scan::load_model_capabilities,
            capability_scan::scan_model_capabilities,
            capability_scan::cancel_capability_scan,
            // Server management
            server::start_server,
            server::stop_server,
            server::force_stop_server,
            server::get_server_status,
            // Tool server (a second GenieX server for tool jobs, on its own port)
            tool_server::tool_server_start,
            tool_server::tool_server_stop,
            // Chat
            chat::chat_completion,
            chat::cancel_chat_completion,
            chat::load_model,
            chat::unload_all_models,
            // Conversation compaction
            compaction::compact_conversation,
            compaction::cancel_compaction,
            // Tools
            tools::tool_list,
            tools::tool_execute,
            tools::web_search_sources,
            // Tools: open or reveal a file the write tool wrote
            tools::open_written::tool_open_written_file,
            tools::open_written::tool_reveal_written_file,
            tools::open_written::tool_check_input_file,
            // Tools: MCP servers (Settings > Tools)
            tools::mcp::commands::mcp_server_list,
            tools::mcp::commands::mcp_server_save,
            tools::mcp::commands::mcp_server_remove,
            tools::mcp::commands::mcp_server_start,
            tools::mcp::commands::mcp_server_stop,
            tools::mcp::commands::mcp_server_refresh,
            tools::mcp::commands::mcp_server_test,
            // CLI utilities
            cli::get_runtime_versions,
            commands::download::download_file,
            commands::download::cancel_download,
            commands::download::discard_download,
            import::import_gguf,
            import::import_aihub_zip,
            cli::config_get,
            logs::get_server_logs,
            logs::clear_server_logs,
            logs::list_server_log_days,
            logs::get_server_log_day,
            // System
            system::get_system_memory,
            commands::ram_store::backfill_model_ram,
            system::get_platform_info,
            system_usage::get_system_usage,
            // Background running (close to tray, start with Windows, explicit exit)
            background::background_settings_get,
            background::background_keep_running_in_tray_set,
            background::background_start_with_windows_set,
            background::app_exit,
            // Distribution channel (Microsoft Store package or direct installer)
            distribution::distribution_channel,
            // Store build only: Start with Windows through the StartupTask, and delete the app data
            startup_task::startup_task_state,
            startup_task::startup_task_set,
            store_data::store_data_delete,
            // Tray status (tooltip text) and notifications while the window is hidden
            tray::tray_set_tooltip,
            tray::notify_if_hidden,
            toast::notification_show,
            approval_toast::approval_toast_show,
            // Settings Storage card (folder sizes, open a folder in Explorer)
            commands::storage::storage_usage,
            commands::storage::storage_open_folder,
            // Chat attachments (image, audio, text picked for a message)
            attachments::pick_attachment,
            attachments::read_attachment,
            attachments::reveal_attachment,
            // Optional runtimes (GitHub releases, side-by-side installs)
            runtimes::runtime_list,
            runtimes::runtime_check_update,
            runtimes::runtime_install,
            runtimes::runtime_uninstall,
            // Playground text-to-image (curated models, sd-cli jobs, generated images)
            playground::playground_image_models,
            playground::playground_download_model,
            playground::playground_generate_image,
            playground::playground_cancel_image,
            playground::playground_read_image,
            playground::playground_read_input_image,
            playground::playground_reveal_image,
            playground::playground_list_devices,
            playground::playground_delete_model,
            playground::playground_add_image_hub_model,
            playground::download_history::list_playground_downloads,
            // Playground speech (sherpa-onnx speech to text and text to speech)
            playground::speech_commands::playground_speech_models,
            playground::speech_commands::playground_speech_hub_releases,
            playground::speech_commands::playground_add_speech_hub_model,
            playground::speech_commands::playground_download_speech_model,
            playground::speech_commands::playground_delete_speech_model,
            playground::speech_commands::playground_transcribe,
            playground::speech_commands::playground_synthesize,
            playground::speech_commands::playground_cancel_speech,
            playground::speech_commands::playground_store_audio,
            playground::speech_commands::playground_read_audio,
            playground::speech_commands::playground_reveal_audio,
            // Playground audio to audio (sherpa-onnx denoise and source separation, shares the speech job slot)
            playground::audio_commands::playground_enhance_audio,
            playground::upscale_commands::playground_upscale_models,
            playground::upscale_commands::playground_upscale_hub_models,
            playground::upscale_commands::playground_add_upscale_hub_model,
            playground::upscale_commands::playground_download_upscale_model,
            playground::upscale_commands::playground_delete_upscale_model,
            playground::upscale_commands::playground_upscale_image,
            // Playground OCR (vision-language models through the GenieX server)
            playground::ocr_commands::playground_ocr_models,
            playground::ocr_commands::playground_ocr_add_hub_model,
            playground::ocr_commands::playground_download_ocr_model,
            playground::ocr_commands::playground_delete_ocr_model,
            playground::ocr_commands::playground_ocr_run,
            playground::ocr_commands::playground_cancel_ocr,
            playground::ocr_commands::playground_save_ocr_text,
            // Qualcomm AI Hub catalog (read-only)
            aihub::catalog::aihub_list_models,
            aihub::detail::aihub_model_detail,
            aihub::detail::aihub_model_readme,
            // Benchmark library (prompts and their files)
            benchmark_files::import_benchmark_file,
            benchmark_files::discard_benchmark_file,
            benchmark_prompts::list_benchmark_prompts,
            benchmark_prompts::save_benchmark_prompt,
            benchmark_prompts::delete_benchmark_prompt,
            benchmark_suites::list_benchmark_suites,
            benchmark_suites::save_benchmark_suite,
            benchmark_suites::delete_benchmark_suite,
            benchmark_runner::start_benchmark_run,
            benchmark_runner::cancel_benchmark_run,
            benchmark_runs::list_benchmark_runs,
            benchmark_runs::get_benchmark_run_steps,
            benchmark_runs::save_benchmark_export,
            benchmark_runs::save_benchmark_image,
            benchmark_runs::open_benchmark_export,
            // Files (system prompt attachments)
            files::pick_text_file,
            files::pick_folder,
            files::read_text_file,
            files::file_exists,
            // Database
            database::sessions::load_sessions,
            database::sessions::load_session_messages,
            database::message_search::search_conversation_ids,
            database::reply_stats::reply_stat_rows,
            database::sessions::save_session,
            database::sessions::delete_session,
            // Dispatch (agent mode tasks)
            dispatch::dispatch_list,
            dispatch::dispatch_create,
            dispatch::dispatch_update,
            dispatch::dispatch_delete,
            // Dispatch skills (text attached to a task)
            dispatch_skills::dispatch_skill_list,
            dispatch_skills::dispatch_skill_save,
            dispatch_skills::dispatch_skill_delete,
            // Dispatch memory (notes sent with tasks; suggestions wait for review)
            dispatch_history::dispatch_history_search,
            dispatch_memories::dispatch_memory_list,
            dispatch_memories::dispatch_memory_save,
            dispatch_memories::dispatch_memory_suggest,
            dispatch_memories::dispatch_memory_delete,
            // Dispatch schedules (recurring conversations, run by the frontend)
            dispatch_schedules::dispatch_schedule_list,
            dispatch_schedules::dispatch_schedule_save,
            dispatch_schedules::dispatch_schedule_delete,
            dispatch_schedules::dispatch_schedule_record_run,
            // Tool grants ("Allow for this conversation"), shared by chats and Dispatch conversations
            tool_grants::tool_grant_list_all,
            tool_grants::tool_grant_add,
            tool_grants::tool_grant_remove,
            database::messages::save_message,
            database::message_delete::delete_message,
            database::chat_errors::save_chat_error,
            database::chat_errors::delete_chat_error,
            database::settings::load_model_settings,
            database::settings::save_model_settings,
            database::preferences::get_preference,
            database::preferences::set_preference,
            database::downloaded_models::upsert_downloaded_model,
            database::downloaded_models::list_downloaded_models,
            database::downloaded_models::delete_downloaded_model,
        ])
        .on_window_event(|window, event| match event {
            // With "keep running in the tray" on, the close button hides the main window instead.
            tauri::WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
                let keep_running = window
                    .state::<commands::AppState>()
                    .keep_running_in_tray
                    .load(std::sync::atomic::Ordering::SeqCst);
                if keep_running {
                    api.prevent_close();
                    let _ = window.hide();
                    background::show_tray_hint_once(window.app_handle());
                }
            }
            // Only the main window ends the app's children; the hidden page-render window must not.
            tauri::WindowEvent::Destroyed if window.label() == "main" => {
                background::cleanup_children(window.app_handle())
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("error while running LocalGenie")
        .run(|app, event| {
            // Runs on every exit path, including restart and logoff, where the window may never be destroyed.
            if let tauri::RunEvent::Exit = event {
                background::cleanup_children(app);
            }
        });
}
