//! The short-lived cache of the pages `web_fetch` reads on from. A call that reads a page from its
//! start with no `find` always fetches it again and refreshes the entry, so a scheduled check sees
//! the page as it is now. A call with `start` or `find` is served from here when the same page was
//! read in the last few minutes under the same rules: the same address, the same rendering and the
//! same robots.txt policy, so a cached page never skips a rule. Only pages that were read are kept,
//! never errors. Every rule takes the time as an argument, so the tests run on a fixed clock.
use super::render::PageText;
use super::robots::RobotsPolicy;
use crate::commands::tools::limits::{
    PAGE_CACHE_MAX_BYTES, PAGE_CACHE_MAX_ENTRIES, PAGE_CACHE_TTL_SECS,
};
use reqwest::StatusCode;
use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use url::Url;

const CACHE_TTL: Duration = Duration::from_secs(PAGE_CACHE_TTL_SECS);

/// A page as `web_fetch` extracted it: its final address (`source`), its status and its text.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct FetchedPage {
    pub(super) source: String,
    pub(super) status: StatusCode,
    pub(super) page: PageText,
}

/// The rules a page was read under. The same address read under another rule is another entry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct PageKey {
    url: String,
    rendered: bool,
    robots: RobotsPolicy,
}

impl PageKey {
    /// The key of the page at `url` read with (`rendered`) or without a renderer, under `robots`.
    pub(super) fn new(url: &Url, rendered: bool, robots: RobotsPolicy) -> Self {
        Self {
            url: url.as_str().to_string(),
            rendered,
            robots,
        }
    }
}

/// One stored page and when it was stored.
struct Stored {
    key: PageKey,
    stored_at: Instant,
    page: FetchedPage,
}

/// The stored pages, oldest first.
pub(super) struct PageCache {
    entries: VecDeque<Stored>,
}

impl PageCache {
    pub(super) const fn new() -> Self {
        Self {
            entries: VecDeque::new(),
        }
    }

    /// The stored page of `key`, while it is younger than the lifetime. Older pages are dropped.
    pub(super) fn get(&mut self, key: &PageKey, now: Instant) -> Option<FetchedPage> {
        self.entries
            .retain(|stored| now.saturating_duration_since(stored.stored_at) < CACHE_TTL);
        self.entries
            .iter()
            .find(|stored| &stored.key == key)
            .map(|stored| stored.page.clone())
    }

    /// Stores a page read at `now` under `key`, in place of an older one. The oldest pages go first
    /// when the count or the size is over its cap. A page larger than the whole size cap is not kept.
    pub(super) fn store(&mut self, key: PageKey, page: FetchedPage, now: Instant) {
        self.entries.retain(|stored| stored.key != key);
        if page.page.text.len() > PAGE_CACHE_MAX_BYTES {
            return;
        }
        self.entries.push_back(Stored {
            key,
            stored_at: now,
            page,
        });
        while self.entries.len() > PAGE_CACHE_MAX_ENTRIES || self.bytes() > PAGE_CACHE_MAX_BYTES {
            self.entries.pop_front();
        }
    }

    /// The bytes of page text held in all.
    fn bytes(&self) -> usize {
        self.entries
            .iter()
            .map(|stored| stored.page.page.text.len())
            .sum()
    }
}

/// The shared cache of the `web_fetch` tool.
static PAGES: Mutex<PageCache> = Mutex::new(PageCache::new());

/// The cached page of `key` at `now`. `None` when there is none, or when the cache cannot be read:
/// the call then fetches the page.
pub(super) fn cached(key: &PageKey, now: Instant) -> Option<FetchedPage> {
    let mut cache = PAGES.lock().ok()?;
    cache.get(key, now)
}

/// Keeps a page read at `now`. A cache that cannot be written is skipped; the page was read anyway.
pub(super) fn remember(key: PageKey, page: FetchedPage, now: Instant) {
    if let Ok(mut cache) = PAGES.lock() {
        cache.store(key, page, now);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(url: &str, rendered: bool, robots: RobotsPolicy) -> PageKey {
        PageKey::new(&Url::parse(url).expect("url"), rendered, robots)
    }

    fn page(text: &str) -> FetchedPage {
        FetchedPage {
            source: "https://example.com/p".into(),
            status: StatusCode::OK,
            page: PageText {
                notes: vec!["Note: one.".into()],
                cut: true,
                ..PageText::plain(text.into())
            },
        }
    }

    fn later(seconds: u64) -> Instant {
        Instant::now() + Duration::from_secs(seconds)
    }

    #[test]
    fn the_lifetime_is_five_minutes() {
        assert_eq!(PAGE_CACHE_TTL_SECS, 300);
        let mut cache = PageCache::new();
        let now = Instant::now();
        let k = key("https://example.com/a", false, RobotsPolicy::Honour);
        cache.store(k.clone(), page("text"), now);
        assert!(cache.get(&k, now + Duration::from_secs(299)).is_some());
        assert!(cache.get(&k, now + Duration::from_secs(300)).is_none());
        assert!(cache.entries.is_empty(), "a stale page is dropped");
    }

    #[test]
    fn a_stored_page_keeps_its_final_address_status_notes_and_cut_flag() {
        let mut cache = PageCache::new();
        let now = Instant::now();
        let k = key("https://example.com/a", false, RobotsPolicy::Honour);
        cache.store(k.clone(), page("text"), now);
        let back = cache.get(&k, now).expect("cached");
        assert_eq!(back, page("text"));
        assert!(back.page.cut);
        assert_eq!(back.page.notes, vec!["Note: one.".to_string()]);
    }

    #[test]
    fn the_rendering_and_the_robots_policy_are_part_of_the_key() {
        let mut cache = PageCache::new();
        let now = Instant::now();
        cache.store(
            key("https://example.com/a", false, RobotsPolicy::Honour),
            page("honoured"),
            now,
        );
        let other_rules = [
            key("https://example.com/a", true, RobotsPolicy::Honour),
            key("https://example.com/a", false, RobotsPolicy::Ignore),
            key("https://example.com/b", false, RobotsPolicy::Honour),
        ];
        for other in other_rules {
            assert!(cache.get(&other, now).is_none(), "{other:?}");
        }
    }

    #[test]
    fn a_page_read_again_replaces_the_older_one() {
        let mut cache = PageCache::new();
        let now = Instant::now();
        let k = key("https://example.com/a", false, RobotsPolicy::Honour);
        cache.store(k.clone(), page("old"), now);
        cache.store(k.clone(), page("new"), later(10));
        assert_eq!(cache.entries.len(), 1);
        assert_eq!(cache.get(&k, later(10)).expect("cached").page.text, "new");
    }

    #[test]
    fn the_oldest_page_goes_first_when_the_count_is_over_its_cap() {
        let mut cache = PageCache::new();
        let now = Instant::now();
        for index in 0..=PAGE_CACHE_MAX_ENTRIES {
            let url = format!("https://example.com/{index}");
            cache.store(
                key(&url, false, RobotsPolicy::Honour),
                page("x"),
                now + Duration::from_secs(index as u64),
            );
        }
        assert_eq!(cache.entries.len(), PAGE_CACHE_MAX_ENTRIES);
        let first = key("https://example.com/0", false, RobotsPolicy::Honour);
        assert!(cache.get(&first, now).is_none());
        let newest = key(
            &format!("https://example.com/{PAGE_CACHE_MAX_ENTRIES}"),
            false,
            RobotsPolicy::Honour,
        );
        assert!(cache.get(&newest, now).is_some());
    }

    #[test]
    fn the_oldest_pages_go_first_when_the_size_is_over_its_cap() {
        let mut cache = PageCache::new();
        let now = Instant::now();
        let big = "b".repeat(PAGE_CACHE_MAX_BYTES / 2);
        let first = key("https://example.com/1", false, RobotsPolicy::Honour);
        let second = key("https://example.com/2", false, RobotsPolicy::Honour);
        let third = key("https://example.com/3", false, RobotsPolicy::Honour);
        cache.store(first.clone(), page(&big), now);
        cache.store(second.clone(), page(&big), now);
        cache.store(third.clone(), page(&big), now);
        assert!(cache.get(&first, now).is_none());
        assert!(cache.get(&second, now).is_some());
        assert!(cache.get(&third, now).is_some());
        assert!(cache.bytes() <= PAGE_CACHE_MAX_BYTES);
    }

    #[test]
    fn a_page_bigger_than_the_whole_cap_is_not_kept() {
        let mut cache = PageCache::new();
        let now = Instant::now();
        let k = key("https://example.com/huge", false, RobotsPolicy::Honour);
        cache.store(k.clone(), page(&"h".repeat(PAGE_CACHE_MAX_BYTES + 1)), now);
        assert!(cache.get(&k, now).is_none());
    }

    #[test]
    fn the_shared_cache_stores_and_serves_a_page() {
        let k = key("https://example.com/shared", true, RobotsPolicy::Ignore);
        let now = Instant::now();
        remember(k.clone(), page("shared"), now);
        assert_eq!(cached(&k, now).expect("shared").page.text, "shared");
    }
}
