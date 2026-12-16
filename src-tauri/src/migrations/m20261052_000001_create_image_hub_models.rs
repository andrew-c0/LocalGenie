use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Hugging Face GGUF files the user added as Playground text-to-image or image-to-image models (see
/// `commands/playground/image_hub`). A row keeps the model listed, and runnable, across restarts. One
/// row per repo and file name. `size_bytes` is the file size from the Hub; `added_at` is Unix epoch
/// milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(ImageHubModels::Table)
                    .if_not_exists()
                    .col(ColumnDef::new(ImageHubModels::Repo).text().not_null())
                    .col(ColumnDef::new(ImageHubModels::FileName).text().not_null())
                    .col(
                        ColumnDef::new(ImageHubModels::SizeBytes)
                            .big_integer()
                            .not_null(),
                    )
                    .col(ColumnDef::new(ImageHubModels::Family).text().not_null())
                    .col(
                        ColumnDef::new(ImageHubModels::AddedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .primary_key(
                        Index::create()
                            .col(ImageHubModels::Repo)
                            .col(ImageHubModels::FileName),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(ImageHubModels::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum ImageHubModels {
    Table,
    Repo,
    FileName,
    SizeBytes,
    Family,
    AddedAt,
}
