use sea_orm::entity::prelude::*;

/// A GGUF upscaler the user added from the Playground upscaler repo (see `commands/playground/upscale_hub`).
/// `size_bytes` is the file size from the Hub and `added_at` is Unix epoch milliseconds.
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "upscale_hub_models")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub file_name: String,
    pub size_bytes: i64,
    pub added_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
