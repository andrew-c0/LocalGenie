use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// GGUF upscaler files the user added from the Hugging Face repo of the Playground upscalers (see
/// `commands/playground/upscale_hub`). A row keeps the upscaler listed, and runnable, across restarts.
/// One row per file name. `size_bytes` is the file size from the Hub; `added_at` is Unix epoch
/// milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(UpscaleHubModels::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(UpscaleHubModels::FileName)
                            .text()
                            .not_null()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(UpscaleHubModels::SizeBytes)
                            .big_integer()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(UpscaleHubModels::AddedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(UpscaleHubModels::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum UpscaleHubModels {
    Table,
    FileName,
    SizeBytes,
    AddedAt,
}
