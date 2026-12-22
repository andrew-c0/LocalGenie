//! Plain notifications (title and body, no buttons). On the Store channel they are shown under the
//! package's app user model id, which Windows registers for the packaged app. The notification plugin
//! builds its id from the bundle identifier (`com.localgenie.app`) for an installed exe, and that id is
//! not registered for a package, so the plugin's toasts were not shown for the Store build. The direct
//! build keeps the plugin, as before. Approval toasts with buttons are in `approval_toast.rs`.

use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

use crate::commands::distribution;

/// Show a plain notification. The caller decides whether it should show (the window state, for
/// example); this function does not look at the window, so it also works while the window is hidden.
pub fn show_notice(app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
    match store_app_id() {
        Some(app_id) => show_store_toast(app, &app_id, title, body),
        None => show_plugin_notice(app, title, body),
    }
}

/// Show a notification for the frontend (the app update and runtime update notices). Unlike
/// `notify_if_hidden` it always shows, because the frontend has already decided the notice is wanted.
#[tauri::command]
pub fn notification_show(title: String, body: String, app: AppHandle) -> Result<(), String> {
    show_notice(
        &app,
        &crate::tray::notice_title(&title),
        &crate::tray::notice_body(&body),
    )
}

/// The app user model id that Store notifications are shown under. `None` on the direct channel, or
/// when the package id is not available; the caller then uses the plugin.
pub(crate) fn store_app_id() -> Option<String> {
    app_id_for_channel(distribution::is_store(), distribution::package_app_user_model_id)
}

/// The package id on the Store channel, `None` otherwise. The id is only asked for on the Store
/// channel.
fn app_id_for_channel(
    is_store: bool,
    package_id: impl FnOnce() -> Option<String>,
) -> Option<String> {
    if is_store {
        package_id()
    } else {
        None
    }
}

/// Windows Store build: a toast under the package's app user model id.
#[cfg(windows)]
fn show_store_toast(_app: &AppHandle, app_id: &str, title: &str, body: &str) -> Result<(), String> {
    use tauri_winrt_notification::Toast;

    Toast::new(app_id)
        .title(title)
        .text1(body)
        .show()
        .map_err(|e| format!("Could not show the notification: {e}"))
}

/// Other platforms have no package id, so the plugin is always used.
#[cfg(not(windows))]
fn show_store_toast(app: &AppHandle, _app_id: &str, title: &str, body: &str) -> Result<(), String> {
    show_plugin_notice(app, title, body)
}

/// The notification plugin, used by the direct build.
fn show_plugin_notice(app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| format!("Could not show the notification: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_direct_channel_never_asks_for_a_package_id() {
        let mut asked = false;
        let id = app_id_for_channel(false, || {
            asked = true;
            Some("AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0!App".to_string())
        });
        assert_eq!(id, None);
        assert!(!asked);
    }

    #[test]
    fn the_store_channel_uses_the_package_id_when_there_is_one() {
        let id = app_id_for_channel(true, || {
            Some("AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0!App".to_string())
        });
        assert_eq!(
            id.as_deref(),
            Some("AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0!App")
        );
    }

    #[test]
    fn the_store_channel_falls_back_to_the_plugin_without_a_package_id() {
        assert_eq!(app_id_for_channel(true, || None), None);
    }
}
