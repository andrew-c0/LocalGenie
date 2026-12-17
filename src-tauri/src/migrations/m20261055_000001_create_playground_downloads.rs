use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Playground model downloads that finished (image, speech, audio and upscale models), for the
/// Overview's recent activity. One row per kind and model id; `downloaded_at` is Unix epoch
/// milliseconds and moves forward on each re-download. Rows are removed when the model is deleted.
/// Earlier downloads are not backfilled.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(PlaygroundDownloads::Table)
                    .col(
                        ColumnDef::new(PlaygroundDownloads::Kind)
                            .string()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(PlaygroundDownloads::ModelId)
                            .string()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(PlaygroundDownloads::Name)
                            .string()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(PlaygroundDownloads::DownloadedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .primary_key(
                        Index::create()
                            .col(PlaygroundDownloads::Kind)
                            .col(PlaygroundDownloads::ModelId),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(PlaygroundDownloads::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum PlaygroundDownloads {
    Table,
    Kind,
    ModelId,
    Name,
    DownloadedAt,
}
