use sea_orm_migration::prelude::*;

mod m20260730_000001_create_tables;
mod m20261007_000001_downloaded_models;
mod m20261020_000001_add_repo_columns;
mod m20261022_000001_message_finish_and_errors;
mod m20261022_000002_message_stats;
mod m20261023_000001_model_setting_values;
mod m20261023_000002_model_capability_values;
mod m20261024_000001_message_attachments;
mod m20261025_000001_message_usage;
mod m20261026_000001_chat_session_pinned;
mod m20261027_000001_create_benchmark_tables;
mod m20261028_000001_benchmark_run_counters;
mod m20261028_000002_benchmark_prompt_text;
mod m20261029_000001_benchmark_run_power;
mod m20261030_000001_chat_session_overrides;
mod m20261031_000001_message_kind;
mod m20261032_000001_message_compute;
mod m20261033_000001_downloaded_model_facets;
mod m20261034_000001_create_installed_runtimes;
mod m20261035_000001_message_covers_through;
mod m20261036_000001_downloaded_model_ram;
mod m20261037_000001_drop_model_compute_setting;
mod m20261038_000001_message_tool_fields;
mod m20261039_000001_create_mcp_servers;
mod m20261040_000001_mcp_server_slug_and_cwd;
mod m20261041_000001_create_dispatch_tasks;
mod m20261042_000001_create_dispatch_skills;
mod m20261043_000001_create_dispatch_schedules;
mod m20261044_000001_add_dispatch_task_schedule_id;
mod m20261045_000001_add_dispatch_schedule_reuse;
mod m20261046_000001_create_dispatch_memories;
mod m20261047_000001_create_message_search;
mod m20261048_000001_create_web_watches;
mod m20261049_000001_benchmark_run_config;
mod m20261050_000001_create_tool_grants;
mod m20261051_000001_create_ocr_hub_models;
mod m20261052_000001_create_image_hub_models;
mod m20261053_000001_create_speech_hub_models;
mod m20261054_000001_create_upscale_hub_models;
mod m20261055_000001_create_playground_downloads;
mod m20261056_000001_drop_dispatch_task_limits;
mod m20261057_000001_drop_legacy_model_settings;
pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20260730_000001_create_tables::Migration),
            Box::new(m20261007_000001_downloaded_models::Migration),
            Box::new(m20261020_000001_add_repo_columns::Migration),
            Box::new(m20261022_000001_message_finish_and_errors::Migration),
            Box::new(m20261022_000002_message_stats::Migration),
            Box::new(m20261023_000001_model_setting_values::Migration),
            Box::new(m20261023_000002_model_capability_values::Migration),
            Box::new(m20261024_000001_message_attachments::Migration),
            Box::new(m20261025_000001_message_usage::Migration),
            Box::new(m20261026_000001_chat_session_pinned::Migration),
            Box::new(m20261027_000001_create_benchmark_tables::Migration),
            Box::new(m20261028_000001_benchmark_run_counters::Migration),
            Box::new(m20261028_000002_benchmark_prompt_text::Migration),
            Box::new(m20261029_000001_benchmark_run_power::Migration),
            Box::new(m20261030_000001_chat_session_overrides::Migration),
            Box::new(m20261031_000001_message_kind::Migration),
            Box::new(m20261032_000001_message_compute::Migration),
            Box::new(m20261033_000001_downloaded_model_facets::Migration),
            Box::new(m20261034_000001_create_installed_runtimes::Migration),
            Box::new(m20261035_000001_message_covers_through::Migration),
            Box::new(m20261036_000001_downloaded_model_ram::Migration),
            Box::new(m20261037_000001_drop_model_compute_setting::Migration),
            Box::new(m20261038_000001_message_tool_fields::Migration),
            Box::new(m20261039_000001_create_mcp_servers::Migration),
            Box::new(m20261040_000001_mcp_server_slug_and_cwd::Migration),
            Box::new(m20261041_000001_create_dispatch_tasks::Migration),
            Box::new(m20261042_000001_create_dispatch_skills::Migration),
            Box::new(m20261043_000001_create_dispatch_schedules::Migration),
            Box::new(m20261044_000001_add_dispatch_task_schedule_id::Migration),
            Box::new(m20261045_000001_add_dispatch_schedule_reuse::Migration),
            Box::new(m20261046_000001_create_dispatch_memories::Migration),
            Box::new(m20261047_000001_create_message_search::Migration),
            Box::new(m20261048_000001_create_web_watches::Migration),
            Box::new(m20261049_000001_benchmark_run_config::Migration),
            Box::new(m20261050_000001_create_tool_grants::Migration),
            Box::new(m20261051_000001_create_ocr_hub_models::Migration),
            Box::new(m20261052_000001_create_image_hub_models::Migration),
            Box::new(m20261053_000001_create_speech_hub_models::Migration),
            Box::new(m20261054_000001_create_upscale_hub_models::Migration),
            Box::new(m20261055_000001_create_playground_downloads::Migration),
            Box::new(m20261056_000001_drop_dispatch_task_limits::Migration),
            Box::new(m20261057_000001_drop_legacy_model_settings::Migration),
        ]
    }
}

#[cfg(test)]
mod tests {
    use super::Migrator;
    use crate::commands::database::init_database;
    use crate::entities::{chat_error, chat_session, message, model_setting_value};
    use sea_orm::{
        ActiveModelTrait, ConnectionTrait, DatabaseBackend, EntityTrait, Set, Statement,
    };
    use sea_orm_migration::MigratorTrait;

    /// Fresh database file in the temp dir, removed when the test ends.
    struct TempDb(std::path::PathBuf);

    impl TempDb {
        fn new(name: &str) -> Self {
            let nanos = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let path = std::env::temp_dir().join(format!(
                "localgenie-{name}-{}-{nanos}.db",
                std::process::id()
            ));
            Self(path)
        }

        fn url(&self) -> String {
            format!("sqlite:{}?mode=rwc", self.0.display())
        }
    }

    impl Drop for TempDb {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.0);
        }
    }

    #[tokio::test]
    async fn new_migration_adds_finish_reason_and_chat_errors() {
        let tmp = TempDb::new("migrate-up");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("chat".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");

        message::ActiveModel {
            id: Set("m1".into()),
            session_id: Set("s1".into()),
            role: Set("assistant".into()),
            content: Set("hi".into()),
            model_id: Set(None),
            created_at: Set(2),
            finish_reason: Set(Some("length".into())),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert message with finish_reason");

        chat_error::ActiveModel {
            id: Set("e1".into()),
            session_id: Set("s1".into()),
            message_id: Set(None),
            error: Set("boom".into()),
            created_at: Set(3),
        }
        .insert(&db)
        .await
        .expect("insert chat error without reply");

        let msg = message::Entity::find_by_id("m1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(msg.finish_reason.as_deref(), Some("length"));

        let err = chat_error::Entity::find_by_id("e1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(err.message_id, None);
        assert_eq!(err.error, "boom");
    }

    #[tokio::test]
    async fn message_stats_migration_adds_and_drops_columns() {
        let tmp = TempDb::new("migrate-stats");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let columns = |db: sea_orm::DatabaseConnection| async move {
            let rows = db
                .query_all_raw(sea_orm::Statement::from_string(
                    sea_orm::DatabaseBackend::Sqlite,
                    "PRAGMA table_info(messages)".to_owned(),
                ))
                .await
                .expect("table_info");
            rows.iter()
                .map(|r| r.try_get::<String>("", "name").expect("name"))
                .collect::<Vec<_>>()
        };
        let stat_cols = [
            "time_to_first_token_ms",
            "total_time_ms",
            "token_count",
            "prompt_chars",
        ];
        let before = columns(db.clone()).await;
        for col in stat_cols {
            assert!(before.iter().any(|c| c == col), "{col} missing after up");
        }

        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("chat".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");

        message::ActiveModel {
            id: Set("m1".into()),
            session_id: Set("s1".into()),
            role: Set("assistant".into()),
            content: Set("hi".into()),
            model_id: Set(None),
            created_at: Set(2),
            finish_reason: Set(None),
            time_to_first_token_ms: Set(Some(120)),
            total_time_ms: Set(Some(900)),
            token_count: Set(Some(42)),
            prompt_chars: Set(Some(7)),
            attachments: Set(None),
            prompt_tokens: Set(None),
            completion_tokens: Set(None),
            kind: Set("text".into()),
            system_type: Set(None),
            compute: Set(None),
            covers_through_id: Set(None),
            tool_calls: Set(None),
            tool_record: Set(None),
        }
        .insert(&db)
        .await
        .expect("insert message with stats");

        let msg = message::Entity::find_by_id("m1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(msg.time_to_first_token_ms, Some(120));
        assert_eq!(msg.total_time_ms, Some(900));
        assert_eq!(msg.token_count, Some(42));
        assert_eq!(msg.prompt_chars, Some(7));

        // Thirty steps: this one, then the model settings, capability, attachment, usage, pinned, benchmark, counter, text, power, chat overrides, message kind, message compute, downloaded model facets, installed runtimes, message covers-through, downloaded model RAM, dropped compute setting, message tool fields, MCP servers, MCP slug, dispatch tasks, dispatch skills, dispatch schedules, dispatch task schedule id, dispatch schedule reuse, dispatch memories, message search and tool grants, web watches migrations.
        Migrator::down(&db, Some(38))
            .await
            .expect("revert stats migration");
        let after_down = columns(db.clone()).await;
        for col in stat_cols {
            assert!(
                !after_down.iter().any(|c| c == col),
                "{col} left after down"
            );
        }
        assert!(after_down.iter().any(|c| c == "finish_reason"));

        Migrator::up(&db, None)
            .await
            .expect("reapply stats migration");
        let after_up = columns(db.clone()).await;
        for col in stat_cols {
            assert!(
                after_up.iter().any(|c| c == col),
                "{col} missing after reapply"
            );
        }
    }

    #[tokio::test]
    async fn model_settings_migration_splits_json_rows() {
        let tmp = TempDb::new("migrate-settings");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        // Put back the old JSON row, then apply the migrations again so it copies it. The table
        // is recreated by the drop migration's down step, so the insert below has somewhere to go.
        // Twenty-nine steps: the settings one, then the capability, attachment, usage, pinned, benchmark, counter, text, power, chat overrides, message kind, message compute, downloaded model facets, installed runtimes, message covers-through, downloaded model RAM, dropped compute setting, message tool fields, MCP servers, MCP slug, dispatch tasks, dispatch skills, dispatch schedules, dispatch task schedule id, dispatch schedule reuse, dispatch memories, message search and tool grants, web watches migrations.
        Migrator::down(&db, Some(37))
            .await
            .expect("revert settings migration");
        db.execute_raw(Statement::from_string(
            DatabaseBackend::Sqlite,
            r#"INSERT INTO model_settings (model_id, settings, updated_at) VALUES ('org/model',
            '{"temperature":0.2,"think":false,"compute":"npu","nctx":4096,"systemPrompt":"Be brief.",
              "origins":"*","keepalive":300,"seed":null}', 5)"#
                .to_owned(),
        ))
        .await
        .expect("insert legacy row");
        Migrator::up(&db, None)
            .await
            .expect("reapply settings migration");

        let rows = model_setting_value::Entity::find()
            .all(&db)
            .await
            .expect("query");
        let stored: std::collections::HashMap<String, String> =
            rows.into_iter().map(|r| (r.key, r.value)).collect();

        assert_eq!(stored.get("temperature").map(String::as_str), Some("0.2"));
        assert_eq!(stored.get("think").map(String::as_str), Some("false"));
        assert!(
            !stored.contains_key("compute"),
            "the dropped compute setting is deleted"
        );
        assert_eq!(stored.get("nctx").map(String::as_str), Some("4096"));
        assert!(!stored.contains_key("seed"), "null values are not copied");
        assert!(!stored.contains_key("origins"));
        assert!(!stored.contains_key("keepalive"));
        assert!(!stored.contains_key("systemPrompt"));

        let blocks: serde_json::Value =
            serde_json::from_str(&stored["systemBlocks"]).expect("blocks are JSON");
        assert_eq!(
            blocks,
            serde_json::json!([{ "id": "legacy-text", "kind": "text", "text": "Be brief." }])
        );
    }

    #[tokio::test]
    async fn capability_values_store_one_row_per_key() {
        use crate::entities::model_capability_value;

        let tmp = TempDb::new("migrate-capability");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let row = |key: &str, value: &str| model_capability_value::ActiveModel {
            model_id: Set("org/model".into()),
            key: Set(key.into()),
            value: Set(value.into()),
            updated_at: Set(1),
        };
        row("seed", "{}").insert(&db).await.expect("insert seed");
        row("maxTokens", "{}")
            .insert(&db)
            .await
            .expect("insert maxTokens");
        assert!(
            row("seed", "{}").insert(&db).await.is_err(),
            "model_id and key are the primary key"
        );

        let rows = model_capability_value::Entity::find()
            .all(&db)
            .await
            .expect("query");
        assert_eq!(rows.len(), 2);
    }

    #[tokio::test]
    async fn attachments_are_stored_as_json_text() {
        let tmp = TempDb::new("migrate-attachments");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("chat".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");

        let json = r#"[{"id":"a1","kind":"image","name":"dot.png","size":4}]"#;
        message::ActiveModel {
            id: Set("m1".into()),
            session_id: Set("s1".into()),
            role: Set("user".into()),
            content: Set("what is this?".into()),
            model_id: Set(None),
            created_at: Set(2),
            finish_reason: Set(None),
            time_to_first_token_ms: Set(None),
            total_time_ms: Set(None),
            token_count: Set(None),
            prompt_chars: Set(None),
            attachments: Set(Some(json.into())),
            prompt_tokens: Set(None),
            completion_tokens: Set(None),
            kind: Set("text".into()),
            system_type: Set(None),
            compute: Set(None),
            covers_through_id: Set(None),
            tool_calls: Set(None),
            tool_record: Set(None),
        }
        .insert(&db)
        .await
        .expect("insert message with attachments");

        let msg = message::Entity::find_by_id("m1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(msg.attachments.as_deref(), Some(json));
    }

    #[tokio::test]
    async fn benchmark_tables_keep_history_and_block_prompt_in_use() {
        use crate::entities::{
            benchmark_file, benchmark_prompt, benchmark_prompt_file, benchmark_run,
            benchmark_run_step, benchmark_suite, benchmark_suite_step,
        };
        use sea_orm::{ActiveModelTrait, EntityTrait, Set};

        let tmp = TempDb::new("migrate-benchmark");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        benchmark_prompt::ActiveModel {
            id: Set("p1".into()),
            name: Set("Capital".into()),
            description: Set(None),
            text: Set("Capital of France?".into()),
            match_rule: Set("all".into()),
            run_count: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
        }
        .insert(&db)
        .await
        .expect("insert prompt");

        benchmark_file::ActiveModel {
            id: Set("f1".into()),
            name: Set("notes.txt".into()),
            kind: Set("text".into()),
            size: Set(Some(4)),
            chars: Set(Some(4)),
            stored_path: Set("benchmark-files/f1/notes.txt".into()),
            sha256: Set("ab".into()),
            created_at: Set(1),
        }
        .insert(&db)
        .await
        .expect("insert file");

        benchmark_prompt_file::ActiveModel {
            prompt_id: Set("p1".into()),
            position: Set(0),
            file_id: Set("f1".into()),
        }
        .insert(&db)
        .await
        .expect("attach file to prompt");

        benchmark_suite::ActiveModel {
            id: Set("s1".into()),
            name: Set("Smoke".into()),
            description: Set(None),
            mode: Set("conversation".into()),
            warmup_runs: Set(1),
            repetitions: Set(2),
            run_count: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
        }
        .insert(&db)
        .await
        .expect("insert suite");

        benchmark_suite_step::ActiveModel {
            id: Set("st1".into()),
            suite_id: Set("s1".into()),
            position: Set(0),
            prompt_id: Set("p1".into()),
        }
        .insert(&db)
        .await
        .expect("add step");

        benchmark_run::ActiveModel {
            id: Set("r1".into()),
            suite_id: Set(Some("s1".into())),
            suite_name: Set("Smoke".into()),
            model_name: Set("org/model".into()),
            model_key: Set("org/model".into()),
            compute: Set("npu".into()),
            mode: Set("conversation".into()),
            warmup_runs: Set(1),
            repetitions: Set(2),
            status: Set("completed".into()),
            started_at: Set(2),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert run");

        benchmark_run_step::ActiveModel {
            id: Set("rs1".into()),
            run_id: Set("r1".into()),
            position: Set(0),
            repetition_index: Set(0),
            is_warmup: Set(true),
            prompt_name: Set("Capital".into()),
            prompt_text: Set("Capital of France?".into()),
            total_ms: Set(Some(900)),
            status: Set("completed".into()),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert run step");

        // A prompt used by a suite step cannot be deleted.
        assert!(
            benchmark_prompt::Entity::delete_by_id("p1")
                .exec(&db)
                .await
                .is_err(),
            "prompt in use must not be deleted"
        );

        // Deleting the suite removes its steps, clears the run's suite link and keeps the run.
        benchmark_suite::Entity::delete_by_id("s1")
            .exec(&db)
            .await
            .expect("delete suite");
        assert!(benchmark_suite_step::Entity::find_by_id("st1")
            .one(&db)
            .await
            .expect("query")
            .is_none());
        let run = benchmark_run::Entity::find_by_id("r1")
            .one(&db)
            .await
            .expect("query")
            .expect("run kept");
        assert_eq!(run.suite_id, None);
        assert_eq!(run.suite_name, "Smoke");
        assert!(benchmark_run_step::Entity::find_by_id("rs1")
            .one(&db)
            .await
            .expect("query")
            .is_some());

        // With no suite using it, the prompt can go; its file link goes with it.
        benchmark_prompt::Entity::delete_by_id("p1")
            .exec(&db)
            .await
            .expect("delete unused prompt");
        assert!(benchmark_prompt_file::Entity::find()
            .all(&db)
            .await
            .expect("query")
            .is_empty());
        assert!(
            benchmark_file::Entity::find_by_id("f1")
                .one(&db)
                .await
                .expect("query")
                .is_some(),
            "the file row is removed by the app, not the database"
        );
    }

    #[tokio::test]
    async fn downloaded_model_facets_round_trip() {
        use crate::entities::downloaded_model;

        let tmp = TempDb::new("migrate-facets");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let columns = |db: sea_orm::DatabaseConnection| async move {
            let rows = db
                .query_all_raw(sea_orm::Statement::from_string(
                    sea_orm::DatabaseBackend::Sqlite,
                    "PRAGMA table_info(downloaded_models)".to_owned(),
                ))
                .await
                .expect("table_info");
            rows.iter()
                .map(|r| r.try_get::<String>("", "name").expect("name"))
                .collect::<Vec<_>>()
        };
        assert!(columns(db.clone()).await.iter().any(|c| c == "facets"));

        let facets = r#"{"task":"text-generation","paramCount":7615616512,"paramCountApproximate":false,"baseRelation":"quantized","baseRepo":"Qwen/Qwen2.5-7B-Instruct","quantBits":[4]}"#;
        downloaded_model::ActiveModel {
            name: Set("org/model".into()),
            precision: Set(Some("Q4_K_M".into())),
            context_size: Set(Some(4096)),
            param_count: Set(None),
            created_at: Set(1),
            updated_at: Set(1),
            repo_url: Set(None),
            model_card: Set(None),
            facets: Set(Some(facets.into())),
            base_ram_bytes: Set(None),
            context_ram_bytes: Set(None),
            ram_approximate: Set(None),
        }
        .insert(&db)
        .await
        .expect("insert downloaded model");

        let row = downloaded_model::Entity::find_by_id("org/model")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(row.facets.as_deref(), Some(facets));

        // Reverting drops the column; reapplying brings it back as null for old rows.
        // Seventeen steps: this one, then the installed runtimes, message covers-through, downloaded model RAM, dropped compute setting, message tool fields, MCP servers, MCP slug, dispatch tasks, dispatch skills, dispatch schedules, dispatch task schedule id, dispatch schedule reuse, dispatch memories, message search and tool grants, web watches migrations.
        Migrator::down(&db, Some(25)).await.expect("revert facets");
        assert!(!columns(db.clone()).await.iter().any(|c| c == "facets"));
        Migrator::up(&db, None).await.expect("reapply facets");
        let row = downloaded_model::Entity::find_by_id("org/model")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(row.facets, None);
    }

    #[tokio::test]
    async fn installed_runtimes_keeps_one_row_per_runtime() {
        use crate::entities::installed_runtime;

        let tmp = TempDb::new("migrate-runtimes");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let row = |version: &str| installed_runtime::ActiveModel {
            runtime_id: Set("sd-cpp".into()),
            version: Set(version.into()),
            install_path: Set(format!("runtimes/sd-cpp/{version}")),
            source_url: Set("https://github.com/o/r/releases/download/t/a.zip".into()),
            sha256: Set("ab".into()),
            backend: Set(None),
            installed_at: Set(1),
        };
        row("1.0").insert(&db).await.expect("first install");
        assert!(
            row("1.1").insert(&db).await.is_err(),
            "runtime_id is the primary key"
        );

        installed_runtime::Entity::delete_by_id("sd-cpp")
            .exec(&db)
            .await
            .expect("forget");
        assert!(installed_runtime::Entity::find()
            .all(&db)
            .await
            .expect("query")
            .is_empty());
    }

    #[tokio::test]
    async fn covers_through_is_stored_on_a_message_and_null_otherwise() {
        let tmp = TempDb::new("migrate-covers");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("chat".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");

        message::ActiveModel {
            id: Set("sum1".into()),
            session_id: Set("s1".into()),
            role: Set("system".into()),
            content: Set("- Asked about 221.".into()),
            model_id: Set(None),
            created_at: Set(2),
            kind: Set("system".into()),
            system_type: Set(Some("summary".into())),
            covers_through_id: Set(Some("m9".into())),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert summary row");

        message::ActiveModel {
            id: Set("m1".into()),
            session_id: Set("s1".into()),
            role: Set("user".into()),
            content: Set("hi".into()),
            model_id: Set(None),
            created_at: Set(3),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert chat message");

        let summary = message::Entity::find_by_id("sum1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(summary.covers_through_id.as_deref(), Some("m9"));
        let chat = message::Entity::find_by_id("m1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(chat.covers_through_id, None);
    }

    #[tokio::test]
    async fn downloaded_model_ram_columns_round_trip() {
        use crate::entities::downloaded_model;

        let tmp = TempDb::new("migrate-ram");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let columns = |db: sea_orm::DatabaseConnection| async move {
            let rows = db
                .query_all_raw(sea_orm::Statement::from_string(
                    sea_orm::DatabaseBackend::Sqlite,
                    "PRAGMA table_info(downloaded_models)".to_owned(),
                ))
                .await
                .expect("table_info");
            rows.iter()
                .map(|r| r.try_get::<String>("", "name").expect("name"))
                .collect::<Vec<_>>()
        };
        let ram_cols = ["base_ram_bytes", "context_ram_bytes", "ram_approximate"];
        let before = columns(db.clone()).await;
        for col in ram_cols {
            assert!(before.iter().any(|c| c == col), "{col} missing after up");
        }

        downloaded_model::ActiveModel {
            name: Set("org/model".into()),
            precision: Set(None),
            context_size: Set(None),
            param_count: Set(None),
            created_at: Set(1),
            updated_at: Set(1),
            repo_url: Set(None),
            model_card: Set(None),
            facets: Set(None),
            base_ram_bytes: Set(Some(3_000_000_000)),
            context_ram_bytes: Set(Some(512)),
            ram_approximate: Set(Some(true)),
        }
        .insert(&db)
        .await
        .expect("insert downloaded model with RAM");

        let row = downloaded_model::Entity::find_by_id("org/model")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(row.base_ram_bytes, Some(3_000_000_000));
        assert_eq!(row.context_ram_bytes, Some(512));
        assert_eq!(row.ram_approximate, Some(true));

        // Reverting drops the three columns (and the later tool fields, MCP servers, MCP slug, dispatch tasks, dispatch skills, dispatch schedules, dispatch task schedule id, dispatch schedule reuse, dispatch memories, message search and tool grants, web watches migrations); reapplying brings them back as null.
        Migrator::down(&db, Some(22))
            .await
            .expect("revert RAM columns");
        let after_down = columns(db.clone()).await;
        for col in ram_cols {
            assert!(
                !after_down.iter().any(|c| c == col),
                "{col} left after down"
            );
        }
        Migrator::up(&db, None).await.expect("reapply RAM columns");
        let row = downloaded_model::Entity::find_by_id("org/model")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(row.base_ram_bytes, None);
        assert_eq!(row.context_ram_bytes, None);
        assert_eq!(row.ram_approximate, None);
    }

    #[tokio::test]
    async fn tool_fields_are_added_and_round_trip_on_messages() {
        let tmp = TempDb::new("migrate-tool-fields");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let rows = db
            .query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "PRAGMA table_info(messages)".to_owned(),
            ))
            .await
            .expect("table_info");
        let names: Vec<String> = rows
            .iter()
            .map(|r| r.try_get::<String>("", "name").expect("name"))
            .collect();
        assert!(
            names.iter().any(|c| c == "tool_calls"),
            "tool_calls missing"
        );
        assert!(
            names.iter().any(|c| c == "tool_record"),
            "tool_record missing"
        );

        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("chat".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");

        let calls = r#"[{"id":"call_1","name":"clock","arguments":"{}"}]"#;
        let record = r#"{"callId":"call_1","name":"clock","arguments":"{}","status":"ok","durationMs":4,"approval":"auto","truncated":false}"#;
        message::ActiveModel {
            id: Set("a1".into()),
            session_id: Set("s1".into()),
            role: Set("assistant".into()),
            content: Set(String::new()),
            created_at: Set(2),
            tool_calls: Set(Some(calls.into())),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert assistant message with tool calls");
        message::ActiveModel {
            id: Set("t1".into()),
            session_id: Set("s1".into()),
            role: Set("tool".into()),
            content: Set("12:00".into()),
            created_at: Set(3),
            kind: Set("tool".into()),
            tool_record: Set(Some(record.into())),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert tool message");

        let assistant = message::Entity::find_by_id("a1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(assistant.tool_calls.as_deref(), Some(calls));
        assert_eq!(assistant.tool_record, None);
        let tool = message::Entity::find_by_id("t1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(tool.kind, "tool");
        assert_eq!(tool.content, "12:00");
        assert_eq!(tool.tool_record.as_deref(), Some(record));
        assert_eq!(tool.tool_calls, None);
    }

    #[tokio::test]
    async fn message_rows_from_before_tool_fields_load_with_none() {
        let tmp = TempDb::new("migrate-tool-old");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        // Drop the tool fields (and the MCP servers table, its slug columns, the dispatch tasks, dispatch skills, dispatch schedules, dispatch task schedule id, dispatch schedule reuse, dispatch memories, message search and tool grants, web watches above them), write a row the way an older build did, then apply the migrations again.
        Migrator::down(&db, Some(20))
            .await
            .expect("revert tool fields");
        // Raw SQL: the session entity now has the `kind` column, which this older schema does not.
        db.execute_raw(Statement::from_string(
            DatabaseBackend::Sqlite,
            "INSERT INTO chat_sessions (id, title, context_chars, created_at, updated_at, pinned) \
             VALUES ('s1', 't', 0, 1, 1, 0)"
                .to_owned(),
        ))
        .await
        .expect("insert session");
        db.execute_raw(Statement::from_string(
            DatabaseBackend::Sqlite,
            "INSERT INTO messages (id, session_id, role, content, created_at, kind) \
             VALUES ('old1', 's1', 'assistant', 'hi', 2, 'text')"
                .to_owned(),
        ))
        .await
        .expect("insert legacy row");
        Migrator::up(&db, None).await.expect("reapply tool fields");

        let old = message::Entity::find_by_id("old1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(old.content, "hi");
        assert_eq!(old.tool_calls, None);
        assert_eq!(old.tool_record, None);
    }

    #[tokio::test]
    async fn new_migration_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-down");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        Migrator::down(&db, Some(11))
            .await
            .expect("revert new migration");
        Migrator::up(&db, None)
            .await
            .expect("reapply new migration");
    }

    #[tokio::test]
    async fn dispatch_skills_table_and_task_snapshot_column_round_trip() {
        use crate::entities::{dispatch_skill, dispatch_task};

        let tmp = TempDb::new("migrate-dispatch-skills");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let table_exists = |db: sea_orm::DatabaseConnection| async move {
            !db.query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'dispatch_skills'"
                    .to_owned(),
            ))
            .await
            .expect("sqlite_master")
            .is_empty()
        };
        let task_columns = |db: sea_orm::DatabaseConnection| async move {
            db.query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "PRAGMA table_info(dispatch_tasks)".to_owned(),
            ))
            .await
            .expect("table_info")
            .iter()
            .map(|r| r.try_get::<String>("", "name").expect("name"))
            .collect::<Vec<_>>()
        };
        assert!(
            table_exists(db.clone()).await,
            "dispatch_skills missing after up"
        );
        assert!(task_columns(db.clone()).await.iter().any(|c| c == "skills"));

        // Rows written before the migration read the snapshot as an empty list.
        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("dispatch".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");
        db.execute_raw(Statement::from_string(
            DatabaseBackend::Sqlite,
            "INSERT INTO dispatch_tasks (id, session_id, goal, status, allowed_tools, notes, steps, created_at) \
             VALUES ('t1', 's1', 'goal', 'queued', '[]', '', 0, 1)"
                .to_owned(),
        ))
        .await
        .expect("insert task without a snapshot");
        let task = dispatch_task::Entity::find_by_id("t1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert_eq!(task.skills, "[]");

        dispatch_skill::ActiveModel {
            id: Set("k1".into()),
            name: Set("Summarise".into()),
            description: Set(String::new()),
            body: Set("1. Read the file.".into()),
            enabled: Set(true),
            created_at: Set(2),
            updated_at: Set(2),
        }
        .insert(&db)
        .await
        .expect("insert skill");
        let skill = dispatch_skill::Entity::find_by_id("k1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert!(skill.enabled);
        assert_eq!(skill.body, "1. Read the file.");

        // Reverting the eight newest steps (tool grants, web watches, message search, dispatch memories, dispatch schedule reuse, dispatch task schedule id, dispatch schedules, then dispatch skills) drops the skills table and the column; reapplying brings them back.
        Migrator::down(&db, Some(16))
            .await
            .expect("revert dispatch skills");
        assert!(
            !table_exists(db.clone()).await,
            "dispatch_skills left after down"
        );
        assert!(!task_columns(db.clone()).await.iter().any(|c| c == "skills"));
        Migrator::up(&db, None)
            .await
            .expect("reapply dispatch skills");
        assert!(table_exists(db.clone()).await);
        assert!(task_columns(db.clone()).await.iter().any(|c| c == "skills"));
    }

    #[tokio::test]
    async fn dispatch_schedules_table_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-dispatch-schedules");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let table_exists = |db: sea_orm::DatabaseConnection| async move {
            !db.query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'dispatch_schedules'"
                    .to_owned(),
            ))
            .await
            .expect("sqlite_master")
            .is_empty()
        };
        assert!(
            table_exists(db.clone()).await,
            "dispatch_schedules missing after up"
        );

        // Reverting the seven newest steps (tool grants, web watches, message search, dispatch memories, dispatch schedule reuse, dispatch task schedule id, then dispatch schedules) drops the table; reapplying brings it back.
        Migrator::down(&db, Some(15))
            .await
            .expect("revert dispatch schedules");
        assert!(
            !table_exists(db.clone()).await,
            "dispatch_schedules left after down"
        );
        Migrator::up(&db, None)
            .await
            .expect("reapply dispatch schedules");
        assert!(table_exists(db.clone()).await);
    }

    #[tokio::test]
    async fn mcp_slug_migration_fills_existing_servers_in_creation_order() {
        let tmp = TempDb::new("migrate-mcp-slug");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        // Nine steps: the tool grants, web watches migration, the message search migration, the dispatch memories migration, the dispatch schedule reuse migration, the dispatch task schedule id migration, the dispatch schedules migration, the dispatch skills migration, the dispatch tasks migration, then the slug migration.
        Migrator::down(&db, Some(18))
            .await
            .expect("revert the slug migration");
        // Rows as the previous schema stored them, inserted out of creation order.
        db.execute_unprepared(
            "INSERT INTO mcp_server (id, name, transport, command, args, env, headers, enabled, created_at) VALUES \
             ('c', 'Alpha', 'stdio', 'npx', '[]', '{}', '{}', 1, 30), \
             ('a', 'Docs', 'stdio', 'npx', '[]', '{}', '{}', 1, 10), \
             ('b', 'docs', 'stdio', 'npx', '[]', '{}', '{}', 0, 20)",
        )
        .await
        .expect("insert old rows");
        Migrator::up(&db, None)
            .await
            .expect("reapply the slug migration");

        let rows = db
            .query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "SELECT id, slug, cwd FROM mcp_server ORDER BY id".to_owned(),
            ))
            .await
            .expect("query");
        let slugs: Vec<(String, String, Option<String>)> = rows
            .iter()
            .map(|row| {
                (
                    row.try_get::<String>("", "id").expect("id"),
                    row.try_get::<String>("", "slug").expect("slug"),
                    row.try_get::<Option<String>>("", "cwd").expect("cwd"),
                )
            })
            .collect();
        assert_eq!(
            slugs,
            [
                ("a".to_string(), "docs".to_string(), None),
                ("b".to_string(), "docs_2".to_string(), None),
                ("c".to_string(), "alpha".to_string(), None),
            ]
        );
    }

    #[tokio::test]
    async fn dispatch_task_schedule_id_backfills_from_the_schedule_last_task() {
        use crate::entities::dispatch_task;

        let tmp = TempDb::new("migrate-dispatch-task-schedule");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let task_columns = |db: sea_orm::DatabaseConnection| async move {
            db.query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "PRAGMA table_info(dispatch_tasks)".to_owned(),
            ))
            .await
            .expect("table_info")
            .iter()
            .map(|r| r.try_get::<String>("", "name").expect("name"))
            .collect::<Vec<_>>()
        };
        assert!(task_columns(db.clone())
            .await
            .iter()
            .any(|c| c == "schedule_id"));

        // Reverting the six newest steps (tool grants, web watches, message search, dispatch memories, dispatch schedule reuse, then dispatch task schedule id) drops the column. The rows below are written the way the previous schema stores them.
        Migrator::down(&db, Some(14))
            .await
            .expect("revert schedule id");
        assert!(
            !task_columns(db.clone())
                .await
                .iter()
                .any(|c| c == "schedule_id"),
            "schedule_id left after down"
        );
        let legacy_rows = [
            "INSERT INTO chat_sessions (id, title, context_chars, created_at, updated_at, pinned) VALUES ('s1', 't', 0, 1, 1, 0)",
            "INSERT INTO chat_sessions (id, title, context_chars, created_at, updated_at, pinned) VALUES ('s2', 't', 0, 1, 1, 0)",
            "INSERT INTO chat_sessions (id, title, context_chars, created_at, updated_at, pinned) VALUES ('s3', 't', 0, 1, 1, 0)",
            "INSERT INTO dispatch_tasks (id, session_id, goal, status, allowed_tools, notes, steps, created_at) VALUES ('t1', 's1', 'goal', 'done', '[]', '', 0, 1)",
            "INSERT INTO dispatch_tasks (id, session_id, goal, status, allowed_tools, notes, steps, created_at) VALUES ('t2', 's2', 'goal', 'done', '[]', '', 0, 2)",
            "INSERT INTO dispatch_tasks (id, session_id, goal, status, allowed_tools, notes, steps, created_at) VALUES ('t3', 's3', 'goal', 'done', '[]', '', 0, 3)",
            // Schedule sch1 started t1. Schedule sch2 names a task that is gone, so it links nothing.
            "INSERT INTO dispatch_schedules (id, name, goal, recurrence, enabled, created_at, updated_at, last_task_id) VALUES ('sch1', 'Daily', 'goal', '{}', 1, 1, 1, 't1')",
            "INSERT INTO dispatch_schedules (id, name, goal, recurrence, enabled, created_at, updated_at, last_task_id) VALUES ('sch2', 'Weekly', 'goal', '{}', 1, 1, 1, 'missing')",
        ];
        for sql in legacy_rows {
            db.execute_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                sql.to_owned(),
            ))
            .await
            .expect("insert legacy row");
        }

        Migrator::up(&db, None)
            .await
            .expect("reapply schedule id");
        assert!(task_columns(db.clone())
            .await
            .iter()
            .any(|c| c == "schedule_id"));

        // Only the task a schedule's last_task_id names is linked; the others stay null.
        for (id, expected) in [("t1", Some("sch1")), ("t2", None), ("t3", None)] {
            let row = dispatch_task::Entity::find_by_id(id)
                .one(&db)
                .await
                .expect("query")
                .expect("task row");
            assert_eq!(row.schedule_id.as_deref(), expected, "schedule_id of {id}");
        }
    }

    #[tokio::test]
    async fn dispatch_schedule_reuse_columns_default_off_and_revert() {
        use crate::entities::dispatch_schedule;

        let tmp = TempDb::new("migrate-dispatch-schedule-reuse");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let schedule_columns = |db: sea_orm::DatabaseConnection| async move {
            db.query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "PRAGMA table_info(dispatch_schedules)".to_owned(),
            ))
            .await
            .expect("table_info")
            .iter()
            .map(|r| r.try_get::<String>("", "name").expect("name"))
            .collect::<Vec<_>>()
        };
        let reuse_columns = ["same_conversation", "use_history"];
        let after_up = schedule_columns(db.clone()).await;
        for col in reuse_columns {
            assert!(after_up.iter().any(|c| c == col), "{col} missing after up");
        }

        // A schedule saved before the migration reads both flags as off.
        db.execute_unprepared(
            "INSERT INTO dispatch_schedules (id, name, goal, recurrence, enabled, created_at, updated_at) \
             VALUES ('sch1', 'Daily', 'goal', '{}', 1, 1, 1)",
        )
        .await
        .expect("insert old row");
        let row = dispatch_schedule::Entity::find_by_id("sch1")
            .one(&db)
            .await
            .expect("query")
            .expect("row exists");
        assert!(!row.same_conversation);
        assert!(!row.use_history);

        // Reverting the five newest steps (tool grants, web watches, message search, dispatch memories, then dispatch schedule reuse) drops both columns; reapplying brings them back.
        Migrator::down(&db, Some(13))
            .await
            .expect("revert schedule reuse");
        let after_down = schedule_columns(db.clone()).await;
        for col in reuse_columns {
            assert!(
                !after_down.iter().any(|c| c == col),
                "{col} left after down"
            );
        }
        Migrator::up(&db, None)
            .await
            .expect("reapply schedule reuse");
        let after_reapply = schedule_columns(db.clone()).await;
        for col in reuse_columns {
            assert!(
                after_reapply.iter().any(|c| c == col),
                "{col} missing after reapply"
            );
        }
    }

    /// Column names of `table`, read from SQLite.
    async fn column_names(db: &sea_orm::DatabaseConnection, table: &str) -> Vec<String> {
        db.query_all_raw(Statement::from_string(
            DatabaseBackend::Sqlite,
            format!("PRAGMA table_info({table})"),
        ))
        .await
        .expect("table_info")
        .iter()
        .map(|r| r.try_get::<String>("", "name").expect("name"))
        .collect()
    }

    #[tokio::test]
    async fn dispatch_memories_table_and_memory_columns_round_trip() {
        use crate::entities::{dispatch_memory, dispatch_schedule, dispatch_task};

        let tmp = TempDb::new("migrate-dispatch-memories");
        let db = init_database(&tmp.url()).await.expect("migrations apply");

        let table_exists = |db: sea_orm::DatabaseConnection| async move {
            !db.query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'dispatch_memories'"
                    .to_owned(),
            ))
            .await
            .expect("sqlite_master")
            .is_empty()
        };
        assert!(table_exists(db.clone()).await, "dispatch_memories missing after up");
        assert!(column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "memory"));
        assert!(column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "use_memory"));
        assert!(column_names(&db, "dispatch_schedules").await.iter().any(|c| c == "use_memory"));

        // Rows written before the migration read an empty snapshot and memory on.
        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("dispatch".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");
        db.execute_unprepared(
            "INSERT INTO dispatch_tasks (id, session_id, goal, status, allowed_tools, notes, steps, created_at) \
             VALUES ('t1', 's1', 'goal', 'queued', '[]', '', 0, 1)",
        )
        .await
        .expect("insert old task");
        db.execute_unprepared(
            "INSERT INTO dispatch_schedules (id, name, goal, recurrence, enabled, created_at, updated_at) \
             VALUES ('sch1', 'Daily', 'goal', '{}', 1, 1, 1)",
        )
        .await
        .expect("insert old schedule");
        let task = dispatch_task::Entity::find_by_id("t1")
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(task.memory, "[]");
        assert!(task.use_memory);
        let schedule = dispatch_schedule::Entity::find_by_id("sch1")
            .one(&db)
            .await
            .expect("query")
            .expect("schedule row");
        assert!(schedule.use_memory);

        dispatch_memory::ActiveModel {
            id: Set("m1".into()),
            content: Set("Prefers metric units.".into()),
            status: Set("suggested".into()),
            source_task_id: Set(Some("t1".into())),
            created_at: Set(2),
            updated_at: Set(2),
        }
        .insert(&db)
        .await
        .expect("insert memory");
        let memory = dispatch_memory::Entity::find_by_id("m1")
            .one(&db)
            .await
            .expect("query")
            .expect("memory row");
        assert_eq!(memory.status, "suggested");
        assert_eq!(memory.source_task_id.as_deref(), Some("t1"));

        // Reverting the four newest steps (tool grants, web watches, message search, then dispatch memories) drops the table and the three columns; reapplying brings them back.
        Migrator::down(&db, Some(12))
            .await
            .expect("revert dispatch memories");
        assert!(!table_exists(db.clone()).await, "dispatch_memories left after down");
        assert!(!column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "memory"));
        assert!(!column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "use_memory"));
        assert!(!column_names(&db, "dispatch_schedules").await.iter().any(|c| c == "use_memory"));
        Migrator::up(&db, None)
            .await
            .expect("reapply dispatch memories");
        assert!(table_exists(db.clone()).await);
        assert!(column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "memory"));
        let reapplied = dispatch_task::Entity::find_by_id("t1")
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(reapplied.memory, "[]");
    }

    /// The number in the `n` column of the one row `sql` returns.
    async fn count_of(db: &sea_orm::DatabaseConnection, sql: &str) -> i64 {
        let row = db
            .query_one_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                sql.to_owned(),
            ))
            .await
            .expect("count query")
            .expect("count row");
        row.try_get("", "n").expect("n")
    }

    #[tokio::test]
    async fn web_watches_table_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-web-watches");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        let table = "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'web_watches'";
        assert_eq!(count_of(&db, table).await, 1);
        Migrator::down(&db, Some(10))
            .await
            .expect("revert web watches");
        assert_eq!(count_of(&db, table).await, 0, "web_watches left after down");
        Migrator::up(&db, None)
            .await
            .expect("reapply web watches");
        assert_eq!(count_of(&db, table).await, 1, "web_watches missing after up");
    }

    #[tokio::test]
    async fn message_search_backfills_chat_text_and_reverts_cleanly() {
        let tmp = TempDb::new("migrate-message-search");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        Migrator::down(&db, Some(11))
            .await
            .expect("revert message search");
        let index_objects = "SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'message_search%'";
        assert_eq!(count_of(&db, index_objects).await, 0, "index left after down");

        chat_session::ActiveModel {
            id: Set("s1".into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("dispatch".into()),
        }
        .insert(&db)
        .await
        .expect("insert session");
        // Written while the index is absent, so only the backfill can index them.
        for (id, role, kind, content) in [
            ("user", "user", "text", "alpha question"),
            ("reply", "assistant", "text", "alpha answer"),
            ("tool", "assistant", "tool", "alpha tool output"),
            ("system", "system", "system", "alpha model line"),
        ] {
            message::ActiveModel {
                id: Set(id.into()),
                session_id: Set("s1".into()),
                role: Set(role.into()),
                content: Set(content.into()),
                model_id: Set(None),
                created_at: Set(2),
                kind: Set(kind.into()),
                system_type: Set((kind == "system").then(|| "model_changed".to_owned())),
                ..Default::default()
            }
            .insert(&db)
            .await
            .expect("insert message");
        }

        Migrator::up(&db, None)
            .await
            .expect("reapply message search");
        let indexed = db
            .query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                "SELECT message_id FROM message_search ORDER BY message_id".to_owned(),
            ))
            .await
            .expect("list index");
        let ids: Vec<String> = indexed
            .iter()
            .map(|row| row.try_get("", "message_id").expect("message_id"))
            .collect();
        assert_eq!(ids, ["reply", "user"], "only user and assistant text is backfilled");
        assert_eq!(
            count_of(
                &db,
                "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'message_search_%'",
            )
            .await,
            3
        );

        message::ActiveModel {
            id: Set("later".into()),
            session_id: Set("s1".into()),
            role: Set("user".into()),
            content: Set("alpha later".into()),
            model_id: Set(None),
            created_at: Set(3),
            kind: Set("text".into()),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert after reapply");
        assert_eq!(
            count_of(
                &db,
                "SELECT COUNT(*) AS n FROM message_search WHERE message_id = 'later'",
            )
            .await,
            1,
            "the insert trigger is back"
        );

        Migrator::down(&db, Some(11))
            .await
            .expect("revert again");
        assert_eq!(count_of(&db, index_objects).await, 0, "index left after down");
        assert_eq!(
            count_of(&db, "SELECT COUNT(*) AS n FROM messages").await,
            5,
            "the messages stay"
        );
    }

    #[tokio::test]
    async fn benchmark_run_config_columns_read_null_on_old_runs_and_revert() {
        use sea_orm::EntityTrait;

        const COLUMNS: [&str; 6] = [
            "spec_type",
            "spec_draft_model",
            "spec_n_max",
            "spec_n_min",
            "spec_p_min",
            "config_recorded",
        ];
        let tmp = TempDb::new("migrate-benchmark-run-config");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        for column in COLUMNS {
            assert!(
                column_names(&db, "benchmark_runs").await.iter().any(|c| c == column),
                "{column} missing after up"
            );
        }

        // A run written before the configuration was saved has no value for the new columns.
        db.execute_raw(Statement::from_string(
            DatabaseBackend::Sqlite,
            "INSERT INTO benchmark_runs (id, suite_name, model_name, model_key, compute, mode, \
             warmup_runs, repetitions, status, started_at) VALUES ('old', 'Old', 'org/model', \
             'org/model', 'cpu', 'independent', 0, 1, 'completed', 1)"
                .to_owned(),
        ))
        .await
        .expect("insert old run");
        let old = crate::entities::benchmark_run::Entity::find_by_id("old")
            .one(&db)
            .await
            .expect("query")
            .expect("old run");
        assert_eq!(old.config_recorded, None);
        assert_eq!(old.spec_p_min, None);

        Migrator::down(&db, Some(9)).await.expect("revert");
        for column in COLUMNS {
            assert!(
                !column_names(&db, "benchmark_runs").await.iter().any(|c| c == column),
                "{column} left after down"
            );
        }
        Migrator::up(&db, None).await.expect("reapply");
        assert!(column_names(&db, "benchmark_runs").await.iter().any(|c| c == "spec_type"));
    }

    #[tokio::test]
    async fn ocr_hub_models_table_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-ocr-hub-models");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        let table =
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'ocr_hub_models'";
        assert_eq!(count_of(&db, table).await, 1);
        Migrator::down(&db, Some(7))
            .await
            .expect("revert ocr hub models");
        assert_eq!(count_of(&db, table).await, 0, "ocr_hub_models left after down");
        Migrator::up(&db, None)
            .await
            .expect("reapply ocr hub models");
        assert_eq!(count_of(&db, table).await, 1, "ocr_hub_models missing after up");
    }

    #[tokio::test]
    async fn image_hub_models_table_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-image-hub-models");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        let table =
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'image_hub_models'";
        assert_eq!(count_of(&db, table).await, 1);
        Migrator::down(&db, Some(6))
            .await
            .expect("revert image hub models");
        assert_eq!(count_of(&db, table).await, 0, "image_hub_models left after down");
        Migrator::up(&db, None)
            .await
            .expect("reapply image hub models");
        assert_eq!(count_of(&db, table).await, 1, "image_hub_models missing after up");
    }

    #[tokio::test]
    async fn speech_hub_models_table_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-speech-hub-models");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        let table =
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'speech_hub_models'";
        assert_eq!(count_of(&db, table).await, 1);
        Migrator::down(&db, Some(5))
            .await
            .expect("revert speech hub models");
        assert_eq!(count_of(&db, table).await, 0, "speech_hub_models left after down");
        Migrator::up(&db, None)
            .await
            .expect("reapply speech hub models");
        assert_eq!(count_of(&db, table).await, 1, "speech_hub_models missing after up");
    }

    #[tokio::test]
    async fn upscale_hub_models_table_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-upscale-hub-models");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        let table =
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'upscale_hub_models'";
        assert_eq!(count_of(&db, table).await, 1);
        Migrator::down(&db, Some(4))
            .await
            .expect("revert upscale hub models");
        assert_eq!(count_of(&db, table).await, 0, "upscale_hub_models left after down");
        Migrator::up(&db, None)
            .await
            .expect("reapply upscale hub models");
        assert_eq!(count_of(&db, table).await, 1, "upscale_hub_models missing after up");
    }

    #[tokio::test]
    async fn playground_downloads_table_reverts_and_reapplies() {
        let tmp = TempDb::new("migrate-playground-downloads");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        let table =
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'playground_downloads'";
        assert_eq!(count_of(&db, table).await, 1);
        Migrator::down(&db, Some(3))
            .await
            .expect("revert playground downloads");
        assert_eq!(count_of(&db, table).await, 0, "playground_downloads left after down");
        Migrator::up(&db, None)
            .await
            .expect("reapply playground downloads");
        assert_eq!(count_of(&db, table).await, 1, "playground_downloads missing after up");
    }

    #[tokio::test]
    async fn dispatch_task_limits_column_is_dropped_and_reverts() {
        let tmp = TempDb::new("migrate-dispatch-limits");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        assert!(!column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "limits"));

        // Reverting brings the column back with the zeros every task stored; reapplying drops it again.
        Migrator::down(&db, Some(2)).await.expect("revert limits drop");
        assert!(column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "limits"));
        Migrator::up(&db, None).await.expect("reapply limits drop");
        assert!(!column_names(&db, "dispatch_tasks").await.iter().any(|c| c == "limits"));
    }

    #[tokio::test]
    async fn legacy_model_settings_table_is_dropped_and_reverts() {
        use crate::entities::model_setting_value;

        let tmp = TempDb::new("migrate-drop-model-settings");
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        let table = "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'model_settings'";
        assert_eq!(count_of(&db, table).await, 0, "model_settings left after up");

        // The copied values stay where the settings migration put them.
        model_setting_value::ActiveModel {
            model_id: Set("org/model".into()),
            key: Set("temperature".into()),
            value: Set("0.2".into()),
            updated_at: Set(1),
        }
        .insert(&db)
        .await
        .expect("insert setting value");

        // Reverting recreates the empty table with its original columns; reapplying drops it again.
        Migrator::down(&db, Some(1))
            .await
            .expect("revert model_settings drop");
        assert_eq!(count_of(&db, table).await, 1, "model_settings missing after down");
        assert_eq!(
            column_names(&db, "model_settings").await,
            ["model_id", "settings", "updated_at"]
        );
        assert_eq!(
            count_of(&db, "SELECT COUNT(*) AS n FROM model_settings").await,
            0,
            "the recreated table is empty"
        );
        let kept = model_setting_value::Entity::find()
            .all(&db)
            .await
            .expect("query");
        assert_eq!(kept.len(), 1, "model_setting_values untouched by the down step");

        Migrator::up(&db, None)
            .await
            .expect("reapply model_settings drop");
        assert_eq!(count_of(&db, table).await, 0, "model_settings left after reapply");
        let kept = model_setting_value::Entity::find()
            .all(&db)
            .await
            .expect("query");
        assert_eq!(kept.len(), 1, "model_setting_values data changed by up");
        assert_eq!(kept[0].value, "0.2");
    }
}
