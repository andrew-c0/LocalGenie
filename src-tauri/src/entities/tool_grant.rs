use sea_orm::entity::prelude::*;

/// One "Allow for this conversation" grant (see `commands/tool_grants`). `target` is opaque text the
/// frontend computes, and is empty when the grant covers the whole tool. A grant is unique per session,
/// tool and target. Timestamps are Unix epoch milliseconds.
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "tool_grants")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub session_id: String,
    #[sea_orm(primary_key, auto_increment = false)]
    pub tool_name: String,
    #[sea_orm(primary_key, auto_increment = false)]
    pub target: String,
    pub created_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
