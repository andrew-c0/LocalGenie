//! How this copy of the app was installed: the Microsoft Store package (MSIX) or the direct
//! installer from GitHub. The frontend uses it to decide where updates come from.

/// Channel for a process that runs with MSIX package identity (installed from the Microsoft Store).
pub(crate) const STORE: &str = "store";
/// Channel for a process that runs without package identity (the NSIS installer, or a dev build).
const DIRECT: &str = "direct";

/// Win32 `ERROR_INSUFFICIENT_BUFFER`: the process has a package and the call only asked for the size.
const ERROR_INSUFFICIENT_BUFFER: i32 = 122;
/// Win32 `APPMODEL_ERROR_NO_PACKAGE`: the process has no package identity.
const APPMODEL_ERROR_NO_PACKAGE: i32 = 15700;

/// Report the distribution channel: `"store"` for an MSIX package, `"direct"` otherwise.
#[tauri::command]
pub fn distribution_channel() -> Result<String, String> {
    Ok(current_channel().to_string())
}

/// The channel of this process. Other modules use it to refuse Store-only or direct-only work.
pub fn current_channel() -> &'static str {
    channel_for_package_query(current_package_query_code())
}

/// True when this process runs as the Microsoft Store package.
pub fn is_store() -> bool {
    current_channel() == STORE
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

    /// The app user model id of this process (kernel32). Same two-call pattern: the first call
    /// with no buffer gives the length in characters, including the terminating null.
    fn GetCurrentApplicationUserModelId(
        application_user_model_id_length: *mut u32,
        application_user_model_id: *mut u16,
    ) -> i32;

    /// The package family name of this process (kernel32), e.g. `<Name>_<publisher hash>`. Same
    /// two-call pattern as the full name.
    fn GetCurrentPackageFamilyName(
        package_family_name_length: *mut u32,
        package_family_name: *mut u16,
    ) -> i32;
}

/// A kernel32 query that returns a wide string through the two-call pattern (`GetCurrentPackageFullName`
/// and the like).
#[cfg(windows)]
type WideNameQuery = unsafe extern "system" fn(*mut u32, *mut u16) -> i32;

/// Win32 `ERROR_SUCCESS`.
#[cfg(windows)]
const ERROR_SUCCESS: i32 = 0;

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

/// The app user model id that notifications of a packaged app are shown under (for a Store build
/// `<PackageFamilyName>!App`). `None` when the process has no package or the call fails; the caller
/// then keeps its own id.
pub fn package_app_user_model_id() -> Option<String> {
    wide_text(&current_app_user_model_id_wide()?)
}

/// The package family name of this process (for a Store build `AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0`),
/// which names the package's folders under `%LOCALAPPDATA%\Packages`. `None` outside a package or on
/// any failure.
pub fn package_family_name() -> Option<String> {
    wide_text(&current_package_family_wide()?)
}

/// The raw UTF-16 id from `GetCurrentApplicationUserModelId`, or `None` when it is not available.
#[cfg(windows)]
fn current_app_user_model_id_wide() -> Option<Vec<u16>> {
    current_wide_name(GetCurrentApplicationUserModelId)
}

/// Not Windows: there is no app user model id.
#[cfg(not(windows))]
fn current_app_user_model_id_wide() -> Option<Vec<u16>> {
    None
}

/// The raw UTF-16 package family name, or `None` when it is not available.
#[cfg(windows)]
fn current_package_family_wide() -> Option<Vec<u16>> {
    current_wide_name(GetCurrentPackageFamilyName)
}

/// Not Windows: there are no MSIX package families.
#[cfg(not(windows))]
fn current_package_family_wide() -> Option<Vec<u16>> {
    None
}

/// Read a kernel32 wide string with the two-call pattern: a call with no buffer returns
/// `ERROR_INSUFFICIENT_BUFFER` and the length (in characters, including the terminating null), then a
/// second call fills a buffer of that size. `None` when the process has no package, or on any failure.
#[cfg(windows)]
fn current_wide_name(query: WideNameQuery) -> Option<Vec<u16>> {
    let mut length: u32 = 0;
    // SAFETY: a null buffer with a valid length pointer is the documented size query. Windows only
    // writes to `length`, which lives on this stack frame for the duration of the call.
    let code = unsafe { query(&mut length, std::ptr::null_mut()) };
    if code != ERROR_INSUFFICIENT_BUFFER || length == 0 {
        return None;
    }
    let mut buffer = vec![0u16; length as usize];
    let mut capacity = length;
    // SAFETY: `buffer` has `capacity` writable u16 slots, and `capacity` is passed in as its size.
    let code = unsafe { query(&mut capacity, buffer.as_mut_ptr()) };
    if code != ERROR_SUCCESS {
        return None;
    }
    buffer.truncate((capacity as usize).min(buffer.len()));
    Some(buffer)
}

/// The text held in `wide`: up to the first null. `None` when it is empty or not valid UTF-16.
fn wide_text(wide: &[u16]) -> Option<String> {
    let end = wide
        .iter()
        .position(|unit| *unit == 0)
        .unwrap_or(wide.len());
    let text = String::from_utf16(&wide[..end]).ok()?;
    (!text.is_empty()).then_some(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_user_model_id_stops_at_the_terminating_null() {
        let wide: Vec<u16> = "AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0!App\0\0"
            .encode_utf16()
            .collect();
        assert_eq!(
            wide_text(&wide).as_deref(),
            Some("AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0!App")
        );
    }

    #[test]
    fn empty_or_unterminated_app_user_model_id_rules() {
        assert_eq!(wide_text(&[]), None);
        assert_eq!(wide_text(&[0, 0x41]), None);
        let unterminated: Vec<u16> = "com.localgenie.app".encode_utf16().collect();
        assert_eq!(
            wide_text(&unterminated).as_deref(),
            Some("com.localgenie.app")
        );
    }

    #[test]
    fn invalid_utf16_is_not_an_id() {
        assert_eq!(wide_text(&[0xD800, 0x41]), None);
    }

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
