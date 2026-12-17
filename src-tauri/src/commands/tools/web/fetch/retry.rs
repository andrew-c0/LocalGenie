//! The retries of a page request: one retry of a request or body that timed out, with a longer wait,
//! when it still fits the read budget, and the text a failed request reads as.

use super::status_refusal;
use super::SLOW_SITE_TEXT;
use crate::commands::tools::limits::{PAGE_RETRY_TIMEOUT_SECS, WEB_FETCH_READ_SECS};
use crate::commands::tools::web::client::{self, WebError, OFFLINE_PREFIX};
use reqwest::{Client, Response};
use std::time::{Duration, Instant};
use url::Url;

/// The text of a page that timed out again on its retry.
pub(super) const SLOW_SITE_RETRIED_TEXT: &str = "Could not reach the web: the site took too long to answer, even after a retry. Try again later.";

/// The retry state of one read: when the read started, and whether its one retry has been used.
pub(super) struct PageRetry {
    pub(super) started: Instant,
    pub(super) used: bool,
}

impl PageRetry {
    pub(super) fn start() -> Self {
        Self {
            started: Instant::now(),
            used: false,
        }
    }

    /// Whether the one retry may still run: it is unused, and it fits in the read budget.
    pub(super) fn may_retry(&self) -> bool {
        !self.used && retry_fits(self.started.elapsed())
    }
}

/// Whether a retry that starts `elapsed` after the read began, and waits its full timeout, still ends
/// inside `WEB_FETCH_READ_SECS`.
pub(super) fn retry_fits(elapsed: Duration) -> bool {
    elapsed + Duration::from_secs(PAGE_RETRY_TIMEOUT_SECS)
        <= Duration::from_secs(WEB_FETCH_READ_SECS)
}
/// One GET of a page hop. A request that timed out gets one retry with a longer wait, when the retry
/// still fits in the read budget. Any other failure is returned at once.
pub(super) async fn send_page(
    client: &Client,
    url: &Url,
    retry: &mut PageRetry,
) -> Result<Response, String> {
    let error = match client::send_get(client, url.clone()).await {
        Ok(response) => return Ok(response),
        Err(error) => error,
    };
    if !client::is_timeout(&error) || !retry.may_retry() {
        return Err(page_error(&error, retry.used));
    }
    retried_get(client, url, retry).await
}

/// The one retry of a read: a GET of `url` that waits `PAGE_RETRY_TIMEOUT_SECS`. It marks the retry used.
async fn retried_get(
    client: &Client,
    url: &Url,
    retry: &mut PageRetry,
) -> Result<Response, String> {
    retry.used = true;
    let wait = Duration::from_secs(PAGE_RETRY_TIMEOUT_SECS);
    client::send_get_within(client, url.clone(), wait)
        .await
        .map_err(|error| page_error(&error, true))
}
/// The body of a final response, capped at `cap` bytes. A body that times out gets the same one retry as
/// a request: the page is requested again with the longer wait and read in full. Any other failure is
/// returned.
pub(super) async fn read_body_retrying(
    client: &Client,
    url: &Url,
    response: Response,
    retry: &mut PageRetry,
    cap: usize,
) -> Result<client::Body, String> {
    let error = match client::read_body(response, cap).await {
        Ok(body) => return Ok(body),
        Err(error) => error,
    };
    if !client::is_timeout(&error) || !retry.may_retry() {
        return Err(page_error(&error, retry.used));
    }
    let response = retried_get(client, url, retry).await?;
    if !response.status().is_success() {
        return Err(status_refusal(response.status()));
    }
    client::read_body(response, cap)
        .await
        .map_err(|error| page_error(&error, true))
}
/// The text a failed page request reads as: a site that took too long (`retried` says whether the retry
/// ran), an address that could not be reached, with its cause, or the refusal itself.
pub(super) fn page_error(error: &WebError, retried: bool) -> String {
    if client::is_timeout(error) {
        return if retried {
            SLOW_SITE_RETRIED_TEXT.into()
        } else {
            SLOW_SITE_TEXT.into()
        };
    }
    match error {
        WebError::Unreachable(reason) => {
            let cause = match reason.trim_end_matches('.') {
                "" => "the site did not answer",
                cause => cause,
            };
            format!("{OFFLINE_PREFIX} {cause}. Check the internet connection and the address.")
        }
        WebError::Failed(message) => message.clone(),
    }
}
