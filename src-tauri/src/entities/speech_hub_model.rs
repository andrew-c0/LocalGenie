use sea_orm::entity::prelude::*;

/// A sherpa-onnx release asset the user added as a Playground speech to text model (see
/// `commands/playground/speech_hub`). `size_bytes` is the asset size from GitHub and `added_at` is Unix
/// epoch milliseconds.
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "speech_hub_models")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub asset_name: String,
    pub size_bytes: i64,
    pub added_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
