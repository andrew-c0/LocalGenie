//! The asking of one source: its paced, timed and size-capped request, and the answers of every source in
//! turn, with the offline stop.

use super::pacing::pace;
use super::{SearchHit, SearchSource};
use crate::commands::tools::limits::{SEARCH_MAX_BYTES, SEARCH_TIMEOUT_SECS};
use crate::commands::tools::web::client::{self, WebError};
use reqwest::{Client, StatusCode};
use std::future::Future;
use std::time::Duration;
use url::Url;

/// Ask one source. The request goes only to the source's own HTTPS host. The pacing wait comes
/// first and is not timed. The request and the body read share one timeout, and the parse runs
/// after it, outside that timeout.
pub(super) async fn query_source<S: SearchSource + ?Sized>(
    client: &Client,
    source: &S,
    query: &str,
    limit: usize,
) -> Result<Vec<SearchHit>, WebError> {
    let url = source
        .build_request(query, limit)
        .map_err(WebError::Failed)?;
    if url.scheme() != "https" || url.host_str() != Some(source.host()) {
        return Err(WebError::Failed(format!(
            "The {} search address is not one of its fixed addresses.",
            source.label()
        )));
    }
    pace(source.id(), source.min_interval()).await?;
    let limit_time = Duration::from_secs(SEARCH_TIMEOUT_SECS);
    let body = match tokio::time::timeout(limit_time, fetch_body(client, url)).await {
        Ok(result) => result?,
        Err(_elapsed) => {
            return Err(WebError::Unreachable("the request took too long".into()));
        }
    };
    source.parse(&body, limit).map_err(WebError::Failed)
}

/// The body of a successful search response, capped. A non-success status is named by its code.
async fn fetch_body(client: &Client, url: Url) -> Result<String, WebError> {
    let response = client::send_get(client, url).await?;
    let status = response.status();
    if status == StatusCode::TOO_MANY_REQUESTS {
        return Err(WebError::Failed(
            "the service is rate limited (HTTP 429)".into(),
        ));
    }
    if !status.is_success() {
        return Err(WebError::Failed(format!("HTTP {}", status.as_u16())));
    }
    let body = client::read_body(response, SEARCH_MAX_BYTES).await?;
    if body.cut {
        return Err(WebError::Failed(format!(
            "the answer is larger than {} KiB",
            SEARCH_MAX_BYTES / 1024
        )));
    }
    Ok(String::from_utf8_lossy(&body.bytes).into_owned())
}

/// What one source gave: its label and its answer or its failure.
#[derive(Debug)]
pub(in crate::commands::tools::web) struct Outcome {
    pub(super) label: &'static str,
    pub(super) result: Result<Vec<SearchHit>, WebError>,
}

/// Ask each source in turn with `ask`. When nothing has answered yet and a source cannot be
/// reached, the rest are not asked: a site that does not answer now will not answer the next one.
pub(in crate::commands::tools::web) async fn search_all<F, Fut>(
    sources: &[&'static dyn SearchSource],
    mut ask: F,
) -> Vec<Outcome>
where
    F: FnMut(&'static dyn SearchSource) -> Fut,
    Fut: Future<Output = Result<Vec<SearchHit>, WebError>>,
{
    let mut outcomes = Vec::with_capacity(sources.len());
    let mut answered = false;
    for source in sources {
        let result = ask(*source).await;
        let stop = !answered && matches!(result, Err(WebError::Unreachable(_)));
        answered |= result.is_ok();
        outcomes.push(Outcome {
            label: source.label(),
            result,
        });
        if stop {
            break;
        }
    }
    outcomes
}
