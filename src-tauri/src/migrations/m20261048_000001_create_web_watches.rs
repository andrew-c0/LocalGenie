use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Page versions for the scheduled `web_fetch` watch (see `commands/tools/web/watch_store`). One row per
/// schedule (`scope`, the schedule id) and address (`url`). `baseline_*` is the page as the previous run read
/// it, and is null until a second run; `current_*` is the latest read, in run `current_run`. The texts are the
/// page's normalised lines joined by newlines. Timestamps are Unix epoch milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(WebWatches::Table)
                    .if_not_exists()
                    .col(ColumnDef::new(WebWatches::Scope).string().not_null())
                    .col(ColumnDef::new(WebWatches::Url).text().not_null())
                    .col(ColumnDef::new(WebWatches::BaselineText).text().null())
                    .col(ColumnDef::new(WebWatches::BaselineAt).big_integer().null())
                    .col(ColumnDef::new(WebWatches::CurrentText).text().not_null())
                    .col(ColumnDef::new(WebWatches::CurrentRun).text().not_null())
                    .col(
                        ColumnDef::new(WebWatches::CurrentAt)
                            .big_integer()
                            .not_null(),
                    )
                    .primary_key(Index::create().col(WebWatches::Scope).col(WebWatches::Url))
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(WebWatches::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum WebWatches {
    Table,
    Scope,
    Url,
    BaselineText,
    BaselineAt,
    CurrentText,
    CurrentRun,
    CurrentAt,
}
