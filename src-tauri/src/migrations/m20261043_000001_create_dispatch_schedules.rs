use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Dispatch schedules (see `commands/dispatch_schedules`): recurring Dispatch conversations. The
/// scheduler runs in the frontend; this table only stores them. `recurrence` is a JSON object text
/// stored as given, `skill_ids` a JSON array of skill id strings. Timestamps are Unix epoch milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(DispatchSchedules::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(DispatchSchedules::Id)
                            .string()
                            .not_null()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(DispatchSchedules::Name).text().not_null())
                    .col(ColumnDef::new(DispatchSchedules::Goal).text().not_null())
                    .col(
                        ColumnDef::new(DispatchSchedules::Recurrence)
                            .text()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(DispatchSchedules::SkillIds)
                            .text()
                            .not_null()
                            .default("[]"),
                    )
                    .col(ColumnDef::new(DispatchSchedules::ModelId).text().null())
                    .col(
                        ColumnDef::new(DispatchSchedules::Enabled)
                            .boolean()
                            .not_null()
                            .default(true),
                    )
                    .col(
                        ColumnDef::new(DispatchSchedules::NextRunAt)
                            .big_integer()
                            .null(),
                    )
                    .col(
                        ColumnDef::new(DispatchSchedules::LastRunAt)
                            .big_integer()
                            .null(),
                    )
                    .col(ColumnDef::new(DispatchSchedules::LastTaskId).text().null())
                    .col(ColumnDef::new(DispatchSchedules::LastOutcome).text().null())
                    .col(
                        ColumnDef::new(DispatchSchedules::CreatedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(DispatchSchedules::UpdatedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(DispatchSchedules::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum DispatchSchedules {
    Table,
    Id,
    Name,
    Goal,
    Recurrence,
    SkillIds,
    ModelId,
    Enabled,
    NextRunAt,
    LastRunAt,
    LastTaskId,
    LastOutcome,
    CreatedAt,
    UpdatedAt,
}
