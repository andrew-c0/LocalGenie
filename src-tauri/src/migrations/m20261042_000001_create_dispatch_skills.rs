use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Dispatch skills (see `commands/dispatch_skills`). A skill is user-written text the app injects into a
/// Dispatch prompt; the model never reads this table. `dispatch_tasks.skills` is a JSON snapshot
/// `[{"name","body"}]` of the skills attached when the conversation was created, so later edits and
/// deletes do not change a running conversation. Timestamps are Unix epoch milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(DispatchSkills::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(DispatchSkills::Id)
                            .string()
                            .not_null()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(DispatchSkills::Name).text().not_null())
                    .col(
                        ColumnDef::new(DispatchSkills::Description)
                            .text()
                            .not_null()
                            .default(""),
                    )
                    .col(ColumnDef::new(DispatchSkills::Body).text().not_null())
                    .col(
                        ColumnDef::new(DispatchSkills::Enabled)
                            .boolean()
                            .not_null()
                            .default(true),
                    )
                    .col(
                        ColumnDef::new(DispatchSkills::CreatedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(DispatchSkills::UpdatedAt)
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
                        ColumnDef::new(DispatchTasks::Skills)
                            .text()
                            .not_null()
                            .default("[]"),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(DispatchTasks::Table)
                    .drop_column(DispatchTasks::Skills)
                    .to_owned(),
            )
            .await?;
        manager
            .drop_table(Table::drop().table(DispatchSkills::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum DispatchSkills {
    Table,
    Id,
    Name,
    Description,
    Body,
    Enabled,
    CreatedAt,
    UpdatedAt,
}

#[derive(Iden)]
enum DispatchTasks {
    Table,
    Skills,
}
