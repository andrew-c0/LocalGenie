use sea_orm::entity::prelude::*;

/// The page versions of a scheduled `web_fetch` watch (see `commands/tools/web/watch_store`): one row per
/// schedule (`scope`, the schedule id) and address (`url`). `baseline_*` is the page as the previous run read
/// it, null until a second run. `current_*` is the latest read and the run it belongs to. The texts are the
/// page's normalised lines joined by newlines. Timestamps are Unix epoch milliseconds.
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "web_watches")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub scope: String,
    #[sea_orm(primary_key, auto_increment = false)]
    pub url: String,
    pub baseline_text: Option<String>,
    pub baseline_at: Option<i64>,
    pub current_text: String,
    pub current_run: String,
    pub current_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
