use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

/// One Dispatch memory (see `commands/dispatch_memories`): a note about the user that Dispatch keeps.
/// `status` is `active` (sent with each task that uses memory) or `suggested` (waiting for review).
/// `source_task_id` is the task that suggested it, or null. Timestamps are Unix epoch milliseconds.
#[derive(DeriveEntityModel, Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
#[sea_orm(table_name = "dispatch_memories")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub content: String,
    pub status: String,
    pub source_task_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
