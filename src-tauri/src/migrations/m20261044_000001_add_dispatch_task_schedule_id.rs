use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Which schedule started a Dispatch conversation (see `commands/dispatch` and `commands/dispatch_schedules`).
/// `dispatch_tasks.schedule_id` is null for a conversation started by hand. A schedule's `last_task_id` names
/// the conversation it started, so existing conversations are linked from that column. Deleting a schedule
/// leaves the id in place, so the conversation stays a scheduled one.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .add_column(ColumnDef::new(DispatchTasks::ScheduleId).text().null())
                    .to_owned(),
            )
            .await?;

        manager
            .get_connection()
            .execute_unprepared(
                "UPDATE dispatch_tasks SET schedule_id = (SELECT id FROM dispatch_schedules \
                 WHERE last_task_id = dispatch_tasks.id) \
                 WHERE EXISTS (SELECT 1 FROM dispatch_schedules WHERE last_task_id = dispatch_tasks.id)",
            )
            .await?;
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .drop_column(DispatchTasks::ScheduleId)
                    .to_owned(),
            )
            .await
    }
}

#[derive(Iden)]
enum DispatchTasks {
    Table,
    ScheduleId,
}
