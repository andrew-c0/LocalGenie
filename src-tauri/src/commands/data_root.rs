//! Where the app keeps its files. A Microsoft Store (MSIX) package has its own file system view: Windows
//! redirects the app's writes under `%APPDATA%` and `%LOCALAPPDATA%` into the package's private
//! `LocalCache` folder. The app sees the merged view, but the child processes it starts (the GenieX CLI
//! and its installer, sd-cli, sherpa-onnx) do not see that redirected copy. So on the Store channel the
//! data root is the package's `LocalState` folder, a real folder under
//! `%LOCALAPPDATA%\Packages\<PackageFamilyName>`, which Windows deletes with the package. The direct
//! build keeps the Tauri app data and cache folders.

use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use super::distribution;

/// Folder under the data root that holds the app's caches on the Store channel.
pub const CACHE_DIR: &str = "cache";
/// Environment variable of the local app data folder (`%LOCALAPPDATA%`).
const LOCAL_APP_DATA_VAR: &str = "LOCALAPPDATA";
/// Folder under `%LOCALAPPDATA%` that holds the data of every package.
const PACKAGES_DIR: &str = "Packages";
/// The real per-user data folder of a package.
const LOCAL_STATE_DIR: &str = "LocalState";

/// The app data folder: the package's `LocalState` on the Store channel, the Tauri app data folder
/// otherwise (and on the Store channel when the package folder cannot be used).
pub fn app_data_root(app: &AppHandle) -> Result<PathBuf, String> {
    let default_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app data folder unavailable: {e}"))?;
    Ok(choose_root(
        distribution::current_channel(),
        store_local_state(),
        default_dir,
    ))
}

/// The app cache folder: `CACHE_DIR` under the package's `LocalState` on the Store channel, the Tauri
/// app cache folder otherwise.
pub fn app_cache_root(app: &AppHandle) -> Result<PathBuf, String> {
    let default_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("app cache folder unavailable: {e}"))?;
    Ok(choose_root(
        distribution::current_channel(),
        store_local_state().map(|dir| dir.join(CACHE_DIR)),
        default_dir,
    ))
}

/// The root for a channel: `store_root` when the channel is the Store and a root is known, otherwise
/// `default_dir`. The direct channel always gets `default_dir`.
pub(crate) fn choose_root(
    channel: &str,
    store_root: Option<PathBuf>,
    default_dir: PathBuf,
) -> PathBuf {
    match (channel == distribution::STORE, store_root) {
        (true, Some(root)) => root,
        _ => default_dir,
    }
}

/// The package's `LocalState` folder, created when it is missing. `None` outside a package, or when
/// the folder cannot be found or created (the caller then keeps the default folder).
fn store_local_state() -> Option<PathBuf> {
    if distribution::current_channel() != distribution::STORE {
        return None;
    }
    let family = distribution::package_family_name()?;
    let local_app_data = std::env::var_os(LOCAL_APP_DATA_VAR).filter(|value| !value.is_empty())?;
    let dir = local_state_path(Path::new(&local_app_data), &family)?;
    match fs::create_dir_all(&dir) {
        Ok(()) => Some(dir),
        Err(e) => {
            eprintln!(
                "[data_root] could not create {}, using the default folder: {e}",
                dir.display()
            );
            None
        }
    }
}

/// `<local_app_data>\Packages\<family>\LocalState`. `None` when the family name is empty or holds a
/// path part, so it can never point outside `Packages`.
pub(crate) fn local_state_path(local_app_data: &Path, family: &str) -> Option<PathBuf> {
    let is_plain_name = !family.is_empty()
        && !family.contains(['\\', '/', ':'])
        && family != "."
        && family != "..";
    is_plain_name.then(|| {
        local_app_data
            .join(PACKAGES_DIR)
            .join(family)
            .join(LOCAL_STATE_DIR)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const FAMILY: &str = "AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0";

    #[test]
    fn local_state_is_under_the_packages_folder_of_the_family() {
        let local = Path::new("C:/Users/someone/AppData/Local");
        assert_eq!(
            local_state_path(local, FAMILY),
            Some(local.join("Packages").join(FAMILY).join("LocalState"))
        );
    }

    #[test]
    fn a_family_name_with_path_parts_or_nothing_is_refused() {
        let local = Path::new("C:/Users/someone/AppData/Local");
        assert_eq!(local_state_path(local, ""), None);
        assert_eq!(local_state_path(local, ".."), None);
        assert_eq!(local_state_path(local, "."), None);
        assert_eq!(local_state_path(local, "..\\elsewhere"), None);
        assert_eq!(local_state_path(local, "a/b"), None);
        assert_eq!(local_state_path(local, "C:evil"), None);
    }

    #[test]
    fn the_store_channel_uses_its_package_root() {
        let store = PathBuf::from("C:/pkg/LocalState");
        let default = PathBuf::from("C:/Roaming/com.localgenie.app");
        assert_eq!(
            choose_root(distribution::STORE, Some(store.clone()), default),
            store
        );
    }

    #[test]
    fn the_store_channel_falls_back_to_the_default_when_no_root_is_known() {
        let default = PathBuf::from("C:/Roaming/com.localgenie.app");
        assert_eq!(
            choose_root(distribution::STORE, None, default.clone()),
            default
        );
    }

    #[test]
    fn the_direct_channel_always_uses_the_default_root() {
        let store = PathBuf::from("C:/pkg/LocalState");
        let default = PathBuf::from("C:/Roaming/com.localgenie.app");
        assert_eq!(
            choose_root("direct", Some(store), default.clone()),
            default
        );
        assert_eq!(choose_root("direct", None, default.clone()), default);
    }

    #[test]
    fn the_store_cache_sits_under_the_store_root() {
        let store = PathBuf::from("C:/pkg/LocalState");
        let cache = store.join(CACHE_DIR);
        assert_eq!(
            choose_root(distribution::STORE, Some(cache.clone()), PathBuf::new()),
            cache
        );
    }
}
