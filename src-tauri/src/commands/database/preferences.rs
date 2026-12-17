//! User preferences: key and value pairs, read and written as text.

use sea_orm::prelude::*;
use sea_orm::sea_query::OnConflict;
use sea_orm::{DatabaseConnection, Set};

use crate::entities::user_preference;

// ─── User Preferences ──────────────────────────────────────────────

#[tauri::command]
pub async fn get_preference(
    db: tauri::State<'_, DatabaseConnection>,
    key: String,
) -> Result<Option<String>, String> {
    read_preference(&db, &key).await
}

/// Read one preference value as stored (text). `None` when the key is absent.
pub async fn read_preference(db: &DatabaseConnection, key: &str) -> Result<Option<String>, String> {
    let result = user_preference::Entity::find_by_id(key)
        .one(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(result.map(|r| r.value))
}

#[tauri::command]
pub async fn set_preference(
    db: tauri::State<'_, DatabaseConnection>,
    key: String,
    value: String,
    pref_type: String,
) -> Result<(), String> {
    write_preference(&db, &key, &value, &pref_type).await
}

/// Store one preference value, replacing any earlier value for the key.
pub async fn write_preference(
    db: &DatabaseConnection,
    key: &str,
    value: &str,
    pref_type: &str,
) -> Result<(), String> {
    user_preference::Entity::insert(user_preference::ActiveModel {
        key: Set(key.to_owned()),
        value: Set(value.to_owned()),
        pref_type: Set(pref_type.to_owned()),
    })
    .on_conflict(
        OnConflict::column(user_preference::Column::Key)
            .update_columns([
                user_preference::Column::Value,
                user_preference::Column::PrefType,
            ])
            .to_owned(),
    )
    .exec(db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}
