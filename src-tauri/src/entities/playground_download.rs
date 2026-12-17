use sea_orm::entity::prelude::*;

/// A Playground model download that finished (see `commands/playground/download_history`). `kind` is
/// the download kind's key (`image`, `stt`, `tts`, `audio` or `upscale`). `downloaded_at` is Unix epoch
/// milliseconds and moves forward on each re-download.
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "playground_downloads")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub kind: String,
    #[sea_orm(primary_key, auto_increment = false)]
    pub model_id: String,
    pub name: String,
    pub downloaded_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
