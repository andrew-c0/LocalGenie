//! The tool server: a second `geniex serve` for tool jobs (OCR). It listens on its own port beside the main
//! server, so the chat model stays loaded. The app starts it for a tool job and stops it on request and at exit.
//! The main server's commands never touch it, and it never uses the main server's port.

use std::sync::Mutex;

use sea_orm::DatabaseConnection;
use tauri::{AppHandle, Manager, State};

use super::port_owners;
use super::server::{self, ServeTrack};
use super::AppState;

/// Event sent when the tool server exits without a stop from the app.
const TOOL_STOPPED_EVENT: &str = "tool-server-stopped";

/// Where the tool server's pid is tracked and how its unasked exit is reported.
const TOOL_TRACK: ServeTrack = ServeTrack {
    slot: tool_slot,
    stopped_event: TOOL_STOPPED_EVENT,
};

fn tool_slot(state: &AppState) -> &Mutex<Option<u32>> {
    &state.tool_server_process
}

const SERVER_STATE_UNAVAILABLE: &str = "server state is unavailable";

/// Start the tool server on `port`. Does nothing when this app's tool server already runs there. Errors when `port`
/// is the main server's port or another program holds it. A geniex.exe that answers on the port and is not tracked
/// by this app is an orphan from an earlier run: it is stopped, and the tool server starts in its place.
#[tauri::command]
pub async fn tool_server_start(
    app: AppHandle,
    state: State<'_, AppState>,
    port: u16,
) -> Result<(), String> {
    let db = app.state::<DatabaseConnection>();
    let main_port = server::saved_main_port(&db).await?;
    check_distinct_from_main(port, main_port)?;
    if is_tracked_on(&state, port)? {
        return Ok(());
    }

    // A tool server on another port is replaced, so its process is not left behind.
    stop_tracked(&state).await?;
    free_port(&state, port).await?;

    let opts = server::saved_server_options(&db, port).await?;
    let child = server::spawn_serve(&server::serve_args(port, &opts))?;
    server::track_child(&app, child, TOOL_TRACK)?;
    set_tracked_port(&state, port)?;

    if server::wait_until_answering(&state.http_client, port).await {
        return Ok(());
    }
    // Nothing answered in time: stop the server this start began, so no half-started process stays.
    let _ = stop_tracked(&state).await;
    Err(format!(
        "The OCR server did not answer on port {port}. Check the server logs."
    ))
}

/// Stop the tool server this app started and wait for its port to free. No-op when none runs.
#[tauri::command]
pub async fn tool_server_stop(state: State<'_, AppState>) -> Result<(), String> {
    stop_tracked(&state).await
}

/// True when this app's tool server is running on `port`.
fn is_tracked_on(state: &AppState, port: u16) -> Result<bool, String> {
    let pid = read_slot(&state.tool_server_process)?;
    let tracked_port = read_slot(&state.tool_server_port)?;
    Ok(pid.is_some() && tracked_port == Some(port))
}

/// Kill the tool server this app started and wait for its port to free. Its pid and port leave the state first,
/// so the exit watcher does not report the stop as an unexpected exit. No-op when none is tracked.
pub(super) async fn stop_tracked(state: &AppState) -> Result<(), String> {
    let port = take_slot(&state.tool_server_port)?;
    let Some(pid) = take_slot(&state.tool_server_process)? else {
        return Ok(());
    };
    server::kill_process(pid).await;
    if let Some(port) = port {
        server::wait_for_port_free(port, &[pid]).await?;
    }
    Ok(())
}

/// Kill the tool server at app exit. Sync, for the window-destroy and exit handlers.
pub(super) fn kill_tracked_sync(state: &AppState) {
    let pid = take_slot(&state.tool_server_process).ok().flatten();
    let _ = take_slot(&state.tool_server_port);
    if let Some(pid) = pid {
        server::kill_process_sync(pid);
    }
}

/// Make `port` free for the tool server. A geniex.exe that answers `/status` there and is not tracked is an orphan
/// from an earlier run, so it is stopped. Anything else on the port is an error.
async fn free_port(state: &AppState, port: u16) -> Result<(), String> {
    let answers = server::fetch_loaded_models(&state.http_client, &server::local_base_url(port))
        .await
        .is_ok();
    if !answers && listeners(port).await?.is_empty() {
        return Ok(());
    }
    let stopped = if answers {
        server::stop_external_geniex(port, None).await?
    } else {
        0
    };
    let busy = listeners(port).await?;
    if busy.is_empty() && (!answers || stopped > 0) {
        Ok(())
    } else {
        Err(in_use_message(port))
    }
}

/// Pids listening on `port`, from the process table (Windows; empty elsewhere).
async fn listeners(port: u16) -> Result<Vec<u32>, String> {
    server::run_blocking(move || port_owners::listening_pids(port)).await
}

fn set_tracked_port(state: &AppState, port: u16) -> Result<(), String> {
    let mut tracked = state
        .tool_server_port
        .lock()
        .map_err(|_| SERVER_STATE_UNAVAILABLE.to_string())?;
    *tracked = Some(port);
    Ok(())
}

fn read_slot<T: Copy>(slot: &Mutex<T>) -> Result<T, String> {
    slot.lock()
        .map(|guard| *guard)
        .map_err(|_| SERVER_STATE_UNAVAILABLE.to_string())
}

fn take_slot<T>(slot: &Mutex<Option<T>>) -> Result<Option<T>, String> {
    slot.lock()
        .map(|mut guard| guard.take())
        .map_err(|_| SERVER_STATE_UNAVAILABLE.to_string())
}

/// Error when the tool server would use the main server's port. `main_port` is the saved main port (or the default).
pub(super) fn check_distinct_from_main(port: u16, main_port: u16) -> Result<(), String> {
    if port == main_port {
        Err(format!(
            "The OCR server port must differ from the main server port ({port})."
        ))
    } else {
        Ok(())
    }
}

/// The error when another program holds the tool server's port.
pub(super) fn in_use_message(port: u16) -> String {
    format!(
        "Port {port} is already in use. Change the OCR server port in Settings > Application & Runtime > Server."
    )
}

#[cfg(test)]
mod tests {
    use super::{check_distinct_from_main, in_use_message};

    #[test]
    fn tool_port_equal_to_main_port_is_refused() {
        assert_eq!(
            check_distinct_from_main(18181, 18181).unwrap_err(),
            "The OCR server port must differ from the main server port (18181)."
        );
    }

    #[test]
    fn tool_port_other_than_main_port_is_allowed() {
        assert!(check_distinct_from_main(18182, 18181).is_ok());
    }

    #[test]
    fn in_use_message_names_the_port_and_the_setting() {
        assert_eq!(
            in_use_message(18182),
            "Port 18182 is already in use. Change the OCR server port in Settings > Application & Runtime > Server."
        );
    }
}
