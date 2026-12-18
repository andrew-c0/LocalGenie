use sea_orm::{ConnectionTrait, DatabaseBackend, Statement};
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Views or triggers (other than the table's own) whose SQL names `model_settings`. The table is
/// the old one-JSON-row-per-model store; nothing reads it, but a dependent object would break on drop.
const DEPENDENTS_SQL: &str = "SELECT name FROM sqlite_master \
    WHERE type IN ('view', 'trigger') \
      AND name <> 'model_settings' AND tbl_name <> 'model_settings' \
      AND sql LIKE '%model_settings%'";

/// Drops the legacy `model_settings` table. Its rows were copied into `model_setting_values` by
/// `m20261023_000001_model_setting_values`, which always runs before this one, so nothing is lost
/// here. The down step recreates the empty table with its original columns so the chain can be
/// reverted; the copied rows stay in `model_setting_values`.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        let dependents = db
            .query_all_raw(Statement::from_string(
                DatabaseBackend::Sqlite,
                DEPENDENTS_SQL.to_owned(),
            ))
            .await?;
        if !dependents.is_empty() {
            let names = dependents
                .iter()
                .filter_map(|row| row.try_get::<String>("", "name").ok())
                .collect::<Vec<_>>()
                .join(", ");
            return Err(DbErr::Custom(format!(
                "model_settings is still referenced by a view or trigger: {names}"
            )));
        }

        manager
            .drop_table(
                Table::drop()
                    .table(ModelSettings::Table)
                    .if_exists()
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(ModelSettings::Table)
                    .col(
                        ColumnDef::new(ModelSettings::ModelId)
                            .string()
                            .not_null()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(ModelSettings::Settings).string().not_null())
                    .col(
                        ColumnDef::new(ModelSettings::UpdatedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }
}

#[derive(Iden)]
enum ModelSettings {
    Table,
    ModelId,
    Settings,
    UpdatedAt,
}
