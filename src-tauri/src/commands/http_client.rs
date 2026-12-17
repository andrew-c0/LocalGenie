//! The HTTP client the app's Hugging Face and GitHub lookups and downloads share: the LocalGenie user
//! agent, and for the lookups a total timeout per request. The web tools, the GenieX server and the
//! chat stream build their own clients, with their own rules.

use std::time::Duration;

/// The user agent of the app's lookups and downloads.
pub(super) const APP_USER_AGENT: &str = "LocalGenie/0.1";

/// A client with the app user agent and a total timeout of `timeout_secs` for each request.
pub(super) fn timed_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(APP_USER_AGENT)
        .timeout(Duration::from_secs(timeout_secs))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_app_user_agent_names_the_app() {
        assert!(APP_USER_AGENT.starts_with("LocalGenie/"));
    }

    #[test]
    fn a_timed_client_builds_without_a_request() {
        assert!(timed_client(10).is_ok());
    }
}
