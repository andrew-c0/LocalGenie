use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Dispatch memory (see `commands/dispatch_memories`). `dispatch_memories` holds the notes the user keeps
/// for Dispatch; a row is `active` (sent with each task) or `suggested` (waiting for the user to review).
/// `dispatch_tasks.memory` is a JSON snapshot `["..."]` of the active memory when the task was created or
/// patched, so later edits do not change a running conversation. `use_memory` on tasks and schedules
/// records whether the conversation (or each scheduled run) uses memory; both default to on. Timestamps
/// are Unix epoch milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(DispatchMemories::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(DispatchMemories::Id)
                            .string()
                            .not_null()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(DispatchMemories::Content).text().not_null())
                    .col(ColumnDef::new(DispatchMemories::Status).text().not_null())
                    .col(ColumnDef::new(DispatchMemories::SourceTaskId).text().null())
                    .col(
                        ColumnDef::new(DispatchMemories::CreatedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(DispatchMemories::UpdatedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .add_column(
                        ColumnDef::new(DispatchTasks::Memory)
                            .text()
                            .not_null()
                            .default("[]"),
                    )
                    .to_owned(),
            )
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .add_column(
                        ColumnDef::new(DispatchTasks::UseMemory)
                            .boolean()
                            .not_null()
                            .default(true),
                    )
                    .to_owned(),
            )
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchSchedules::Table)
                    .add_column(
                        ColumnDef::new(DispatchSchedules::UseMemory)
                            .boolean()
                            .not_null()
                            .default(true),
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
                    .drop_column(DispatchSchedules::UseMemory)
                    .to_owned(),
            )
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .drop_column(DispatchTasks::UseMemory)
                    .to_owned(),
            )
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .drop_column(DispatchTasks::Memory)
                    .to_owned(),
            )
            .await?;
        manager
            .drop_table(Table::drop().table(DispatchMemories::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum DispatchMemories {
    Table,
    Id,
    Content,
    Status,
    SourceTaskId,
    CreatedAt,
    UpdatedAt,
}

#[derive(Iden)]
enum DispatchTasks {
    Table,
    Memory,
    UseMemory,
}

#[derive(Iden)]
enum DispatchSchedules {
    Table,
    UseMemory,
}
