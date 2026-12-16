use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Hugging Face repos the user added as Playground OCR models (see `commands/playground/ocr_hub`). A row
/// keeps the model listed, and runnable, across restarts. `added_at` is Unix epoch milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(OcrHubModels::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(OcrHubModels::Repo)
                            .text()
                            .not_null()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(OcrHubModels::AddedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(OcrHubModels::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum OcrHubModels {
    Table,
    Repo,
    AddedAt,
}
