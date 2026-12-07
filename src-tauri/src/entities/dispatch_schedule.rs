use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

/// One Dispatch schedule (see `commands/dispatch_schedules`): a recurring Dispatch conversation. The
/// frontend runs the schedule; this row only stores it. Timestamps are Unix epoch milliseconds.
#[derive(DeriveEntityModel, Serialize, Deserialize, Debug, Clone)]
#[sea_orm(table_name = "dispatch_schedules")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub name: String,
    pub goal: String,
    /// JSON object text, stored as the frontend sent it.
    pub recurrence: String,
    /// JSON array of skill id strings.
    pub skill_ids: String,
    pub model_id: Option<String>,
    pub enabled: bool,
    /// Every run continues the schedule's first conversation instead of starting a new one.
    pub same_conversation: bool,
    /// Runs read the earlier runs of the conversation. Only true when `same_conversation` is true.
    pub use_history: bool,
    /// Each run's conversation uses the Dispatch memory.
    pub use_memory: bool,
    pub next_run_at: Option<i64>,
    pub last_run_at: Option<i64>,
    pub last_task_id: Option<String>,
    pub last_outcome: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
