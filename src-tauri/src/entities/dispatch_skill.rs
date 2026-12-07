use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

/// One Dispatch skill (see `commands/dispatch_skills`): user-written text the app puts in a Dispatch
/// prompt. Timestamps are Unix epoch milliseconds.
#[derive(DeriveEntityModel, Serialize, Deserialize, Debug, Clone)]
#[sea_orm(table_name = "dispatch_skills")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub name: String,
    pub description: String,
    pub body: String,
    pub enabled: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
