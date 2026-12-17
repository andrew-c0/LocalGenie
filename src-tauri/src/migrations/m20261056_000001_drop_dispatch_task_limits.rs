use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Removes `dispatch_tasks.limits`. Every task stored zeros (no limit), and nothing read them, so the column
/// and its JSON go. The column was NOT NULL without a default, so an insert that omits it would fail; the
/// application no longer writes it. On the way down the column comes back with the zeros every task had.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .drop_column(DispatchTasks::Limits)
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .add_column(
                        ColumnDef::new(DispatchTasks::Limits)
                            .text()
                            .not_null()
                            .default("{\"maxSteps\":0,\"maxMinutes\":0}"),
                    )
                    .to_owned(),
            )
            .await
    }
}

#[derive(Iden)]
enum DispatchTasks {
    Table,
    Limits,
}
