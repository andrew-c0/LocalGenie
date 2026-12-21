//! Start with Windows for the Microsoft Store package: the MSIX StartupTask `LocalGenieStartup`
//! (declared in `gen/windows/bundle.config.json`). The direct installer keeps the autostart plugin
//! (`background.rs`). Every command here refuses to act unless the channel is `store`: the direct
//! build and any WinRT failure answer `unavailable`, and nothing panics.

use tauri::async_runtime::spawn_blocking;

use super::distribution;

/// The StartupTask id, as declared in `gen/windows/bundle.config.json`.
const STARTUP_TASK_ID: &str = "LocalGenieStartup";
/// Reply when the task cannot be read or changed: a direct build, no package, or a WinRT failure.
const UNAVAILABLE: &str = "unavailable";

/// The `StartupTaskState` values of WinRT (`Windows.ApplicationModel.StartupTaskState`).
const STATE_DISABLED: i32 = 0;
const STATE_DISABLED_BY_USER: i32 = 1;
const STATE_ENABLED: i32 = 2;
const STATE_DISABLED_BY_POLICY: i32 = 3;
const STATE_ENABLED_BY_POLICY: i32 = 4;

/// The reply word for a raw `StartupTaskState`. Unknown values are `unavailable`, never a guess.
pub fn state_label(raw: i32) -> &'static str {
    match raw {
        STATE_DISABLED => "disabled",
        STATE_DISABLED_BY_USER => "disabled_by_user",
        STATE_ENABLED => "enabled",
        STATE_DISABLED_BY_POLICY => "disabled_by_policy",
        STATE_ENABLED_BY_POLICY => "enabled_by_policy",
        _ => UNAVAILABLE,
    }
}

/// The reply word for the result of one WinRT call: `None` (a failure) is `unavailable`.
pub fn reply_label(raw: Option<i32>) -> &'static str {
    raw.map_or(UNAVAILABLE, state_label)
}

/// Current state of the Start with Windows task, for the Settings toggle.
#[tauri::command]
pub async fn startup_task_state() -> Result<String, String> {
    Ok(run_store_only(read_raw_state).await.to_string())
}

/// Turn the Start with Windows task on or off. Returns the state after the change. Turning it on
/// asks Windows (the user may refuse, or a policy may block it); the reply says what happened.
#[tauri::command]
pub async fn startup_task_set(enabled: bool) -> Result<String, String> {
    let op = move || set_raw_state(enabled);
    Ok(run_store_only(op).await.to_string())
}

/// Runs a WinRT step on a blocking thread when this is the Store package. Any other channel, a
/// failed step or a panicked thread gives `unavailable`.
async fn run_store_only(step: impl FnOnce() -> Option<i32> + Send + 'static) -> &'static str {
    if !distribution::is_store() {
        return UNAVAILABLE;
    }
    spawn_blocking(move || reply_label(step()))
        .await
        .unwrap_or(UNAVAILABLE)
}

#[cfg(windows)]
mod winrt {
    use std::cell::Cell;
    use std::future::Future;
    use std::sync::Arc;
    use std::task::{Context, Poll, Wake, Waker};

    use windows_062::core::{Result as WinResult, HSTRING};
    use windows_062::ApplicationModel::StartupTask;
    use windows_062::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    use super::STARTUP_TASK_ID;

    thread_local! {
        /// Set once this blocking thread has joined the multithreaded apartment that WinRT needs.
        static APARTMENT_READY: Cell<bool> = const { Cell::new(false) };
    }

    /// Join the multithreaded apartment once per thread. The result is ignored: when the thread is
    /// already initialised in another mode, WinRT calls still go through or fail as `unavailable`.
    fn ensure_apartment() {
        APARTMENT_READY.with(|ready| {
            if !ready.get() {
                // SAFETY: no pointers are passed; the call only sets the apartment of this thread.
                let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
                ready.set(true);
            }
        });
    }

    async fn task() -> WinResult<StartupTask> {
        StartupTask::GetAsync(&HSTRING::from(STARTUP_TASK_ID))?.await
    }

    /// The raw state of the task, or `None` when WinRT fails.
    async fn read_state_async() -> Option<i32> {
        let task = task().await.ok()?;
        task.State().map(|state| state.0).ok()
    }

    /// Enable (asking Windows, which may refuse) or disable the task, and return its state after.
    async fn set_state_async(enabled: bool) -> Option<i32> {
        let task = task().await.ok()?;
        if enabled {
            let state = task.RequestEnableAsync().ok()?.await.ok()?;
            Some(state.0)
        } else {
            task.Disable().ok()?;
            task.State().map(|state| state.0).ok()
        }
    }

    /// The raw state of the task, or `None` when WinRT fails. Runs on the calling (blocking) thread.
    pub(super) fn read_state() -> Option<i32> {
        ensure_apartment();
        block_on(read_state_async())
    }

    /// Enable or disable the task, and return its raw state afterwards. Runs on the calling
    /// (blocking) thread.
    pub(super) fn set_state(enabled: bool) -> Option<i32> {
        ensure_apartment();
        block_on(set_state_async(enabled))
    }

    /// Waits for a WinRT future on this thread. Parks until the completion wakes it, so no runtime
    /// is needed inside the blocking thread.
    fn block_on<F: Future>(future: F) -> F::Output {
        struct ThreadWaker(std::thread::Thread);
        impl Wake for ThreadWaker {
            fn wake(self: Arc<Self>) {
                self.0.unpark();
            }
        }
        let waker = Waker::from(Arc::new(ThreadWaker(std::thread::current())));
        let mut context = Context::from_waker(&waker);
        let mut future = std::pin::pin!(future);
        loop {
            match future.as_mut().poll(&mut context) {
                Poll::Ready(output) => return output,
                Poll::Pending => std::thread::park(),
            }
        }
    }
}

/// Reads the task state on Windows; other platforms have no StartupTask.
#[cfg(windows)]
fn read_raw_state() -> Option<i32> {
    winrt::read_state()
}

/// Turns the task on or off on Windows; other platforms have no StartupTask.
#[cfg(windows)]
fn set_raw_state(enabled: bool) -> Option<i32> {
    winrt::set_state(enabled)
}

#[cfg(not(windows))]
fn read_raw_state() -> Option<i32> {
    None
}

#[cfg(not(windows))]
fn set_raw_state(_enabled: bool) -> Option<i32> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_winrt_state_has_its_label() {
        assert_eq!(state_label(STATE_DISABLED), "disabled");
        assert_eq!(state_label(STATE_DISABLED_BY_USER), "disabled_by_user");
        assert_eq!(state_label(STATE_ENABLED), "enabled");
        assert_eq!(state_label(STATE_DISABLED_BY_POLICY), "disabled_by_policy");
        assert_eq!(state_label(STATE_ENABLED_BY_POLICY), "enabled_by_policy");
    }

    #[test]
    fn unknown_states_are_unavailable() {
        assert_eq!(state_label(-1), UNAVAILABLE);
        assert_eq!(state_label(5), UNAVAILABLE);
    }

    #[test]
    fn a_failed_winrt_call_is_unavailable() {
        assert_eq!(reply_label(None), UNAVAILABLE);
        assert_eq!(reply_label(Some(STATE_ENABLED)), "enabled");
    }

    #[test]
    fn outside_the_store_nothing_is_read_or_changed() {
        // The test process has no package identity, so it is the direct channel.
        assert_eq!(
            tauri::async_runtime::block_on(startup_task_state()),
            Ok(UNAVAILABLE.to_string())
        );
        assert_eq!(
            tauri::async_runtime::block_on(startup_task_set(true)),
            Ok(UNAVAILABLE.to_string())
        );
        assert_eq!(
            tauri::async_runtime::block_on(startup_task_set(false)),
            Ok(UNAVAILABLE.to_string())
        );
    }
}
