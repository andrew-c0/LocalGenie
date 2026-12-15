use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Tool grants an "Allow for this conversation" choice made (see `commands/tool_grants`). A grant is a tool
/// name and a target: the target is an opaque text the frontend computes (a host, a folder) and is empty
/// when the grant covers the whole tool. Chats and Dispatch conversations share `chat_sessions`, so one table
/// serves both. A session's grants go with the session (`ON DELETE CASCADE`). `created_at` is Unix epoch
/// milliseconds.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(ToolGrants::Table)
                    .if_not_exists()
                    .col(ColumnDef::new(ToolGrants::SessionId).text().not_null())
                    .col(ColumnDef::new(ToolGrants::ToolName).text().not_null())
                    .col(
                        ColumnDef::new(ToolGrants::Target)
                            .text()
                            .not_null()
                            .default(""),
                    )
                    .col(
                        ColumnDef::new(ToolGrants::CreatedAt)
                            .big_integer()
                            .not_null(),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_tool_grants_session")
                            .from(ToolGrants::Table, ToolGrants::SessionId)
                            .to(ChatSessions::Table, ChatSessions::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("uq_tool_grants_session_tool_target")
                    .table(ToolGrants::Table)
                    .col(ToolGrants::SessionId)
                    .col(ToolGrants::ToolName)
                    .col(ToolGrants::Target)
                    .unique()
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(ToolGrants::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum ToolGrants {
    Table,
    SessionId,
    ToolName,
    Target,
    CreatedAt,
}

#[derive(Iden)]
enum ChatSessions {
    Table,
    Id,
}
