use sea_orm::entity::prelude::*;

/// A Hugging Face GGUF file the user added as a Playground text-to-image or image-to-image model (see
/// `commands/playground/image_hub`). `size_bytes` is the file size from the Hub and `added_at` is Unix
/// epoch milliseconds.
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "image_hub_models")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub repo: String,
    #[sea_orm(primary_key, auto_increment = false)]
    pub file_name: String,
    pub size_bytes: i64,
    pub family: String,
    pub added_at: i64,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
