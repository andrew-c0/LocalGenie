//! Approval toast for a Dispatch tool-approval question. On Windows it has Approve and Deny
//! buttons; a click is sent back to the frontend as the `approval-toast-action` event.
//! Elsewhere it is a plain notification without buttons.

use tauri::{AppHandle, Manager};

use crate::commands::distribution;
use crate::tray::{notice_body, notice_title, should_show_approval_toast, MAIN_WINDOW_LABEL};

#[cfg(windows)]
use crate::tray::show_main_window;
#[cfg(windows)]
use tauri::Emitter;
#[cfg(not(windows))]
use tauri_plugin_notification::NotificationExt;

/// Event the frontend listens for. Payload: `{ "requestId": string, "action": "allow" | "deny" }`.
#[cfg(windows)]
const APPROVAL_TOAST_ACTION_EVENT: &str = "approval-toast-action";
#[cfg(windows)]
const APPROVE_BUTTON_LABEL: &str = "Approve";
#[cfg(windows)]
const DENY_BUTTON_LABEL: &str = "Deny";

/// The choice behind an Approve or Deny button.
#[cfg(windows)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
enum ApprovalChoice {
    Allow,
    Deny,
}

#[cfg(windows)]
impl ApprovalChoice {
    /// The button argument the toast reports back when this button is clicked.
    fn action(self) -> &'static str {
        match self {
            ApprovalChoice::Allow => "allow",
            ApprovalChoice::Deny => "deny",
        }
    }

    /// The choice for a button argument. A body click has no argument, so it gives `None`.
    fn from_action(action: Option<&str>) -> Option<Self> {
        match action? {
            "allow" => Some(ApprovalChoice::Allow),
            "deny" => Some(ApprovalChoice::Deny),
            _ => None,
        }
    }
}

/// Payload of the `approval-toast-action` event.
#[cfg(windows)]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ApprovalToastActionPayload<'a> {
    request_id: &'a str,
    action: ApprovalChoice,
}

/// Shows an approval toast when the main window is hidden, minimized or not focused.
/// Returns `true` when a toast was shown, `false` when the user is looking at the window.
/// A missing main window counts as hidden.
#[tauri::command]
pub fn approval_toast_show(
    request_id: String,
    title: String,
    body: String,
    app: AppHandle,
) -> Result<bool, String> {
    if !approval_toast_wanted(&app)? {
        return Ok(false);
    }
    show_toast(&app, request_id, notice_title(&title), notice_body(&body))?;
    Ok(true)
}

/// Reads the main window state and applies the approval toast rule.
fn approval_toast_wanted(app: &AppHandle) -> Result<bool, String> {
    let (visible, minimized, focused) = match app.get_webview_window(MAIN_WINDOW_LABEL) {
        Some(window) => (
            window
                .is_visible()
                .map_err(|e| format!("Could not read the window visibility: {e}"))?,
            window
                .is_minimized()
                .map_err(|e| format!("Could not read the window state: {e}"))?,
            window
                .is_focused()
                .map_err(|e| format!("Could not read the window focus: {e}"))?,
        ),
        None => (false, false, false),
    };
    Ok(should_show_approval_toast(visible, minimized, focused))
}

/// Windows: a toast with Approve and Deny buttons. The button clicks carry `request_id` in the
/// callback, so the toast action only needs the button argument.
#[cfg(windows)]
fn show_toast(
    app: &AppHandle,
    request_id: String,
    title: String,
    body: String,
) -> Result<(), String> {
    use tauri_winrt_notification::Toast;

    let click_app = app.clone();
    Toast::new(&toast_app_id(app))
        .title(&title)
        .text1(&body)
        .add_button(APPROVE_BUTTON_LABEL, ApprovalChoice::Allow.action())
        .add_button(DENY_BUTTON_LABEL, ApprovalChoice::Deny.action())
        .on_activated(move |action| {
            on_toast_activated(&click_app, &request_id, action.as_deref());
            Ok(())
        })
        .show()
        .map_err(|e| format!("Could not show the approval notification: {e}"))
}

/// Other platforms: the plain notification, no buttons.
#[cfg(not(windows))]
fn show_toast(
    app: &AppHandle,
    _request_id: String,
    title: String,
    body: String,
) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| format!("Could not show the notification: {e}"))
}

/// The app id the toast is shown under. The Store build uses its package's app user model id (the
/// id the packaged app registers under), and falls back to the bundle identifier when that is not
/// available. A dev build uses the PowerShell app id, because an unregistered app id may not show a
/// toast. The buttons' click-back is only dependable in an installed build.
#[cfg(windows)]
fn toast_app_id(app: &AppHandle) -> String {
    if distribution::is_store() {
        if let Some(package_id) = distribution::package_app_user_model_id() {
            return package_id;
        }
    }
    if cfg!(debug_assertions) {
        tauri_winrt_notification::Toast::POWERSHELL_APP_ID.to_string()
    } else {
        app.config().identifier.clone()
    }
}

/// Runs on the toast's COM callback thread, so it does not wait: an emit does not block, and the
/// window work is handed to the main thread. Errors are logged, never panicked on.
#[cfg(windows)]
fn on_toast_activated(app: &AppHandle, request_id: &str, action: Option<&str>) {
    match ApprovalChoice::from_action(action) {
        Some(choice) => {
            let payload = ApprovalToastActionPayload {
                request_id,
                action: choice,
            };
            if let Err(e) = app.emit(APPROVAL_TOAST_ACTION_EVENT, payload) {
                eprintln!("[approval_toast] could not send {APPROVAL_TOAST_ACTION_EVENT}: {e}");
            }
        }
        None => {
            let window_app = app.clone();
            if let Err(e) = app.run_on_main_thread(move || show_main_window(&window_app)) {
                eprintln!("[approval_toast] could not restore the main window: {e}");
            }
        }
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn button_arguments_map_to_choices() {
        assert_eq!(
            ApprovalChoice::from_action(Some("allow")),
            Some(ApprovalChoice::Allow)
        );
        assert_eq!(
            ApprovalChoice::from_action(Some("deny")),
            Some(ApprovalChoice::Deny)
        );
    }

    #[test]
    fn body_click_and_unknown_arguments_map_to_no_choice() {
        assert_eq!(ApprovalChoice::from_action(None), None);
        assert_eq!(ApprovalChoice::from_action(Some("")), None);
        assert_eq!(ApprovalChoice::from_action(Some("ALLOW")), None);
    }

    #[test]
    fn choice_action_round_trips_through_the_button_argument() {
        for choice in [ApprovalChoice::Allow, ApprovalChoice::Deny] {
            assert_eq!(
                ApprovalChoice::from_action(Some(choice.action())),
                Some(choice)
            );
        }
    }

    #[test]
    fn payload_serializes_with_camel_case_and_lowercase_action() {
        let payload = ApprovalToastActionPayload {
            request_id: "req-1",
            action: ApprovalChoice::Deny,
        };
        let json = serde_json::to_value(&payload).expect("payload serializes");
        assert_eq!(
            json,
            serde_json::json!({ "requestId": "req-1", "action": "deny" })
        );
    }
}
