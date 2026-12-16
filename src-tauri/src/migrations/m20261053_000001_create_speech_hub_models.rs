use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Release assets of the sherpa-onnx `asr-models` release the user added as Playground speech to text
/// models (see `commands/playground/speech_hub`). A row keeps the model listed, and runnable, across
/// restarts. One row per asset name. `size_bytes` is the asset size from GitHub; `added_at` is Unix
/// epoch milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(SpeechHubModels::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(SpeechHubModels::AssetName)
                            .text()
                            .not_null()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(SpeechHubModels::SizeBytes)
                            .big_integer()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(SpeechHubModels::AddedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(SpeechHubModels::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum SpeechHubModels {
    Table,
    AssetName,
    SizeBytes,
    AddedAt,
}
