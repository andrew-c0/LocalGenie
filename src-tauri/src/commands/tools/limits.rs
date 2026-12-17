/// Longest time one tool call may run before it returns "The tool timed out".
pub const TOOL_TIMEOUT_SECS: u64 = 10;

/// Most entries `list_directory` returns; the rest are counted in a final line.
pub const LIST_MAX_ENTRIES: usize = 200;

/// Largest file `read_text_file` will open.
pub const READ_MAX_BYTES: u64 = 1024 * 1024;

/// Largest text `write_text_file` will write, in bytes. Longer content is refused, not cut.
pub const WRITE_MAX_BYTES: usize = 1_000_000;

/// Largest image `read_image` will open. Bigger images are refused, not cut.
pub const IMAGE_MAX_BYTES: u64 = 5 * 1024 * 1024;

/// Most characters of tool output returned to the model when the caller sets no budget. Longer
/// output is cut and marked.
pub const CONTENT_MAX_CHARS: usize = 8000;

/// Smallest result budget a caller may ask for (`result_max_chars` of `tool_execute`).
pub const RESULT_MAX_CHARS_MIN: usize = 1000;

/// Largest result budget a caller may ask for (`result_max_chars` of `tool_execute`).
pub const RESULT_MAX_CHARS_MAX: usize = 40_000;

/// Longest time the static read of a `web_fetch` page may run: the robots check and the page, with redirects.
pub const WEB_FETCH_READ_SECS: u64 = 45;

/// Longest time one page render in the hidden webview may run, from the start of the window to the HTML.
pub const RENDER_TIMEOUT_SECS: u64 = 20;

/// Longest time a `web_fetch` call may run: the static read, then a render that can still take its full time.
pub const WEB_FETCH_TIMEOUT_SECS: u64 = WEB_FETCH_READ_SECS + RENDER_TIMEOUT_SECS;

/// Longest the rendered page is waited on after its load event, for scripts that still change the DOM.
pub const RENDER_SETTLE_MAX_SECS: u64 = 8;

/// Longest a render waits for one host name to resolve. A name that does not resolve in time is refused.
pub const RENDER_RESOLVE_TIMEOUT_SECS: u64 = 3;

/// Longest time a `web_search` call may run. Each source has its own `SEARCH_TIMEOUT_SECS`.
pub const WEB_SEARCH_TIMEOUT_SECS: u64 = 60;

/// Longest time one call to an MCP server's tool may run.
pub const MCP_CALL_TIMEOUT_SECS: u64 = 60;

/// Timeout of one web request (a page hop, a robots.txt hop or a search request).
pub const WEB_REQUEST_TIMEOUT_SECS: u64 = 15;

/// Timeout of the one retry of a page request that timed out. It runs only when it still ends inside
/// `WEB_FETCH_READ_SECS`, counted from the start of the read.
pub const PAGE_RETRY_TIMEOUT_SECS: u64 = 25;

/// Timeout of the whole robots.txt read for one origin.
pub const ROBOTS_TIMEOUT_SECS: u64 = 5;

/// Largest robots.txt body read. RFC 9309 asks crawlers to parse at least 500 KiB.
pub const ROBOTS_MAX_BYTES: usize = 512 * 1024;

/// Largest page body `web_fetch` reads. Longer bodies are cut and marked.
pub const FETCH_MAX_BYTES: usize = 2 * 1024 * 1024;

/// Largest PDF body `web_fetch` reads: a PDF is read only whole, so a body over this is refused, not cut.
/// The cap is larger than `FETCH_MAX_BYTES` because most PDFs (papers, manuals) are bigger than 2 MiB.
pub const PDF_MAX_BYTES: usize = 8 * 1024 * 1024;

/// Most pages of a PDF `web_fetch` reads. Later pages are left out and the header says so.
pub const PDF_MAX_PAGES: usize = 200;

/// Most characters of PDF text `web_fetch` keeps. The text is cut there and the header says so.
pub const PDF_TEXT_MAX_CHARS: usize = 400_000;

/// Longest time the PDF text is extracted for; the pages read by then are kept.
pub const PDF_READ_SECS: u64 = 12;

/// Hard limit on the PDF extraction task, a little past `PDF_READ_SECS`, for one page that runs long.
pub const PDF_READ_TIMEOUT_SECS: u64 = 15;

/// Most characters of the `find` argument of `web_fetch`. A longer one is cut to this length.
pub const FIND_MAX_CHARS: usize = 100;

/// How long an extracted page is kept for a `web_fetch` call that reads on (`start` or `find`).
pub const PAGE_CACHE_TTL_SECS: u64 = 300;

/// Most pages the `web_fetch` cache holds. The oldest goes first.
pub const PAGE_CACHE_MAX_ENTRIES: usize = 10;

/// Most bytes of page text the `web_fetch` cache holds in all. The oldest pages go first.
pub const PAGE_CACHE_MAX_BYTES: usize = 4 * 1024 * 1024;

/// Largest response body read from one search source. A bigger answer is refused.
pub const SEARCH_MAX_BYTES: usize = 1024 * 1024;

/// Time one search source may take: request, body and parse.
pub const SEARCH_TIMEOUT_SECS: u64 = 10;

/// Shortest gap between two requests to the same search source.
pub const SEARCH_MIN_INTERVAL_MS: u64 = 1100;

/// Most redirects `web_fetch` and the robots.txt read follow, one validated hop at a time.
pub const MAX_REDIRECTS: usize = 5;

/// How long a robots.txt answer is reused for one origin.
pub const ROBOTS_CACHE_SECS: u64 = 600;

/// Most characters of a search result snippet shown to the model.
pub const SNIPPET_MAX_CHARS: usize = 300;

/// Most characters of a search query.
pub const QUERY_MAX_CHARS: usize = 200;

/// Bounds of the `limit` argument of `web_search`, and its default.
pub const SEARCH_LIMIT_MIN: usize = 1;
pub const SEARCH_LIMIT_MAX: usize = 10;
pub const SEARCH_LIMIT_DEFAULT: usize = 5;

/// DuckDuckGo (unofficial, no API key): shortest gap between two requests to it. The fallback page
/// waits for the same gap.
pub const DUCKDUCKGO_MIN_INTERVAL_MS: u64 = 5000;

/// Most requests to DuckDuckGo in one window, per app run. Each page request counts, so a search
/// that reads the fallback page counts twice. A cache hit counts for nothing.
pub const DUCKDUCKGO_WINDOW_LIMIT: usize = 20;

/// The window the request limit counts over: one hour.
pub const DUCKDUCKGO_WINDOW_SECS: u64 = 3600;

/// How long DuckDuckGo is left alone after it limits or challenges the app.
pub const DUCKDUCKGO_PAUSE_SECS: u64 = 900;

/// How long a stored answer is reused.
pub const DUCKDUCKGO_CACHE_TTL_SECS: u64 = 86_400;

/// Most queries kept in the answer cache. The oldest answer goes first.
pub const DUCKDUCKGO_CACHE_MAX_ENTRIES: usize = 100;

/// Results on one DuckDuckGo page; a stored answer keeps all of them.
pub const DUCKDUCKGO_PAGE_RESULTS: usize = 10;

/// Most characters of a page's lines (its declared data and its text) a scheduled watch keeps per address.
/// Lines past this cap are not compared.
pub const WATCH_TEXT_MAX_CHARS: usize = 100_000;

/// Most addresses a scheduled watch keeps for one schedule. The one read longest ago goes first.
pub const WATCH_MAX_URLS: usize = 20;

/// Longest "changes since the last check" block `web_fetch` shows for a scheduled watch.
pub const WATCH_BLOCK_MAX_CHARS: usize = 1500;

/// Largest share of the result budget the watch block may take, in percent.
pub const WATCH_BLOCK_SHARE_PERCENT: usize = 40;

/// Longest one changed line in the watch block, in characters. A longer line is shortened around the part
/// that differs from its counterpart, or from its start.
pub const WATCH_LINE_MAX_CHARS: usize = 200;

/// Longest schedule id or run id a scheduled watch accepts. A longer id means no watch.
pub const WATCH_ID_MAX_CHARS: usize = 200;

/// Longest section outline `web_fetch` puts at the top of a long page.
pub const OUTLINE_MAX_CHARS: usize = 600;

/// The outline may take at most one part in this many of the result budget.
pub const OUTLINE_SHARE_DIVISOR: usize = 6;

/// Fewest Markdown headings a page needs before its first window gets an outline.
pub const OUTLINE_MIN_HEADINGS: usize = 3;

/// Most characters of one heading in the outline. A longer one is cut with `...`.
pub const OUTLINE_HEADING_MAX_CHARS: usize = 60;

/// Most feed addresses a page declares that `web_fetch` lists. The rest are not listed.
pub const FEED_MAX_DECLARED: usize = 2;

/// Most items of a feed `web_fetch` lists, newest first as the feed gives them. The rest are counted.
pub const FEED_MAX_ITEMS: usize = 200;

/// Most characters of one field (title, date or link) of a feed item.
pub const FEED_FIELD_MAX_CHARS: usize = 300;

/// The header lines that name a page's feeds (and its outline) take at most one part in this many of
/// the result budget. Together with the outline, the added lines stay within half of the window.
pub const HEADER_EXTRA_SHARE_DIVISOR: usize = 6;
