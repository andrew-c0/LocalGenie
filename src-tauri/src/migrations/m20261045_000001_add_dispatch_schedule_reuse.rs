use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Schedule reuse (see `commands/dispatch_schedules`). `same_conversation` makes every run continue the
/// schedule's first conversation; `use_history` lets a run read the earlier runs. Both start false, so
/// existing schedules keep starting a fresh conversation each run.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchSchedules::Table)
                    .add_column(
                        ColumnDef::new(DispatchSchedules::SameConversation)
                            .boolean()
                            .not_null()
                            .default(false),
                    )
                    .to_owned(),
            )
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchSchedules::Table)
                    .add_column(
                        ColumnDef::new(DispatchSchedules::UseHistory)
                            .boolean()
                            .not_null()
                            .default(false),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchSchedules::Table)
                    .drop_column(DispatchSchedules::SameConversation)
                    .to_owned(),
            )
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchSchedules::Table)
                    .drop_column(DispatchSchedules::UseHistory)
                    .to_owned(),
            )
            .await
    }
}

#[derive(Iden)]
enum DispatchSchedules {
    Table,
    SameConversation,
    UseHistory,
}
