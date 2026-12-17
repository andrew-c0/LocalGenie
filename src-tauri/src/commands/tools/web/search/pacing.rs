//! The pacing of the search requests: each source waits its minimum gap since its last request, shared by
//! every call in the app.

use crate::commands::tools::web::client::WebError;
use std::collections::BTreeMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

const PACING_UNAVAILABLE: &str = "The search pacing is not available.";

/// When each source may next be asked. Shared by every call in the app.
static NEXT_REQUEST: Mutex<BTreeMap<&'static str, Instant>> = Mutex::new(BTreeMap::new());

/// How long to wait before a request, and when the next one may start. Pure, so the pacing is tested
/// without sleeping: a request starts at `next_free` or now, whichever is later, and the next one
/// may start `gap` after that.
pub(super) fn reserve_slot(
    next_free: Option<Instant>,
    now: Instant,
    gap: Duration,
) -> (Duration, Instant) {
    let start = match next_free {
        Some(time) if time > now => time,
        _ => now,
    };
    let next = start.checked_add(gap).unwrap_or(start);
    (start.saturating_duration_since(now), next)
}

/// Wait until the source's minimum interval since its last request has passed.
pub(super) async fn pace(source_id: &'static str, gap: Duration) -> Result<(), WebError> {
    let wait = {
        let mut next_free = NEXT_REQUEST
            .lock()
            .map_err(|_| WebError::Failed(PACING_UNAVAILABLE.into()))?;
        let (wait, next) = reserve_slot(next_free.get(source_id).copied(), Instant::now(), gap);
        next_free.insert(source_id, next);
        wait
    };
    if !wait.is_zero() {
        tokio::time::sleep(wait).await;
    }
    Ok(())
}
