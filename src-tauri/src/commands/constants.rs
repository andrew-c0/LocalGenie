/// Default port for the GenieX serve process.
pub(super) const DEFAULT_PORT: u16 = 18181;

/// Default base URL for the GenieX server (used when no URL is provided).
pub(super) const DEFAULT_BASE_URL: &str = "http://127.0.0.1:18181";

/// Default allowed origins for the GenieX server, as the Application & Runtime settings show them.
pub(super) const DEFAULT_ORIGINS: &str = "*";

/// Default keepalive for the GenieX server in seconds, as the Application & Runtime settings show it.
pub(super) const DEFAULT_KEEPALIVE_SECS: i32 = 300;

/// Connect timeout for the shared HTTP client, in seconds. No total timeout is set
/// on the client, so long chat streams are not cut off.
pub(super) const HTTP_CONNECT_TIMEOUT_SECS: u64 = 10;

/// Timeout for non-streaming HTTP calls (model list, warmup, probes, Hugging Face
/// lookups), applied per request, in seconds. Also bounds how long a chat request
/// may take to return response headers.
pub(super) const HTTP_TIMEOUT_SECS: u64 = 300;

/// Number of readiness probe retries when starting the server.
pub(super) const SERVER_STARTUP_PROBES: u32 = 15;

/// Delay between readiness probes during server startup (ms).
pub(super) const SERVER_STARTUP_PROBE_DELAY_MS: u64 = 500;

/// Timeout for quick `geniex` probes (version, config get/list), in seconds.
pub(super) const CLI_PROBE_TIMEOUT_SECS: u64 = 5;

/// Timeout for each sampling probe request during a settings scan, in seconds. A plain request has
/// this as its whole-request timeout. A streamed request has it for the response headers and for
/// each chunk after them, not for the whole reply. A probe that times out is retried once, then
/// reported as not run.
pub(super) const CAPABILITY_PROBE_TIMEOUT_SECS: u64 = 60;

/// Timeout for `geniex config set`, in seconds.
pub(super) const CLI_CONFIG_SET_TIMEOUT_SECS: u64 = 10;

/// Timeout for GitHub API calls, in seconds.
pub(super) const GITHUB_TIMEOUT_SECS: u64 = 10;

/// Timeout for each Hugging Face listing request (a repo's file tree and its README), in seconds.
pub(super) const HUGGING_FACE_TIMEOUT_SECS: u64 = 10;

/// How long a fetched runtime release stays cached, in seconds. Keeps GitHub's unauthenticated
/// rate limit (60 requests an hour) out of reach of the Settings page.
pub(super) const RUNTIME_RELEASE_CACHE_SECS: u64 = 3600;

/// Seconds between version checks while waiting for the installer to finish.
pub(super) const UPDATE_POLL_INTERVAL_SECS: u64 = 3;

/// Version checks before the update is reported as not completed (5 minutes at 3 s).
pub(super) const UPDATE_POLL_ATTEMPTS: u32 = 100;

/// Upper bound for a `geniex` CLI call (list, remove, clean, model set-type), in seconds.
pub(super) const GENIEX_COMMAND_TIMEOUT_SECS: u64 = 180;

/// Timeout for each Qualcomm AI Hub request (manifest, model info, release assets, README), in seconds.
pub(super) const AIHUB_TIMEOUT_SECS: u64 = 60;
