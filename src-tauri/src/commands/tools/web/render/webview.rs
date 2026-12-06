//! The hidden WebView2 window that `web_fetch` renders a page in. Windows only.
//!
//! The window is InPrivate and has no app permissions. It opens on `about:blank`; its handlers, its
//! settings and a script that stubs the socket and worker APIs are in place before the page is
//! navigated to. Every COM call runs on the UI thread inside `with_webview`; the answers come back to
//! the async task over oneshot channels, so no thread waits on the UI thread. A request to a host
//! name waits for a lookup off the UI thread, then the UI thread answers it. The window is destroyed
//! by `HiddenWindow` on every path.
//!
//! The render itself is checked in the app, not in unit tests: a test cannot host WebView2.
use super::{check_request, HostVerdicts, RequestCheck, BLANK_PAGE, BLOCKED_API_SCRIPT};
use crate::commands::tools::limits::RENDER_SETTLE_MAX_SECS;
use crate::commands::tools::web::client::USER_AGENT;
use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};
use tauri::webview::PlatformWebview;
use tauri::{AppHandle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::{oneshot, Mutex};
use url::Url;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2, ICoreWebView2Deferral, ICoreWebView2DownloadStartingEventArgs,
    ICoreWebView2Environment, ICoreWebView2NewWindowRequestedEventArgs,
    ICoreWebView2PermissionRequestedEventArgs, ICoreWebView2WebResourceRequestedEventArgs,
    ICoreWebView2_4, ICoreWebView2_8, COREWEBVIEW2_PERMISSION_STATE_DENY,
    COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
};
use webview2_com::{
    take_pwstr, AddScriptToExecuteOnDocumentCreatedCompletedHandler, DownloadStartingEventHandler,
    ExecuteScriptCompletedHandler, NewWindowRequestedEventHandler, PermissionRequestedEventHandler,
    WebResourceRequestedEventHandler,
};
use windows_062::core::{Interface, HSTRING, PWSTR};
use windows_062::Win32::System::Com::IStream;

/// Prefix of the window labels. The label is not in any capability, so the window has no app access.
const LABEL_PREFIX: &str = "web-render-";
const WINDOW_WIDTH: f64 = 1280.0;
const WINDOW_HEIGHT: f64 = 900.0;
/// How often the page is checked while it loads and settles.
const POLL_INTERVAL: Duration = Duration::from_millis(500);
/// Unchanged page sizes in a row that mean the page has settled.
const SETTLE_UNCHANGED_SAMPLES: u32 = 2;
/// The page's HTML size once it has loaded, or -1 while it has not (still on the blank page, or
/// still loading).
const LOADED_LENGTH_SCRIPT: &str = "(function () { \
    if (location.href === 'about:blank' || document.readyState !== 'complete') { return -1; } \
    return document.documentElement.outerHTML.length; \
})()";
/// The page size a page reports before it has loaded, and the size a failed poll counts as.
const NOT_LOADED: i64 = -1;
const OUTER_HTML_SCRIPT: &str = "document.documentElement.outerHTML";
const NO_ANSWER: &str = "the webview did not answer";

static NEXT_WINDOW: AtomicU64 = AtomicU64::new(0);
static NEXT_REQUEST: AtomicU64 = AtomicU64::new(0);
static RENDER_TURN: OnceLock<Mutex<()>> = OnceLock::new();

thread_local! {
    /// Requests waiting for a host lookup. Only the UI thread touches it: the requests and their
    /// deferrals are WebView2 objects.
    static HELD_REQUESTS: RefCell<HashMap<u64, HeldRequest>> = RefCell::new(HashMap::new());
}

type ScriptReply = oneshot::Sender<Result<String, String>>;

/// What the window's handlers need: the app, to hand answers back to the UI thread, and the host
/// verdicts of this render.
#[derive(Clone)]
struct RenderContext {
    app: AppHandle,
    hosts: Arc<HostVerdicts>,
}

/// A request held back until its host name is looked up. Answering it completes its deferral.
struct HeldRequest {
    args: ICoreWebView2WebResourceRequestedEventArgs,
    deferral: ICoreWebView2Deferral,
    environment: ICoreWebView2Environment,
}

/// The HTML of `url` after its scripts have run, as the webview holds it. One render runs at a time.
pub(super) async fn render_html(app: &AppHandle, url: &Url) -> Result<String, String> {
    let _turn = render_turn().lock().await;
    let context = RenderContext {
        app: app.clone(),
        hosts: Arc::new(HostVerdicts::default()),
    };
    let window = HiddenWindow::open(app)?;
    navigate_when_configured(&window.0, url, &context).await?;
    wait_until_settled(&window.0).await?;
    let json = run_script(&window.0, OUTER_HTML_SCRIPT).await?;
    decode_script_string(&json)
}

fn render_turn() -> &'static Mutex<()> {
    RENDER_TURN.get_or_init(|| Mutex::new(()))
}

/// The hidden window. It is destroyed when the guard is dropped, so a render that fails, times out
/// or is cancelled leaves no window behind.
struct HiddenWindow(WebviewWindow);

impl HiddenWindow {
    /// A hidden, InPrivate window on the blank start page, with the navigation rules of `render`.
    fn open(app: &AppHandle) -> Result<Self, String> {
        let label = format!(
            "{LABEL_PREFIX}{}",
            NEXT_WINDOW.fetch_add(1, Ordering::Relaxed)
        );
        let blank = Url::parse(BLANK_PAGE).map_err(|error| error.to_string())?;
        let window = WebviewWindowBuilder::new(app, label, WebviewUrl::External(blank))
            .visible(false)
            .focused(false)
            .skip_taskbar(true)
            .incognito(true)
            .inner_size(WINDOW_WIDTH, WINDOW_HEIGHT)
            .user_agent(USER_AGENT)
            .on_navigation(super::navigation_allowed)
            .build()
            .map_err(|error| format!("the hidden webview could not open: {error}"))?;
        Ok(Self(window))
    }
}

impl Drop for HiddenWindow {
    fn drop(&mut self) {
        // A window that will not close has no caller left to tell; it stays hidden.
        let _ = self.0.destroy();
    }
}

/// Sets the window up on the UI thread, then navigates it to `url`. The answer is the setup result.
async fn navigate_when_configured(
    window: &WebviewWindow,
    url: &Url,
    context: &RenderContext,
) -> Result<(), String> {
    let target = url.to_string();
    let context = context.clone();
    let (reply, answer) = oneshot::channel();
    window
        .with_webview(move |platform| {
            let outcome = configure_webview(&platform, &target, &context);
            let _ = reply.send(outcome);
        })
        .map_err(|error| format!("the hidden webview is not reachable: {error}"))?;
    answer.await.map_err(|_| NO_ANSWER.to_string())?
}

/// Waits for the page to load, then for its size to stop changing (at most `RENDER_SETTLE_MAX_SECS`
/// after the load). A poll that fails while the page is still changing counts as not loaded; the
/// render time limit ends a page that never answers.
async fn wait_until_settled(window: &WebviewWindow) -> Result<(), String> {
    while length_or_not_loaded(window).await < 0 {
        tokio::time::sleep(POLL_INTERVAL).await;
    }
    let settle_until = Instant::now() + Duration::from_secs(RENDER_SETTLE_MAX_SECS);
    let mut last_length = length_or_not_loaded(window).await;
    let mut unchanged = 0;
    while unchanged < SETTLE_UNCHANGED_SAMPLES && Instant::now() < settle_until {
        tokio::time::sleep(POLL_INTERVAL).await;
        let length = length_or_not_loaded(window).await;
        if length == last_length {
            unchanged += 1;
        } else {
            last_length = length;
            unchanged = 0;
        }
    }
    Ok(())
}

/// The page size from `page_length`, or `NOT_LOADED` when the poll fails.
async fn length_or_not_loaded(window: &WebviewWindow) -> i64 {
    page_length(window).await.unwrap_or(NOT_LOADED)
}

/// The page's HTML size once it has loaded, or `NOT_LOADED` while it has not.
async fn page_length(window: &WebviewWindow) -> Result<i64, String> {
    let json = run_script(window, LOADED_LENGTH_SCRIPT).await?;
    decode_script_length(&json)
}

/// Runs `script` in the page on the UI thread and returns WebView2's JSON for its result.
async fn run_script(window: &WebviewWindow, script: &'static str) -> Result<String, String> {
    let (reply, answer) = oneshot::channel();
    window
        .with_webview(move |platform| {
            // A script that does not start drops `reply` with its handler; the caller reads that as no answer.
            let _ = start_script(&platform, script, reply);
        })
        .map_err(|error| format!("the hidden webview is not reachable: {error}"))?;
    answer.await.map_err(|_| NO_ANSWER.to_string())?
}

fn start_script(
    platform: &PlatformWebview,
    script: &str,
    reply: ScriptReply,
) -> windows_062::core::Result<()> {
    let handler = ExecuteScriptCompletedHandler::create(Box::new(
        move |status: windows_062::core::Result<()>, json: String| {
            let outcome = status.map(|()| json).map_err(|error| error.to_string());
            let _ = reply.send(outcome);
            Ok(())
        },
    ));
    unsafe {
        platform
            .controller()
            .CoreWebView2()?
            .ExecuteScript(&HSTRING::from(script), &handler)
    }
}

/// Settings, handlers and the first navigation of the window. Runs on the UI thread.
fn configure_webview(
    platform: &PlatformWebview,
    target: &str,
    context: &RenderContext,
) -> Result<(), String> {
    let controller = platform.controller();
    let environment = platform.environment();
    unsafe {
        let webview = controller.CoreWebView2().map_err(setup_failed)?;
        lock_down_settings(&webview).map_err(setup_failed)?;
        register_handlers(&webview, &environment, context).map_err(setup_failed)?;
        start_after_blocking_script(&webview, target).map_err(setup_failed)?;
    }
    Ok(())
}

fn setup_failed(error: windows_062::core::Error) -> String {
    format!("the webview could not be set up: {error}")
}

/// Turns off the page's own dialogs, developer tools, status bar, menus, web messages and host
/// objects, keeps scripts on, and mutes the webview.
unsafe fn lock_down_settings(webview: &ICoreWebView2) -> windows_062::core::Result<()> {
    let settings = webview.Settings()?;
    settings.SetAreDefaultScriptDialogsEnabled(false)?;
    settings.SetAreDevToolsEnabled(false)?;
    settings.SetIsStatusBarEnabled(false)?;
    settings.SetAreDefaultContextMenusEnabled(false)?;
    settings.SetIsWebMessageEnabled(false)?;
    settings.SetAreHostObjectsAllowed(false)?;
    settings.SetIsScriptEnabled(true)?;
    // Muting needs a newer WebView2 runtime; an older one keeps the page's sound, which a hidden page
    // rarely makes.
    if let Ok(recent) = webview.cast::<ICoreWebView2_8>() {
        recent.SetIsMuted(true)?;
    }
    Ok(())
}

/// Refuses what the page may open, download or ask for, and checks what it loads. The resource
/// filter is set before the first navigation.
unsafe fn register_handlers(
    webview: &ICoreWebView2,
    environment: &ICoreWebView2Environment,
    context: &RenderContext,
) -> windows_062::core::Result<()> {
    let mut token = 0_i64;
    webview.add_NewWindowRequested(
        &NewWindowRequestedEventHandler::create(Box::new(
            |_: Option<ICoreWebView2>, args: Option<ICoreWebView2NewWindowRequestedEventArgs>| {
                if let Some(args) = args {
                    args.SetHandled(true)?;
                }
                Ok(())
            },
        )),
        &mut token,
    )?;
    let downloads = webview.cast::<ICoreWebView2_4>()?;
    downloads.add_DownloadStarting(
        &DownloadStartingEventHandler::create(Box::new(
            |_: Option<ICoreWebView2>, args: Option<ICoreWebView2DownloadStartingEventArgs>| {
                if let Some(args) = args {
                    args.SetCancel(true)?;
                }
                Ok(())
            },
        )),
        &mut token,
    )?;
    webview.add_PermissionRequested(
        &PermissionRequestedEventHandler::create(Box::new(
            |_: Option<ICoreWebView2>, args: Option<ICoreWebView2PermissionRequestedEventArgs>| {
                if let Some(args) = args {
                    args.SetState(COREWEBVIEW2_PERMISSION_STATE_DENY)?;
                }
                Ok(())
            },
        )),
        &mut token,
    )?;
    register_resource_filter(webview, environment, context, &mut token)
}

/// Every resource request, page and frame included, goes through `check_request`. A literal refusal
/// is answered at once, a host name waits for its lookup.
unsafe fn register_resource_filter(
    webview: &ICoreWebView2,
    environment: &ICoreWebView2Environment,
    context: &RenderContext,
    token: &mut i64,
) -> windows_062::core::Result<()> {
    webview.AddWebResourceRequestedFilter(
        &HSTRING::from("*"),
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
    )?;
    let environment = environment.clone();
    let context = context.clone();
    let handler = WebResourceRequestedEventHandler::create(Box::new(
        move |_: Option<ICoreWebView2>,
              args: Option<ICoreWebView2WebResourceRequestedEventArgs>| {
            let Some(args) = args else {
                return Ok(());
            };
            let uri = request_uri(&args)?;
            match check_request(&uri) {
                RequestCheck::Allowed => Ok(()),
                RequestCheck::Refused => refuse_request(&environment, &args),
                RequestCheck::ResolveHost(host) => {
                    hold_for_host_lookup(&context, &environment, args, host)
                }
            }
        },
    ));
    webview.add_WebResourceRequested(&handler, token)
}

/// The address of a request, as text. An empty text when WebView2 gives none.
unsafe fn request_uri(
    args: &ICoreWebView2WebResourceRequestedEventArgs,
) -> windows_062::core::Result<String> {
    let request = args.Request()?;
    let mut uri = PWSTR::null();
    request.Uri(&mut uri)?;
    Ok(take_pwstr(uri))
}

/// Answers a request with an empty 403.
unsafe fn refuse_request(
    environment: &ICoreWebView2Environment,
    args: &ICoreWebView2WebResourceRequestedEventArgs,
) -> windows_062::core::Result<()> {
    let refusal = environment.CreateWebResourceResponse(
        None::<&IStream>,
        403,
        &HSTRING::from("Forbidden"),
        &HSTRING::from(""),
    )?;
    args.SetResponse(&refusal)
}

/// Holds a request until its host name is looked up off the UI thread. The answer comes back to the
/// UI thread (`finish_held_request`), which completes the deferral.
unsafe fn hold_for_host_lookup(
    context: &RenderContext,
    environment: &ICoreWebView2Environment,
    args: ICoreWebView2WebResourceRequestedEventArgs,
    host: String,
) -> windows_062::core::Result<()> {
    let deferral = args.GetDeferral()?;
    let id = NEXT_REQUEST.fetch_add(1, Ordering::Relaxed);
    let held = HeldRequest {
        args,
        deferral,
        environment: environment.clone(),
    };
    HELD_REQUESTS.with(|requests| {
        requests.borrow_mut().insert(id, held);
    });
    let hosts = Arc::clone(&context.hosts);
    let app = context.app.clone();
    tauri::async_runtime::spawn(async move {
        let allowed = hosts.is_public(&host).await;
        // A hand-back that fails means the app is closing; the held request ends with the window.
        let _ = app.run_on_main_thread(move || finish_held_request(id, allowed));
    });
    Ok(())
}

/// Answers a held request on the UI thread: refused when its host is not public. The deferral
/// completes in every case, so WebView2 goes on with the request.
fn finish_held_request(id: u64, allowed: bool) {
    let Some(held) = HELD_REQUESTS.with(|requests| requests.borrow_mut().remove(&id)) else {
        return;
    };
    // An answer can fail when the window has already gone; nothing is left to tell.
    unsafe {
        if !allowed {
            let _ = refuse_request(&held.environment, &held.args);
        }
        let _ = held.deferral.Complete();
    }
}

/// Starts the navigation once the blocking script is in place for every document, so the first
/// document has it. If the script does not register, the navigation does not start and the render
/// ends at its time limit.
unsafe fn start_after_blocking_script(
    webview: &ICoreWebView2,
    target: &str,
) -> windows_062::core::Result<()> {
    let navigation_target = HSTRING::from(target);
    let navigating = webview.clone();
    let handler = AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(
        move |status: windows_062::core::Result<()>, _script_id: String| {
            status?;
            navigating.Navigate(&navigation_target)
        },
    ));
    webview.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(BLOCKED_API_SCRIPT), &handler)
}

/// The HTML string of a script result. WebView2 gives the result as JSON; a page with no HTML gives `null`.
fn decode_script_string(json: &str) -> Result<String, String> {
    serde_json::from_str::<String>(json).map_err(|_| "the page did not return its HTML".to_string())
}

/// The number a script returned, as WebView2 gives it in JSON.
fn decode_script_length(json: &str) -> Result<i64, String> {
    serde_json::from_str::<i64>(json).map_err(|_| "the page did not report its size".to_string())
}

#[cfg(test)]
mod tests {
    use super::{decode_script_length, decode_script_string};

    #[test]
    fn a_script_result_string_decodes_with_its_escapes() {
        assert_eq!(
            decode_script_string(r#""<html><p>café \"x\"</p></html>""#).as_deref(),
            Ok("<html><p>café \"x\"</p></html>")
        );
        assert_eq!(decode_script_string(r#""a\nb""#).as_deref(), Ok("a\nb"));
    }

    #[test]
    fn a_script_result_that_is_not_a_string_is_a_readable_failure() {
        assert_eq!(
            decode_script_string("null"),
            Err("the page did not return its HTML".to_string())
        );
        assert!(decode_script_string("42").is_err());
        assert!(decode_script_string("not json").is_err());
    }

    #[test]
    fn a_page_size_decodes_and_minus_one_means_not_loaded() {
        assert_eq!(decode_script_length("1234"), Ok(1234));
        assert_eq!(decode_script_length("-1"), Ok(-1));
        assert!(decode_script_length(r#""1234""#).is_err());
    }
}
