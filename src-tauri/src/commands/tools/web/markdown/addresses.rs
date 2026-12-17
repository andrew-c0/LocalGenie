//! Addresses in the Markdown: the writer's HTML entities are read back inside each `](address)`.

/// The Markdown writer escapes `&`, `"` and no-break spaces in a link or image address as HTML
/// entities, which Markdown renders correctly but the model reads as noise. This reads each
/// `](address)` back, and only there: visible text that happens to show `&amp;` is left as it is.
pub(super) fn unescape_addresses(markdown: &str) -> String {
    let mut out = String::with_capacity(markdown.len());
    let mut rest = markdown;
    while let Some(at) = rest.find("](") {
        let (before, from_address) = rest.split_at(at + 2);
        out.push_str(before);
        let end = address_end(from_address);
        out.push_str(&decode_address_entities(&from_address[..end]));
        rest = &from_address[end..];
    }
    out.push_str(rest);
    out
}

/// The byte where an address ends: its closing `)` (a balanced `(...)` inside it does not count),
/// or the end of the text. An address in `<...>` ends at its `>`.
pub(in crate::commands::tools::web) fn address_end(text: &str) -> usize {
    if text.starts_with('<') {
        return text.find('>').map_or(text.len(), |close| close + 1);
    }
    let mut depth = 0usize;
    for (index, ch) in text.char_indices() {
        match ch {
            '(' => depth += 1,
            ')' if depth == 0 => return index,
            ')' => depth -= 1,
            _ => {}
        }
    }
    text.len()
}

/// Reads the three entities the writer uses in an address, in one pass, so `&amp;quot;` becomes
/// `&quot;` and not `"`.
pub(super) fn decode_address_entities(address: &str) -> String {
    const ENTITIES: [(&str, char); 3] = [("&amp;", '&'), ("&quot;", '"'), ("&nbsp;", '\u{a0}')];
    let mut out = String::with_capacity(address.len());
    let mut rest = address;
    'scan: while let Some(ch) = rest.chars().next() {
        for (entity, decoded) in ENTITIES {
            if let Some(after) = rest.strip_prefix(entity) {
                out.push(decoded);
                rest = after;
                continue 'scan;
            }
        }
        out.push(ch);
        rest = &rest[ch.len_utf8()..];
    }
    out
}
