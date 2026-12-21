//! How this copy of the app was installed: the Microsoft Store package (MSIX) or the direct
//! installer from GitHub. The frontend uses it to decide where updates come from.

/// Channel for a process that runs with MSIX package identity (installed from the Microsoft Store).
const STORE: &str = "store";
/// Channel for a process that runs without package identity (the NSIS installer, or a dev build).
const DIRECT: &str = "direct";

/// Win32 `ERROR_INSUFFICIENT_BUFFER`: the process has a package and the call only asked for the size.
const ERROR_INSUFFICIENT_BUFFER: i32 = 122;
/// Win32 `APPMODEL_ERROR_NO_PACKAGE`: the process has no package identity.
const APPMODEL_ERROR_NO_PACKAGE: i32 = 15700;

/// Report the distribution channel: `"store"` for an MSIX package, `"direct"` otherwise.
#[tauri::command]
pub fn distribution_channel() -> Result<String, String> {
    Ok(channel_for_package_query(current_package_query_code()).to_string())
}

/// The channel for the return code of `GetCurrentPackageFullName` called with no buffer.
/// Any other code (including an unexpected failure) counts as direct, so the updater stays on.
fn channel_for_package_query(code: i32) -> &'static str {
    match code {
        ERROR_INSUFFICIENT_BUFFER => STORE,
        APPMODEL_ERROR_NO_PACKAGE => DIRECT,
        _ => DIRECT,
    }
}

#[cfg(windows)]
// The name is the Win32 export, so it keeps its casing.
#[allow(non_snake_case)]
extern "system" {
    /// Declared here instead of through the `windows` crate: the app needs one call, and the
    /// kernel32 import is already linked. Returns a Win32 error code (LONG).
    fn GetCurrentPackageFullName(
        package_full_name_length: *mut u32,
        package_full_name: *mut u16,
    ) -> i32;
}

/// Ask Windows for the package full name with no buffer. Packaged processes get
/// `ERROR_INSUFFICIENT_BUFFER` (the length is written back); others get `APPMODEL_ERROR_NO_PACKAGE`.
#[cfg(windows)]
fn current_package_query_code() -> i32 {
    let mut length: u32 = 0;
    // SAFETY: a null name buffer with a valid length pointer is the documented size query. Windows
    // only writes to `length`, which lives on this stack frame for the duration of the call.
    unsafe { GetCurrentPackageFullName(&mut length, std::ptr::null_mut()) }
}

/// Only Windows has MSIX packages.
#[cfg(not(windows))]
fn current_package_query_code() -> i32 {
    APPMODEL_ERROR_NO_PACKAGE
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn insufficient_buffer_means_packaged() {
        assert_eq!(channel_for_package_query(ERROR_INSUFFICIENT_BUFFER), STORE);
    }

    #[test]
    fn no_package_means_direct() {
        assert_eq!(channel_for_package_query(APPMODEL_ERROR_NO_PACKAGE), DIRECT);
    }

    #[test]
    fn unexpected_codes_fall_back_to_direct() {
        assert_eq!(channel_for_package_query(0), DIRECT);
        assert_eq!(channel_for_package_query(87), DIRECT);
    }

    #[test]
    fn command_returns_one_of_the_two_channels() {
        let channel = distribution_channel().expect("the command never fails");
        assert!(channel == STORE || channel == DIRECT);
    }
}
