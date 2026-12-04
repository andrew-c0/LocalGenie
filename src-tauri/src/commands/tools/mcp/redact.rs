//! The secrets of one MCP server, and the blanking of them out of any text shown: the stderr tail and
//! the failure messages. A secret is:
//! - the env or header value whose name looks secret: `TOKEN`, `KEY`, `SECRET`, `PASSWORD`, `PASSWD`,
//!   `PWD`, `AUTH`, `CREDENTIAL`, `BEARER`, `COOKIE` or `SESSION` anywhere in the name, any case. The
//!   `Authorization` header is one (`AUTH`). Such a value is blanked at any length. A value shorter
//!   than 6 characters is blanked only as a whole token (not inside a longer word or number), so a
//!   key `abc` leaves `abcdef` alone;
//! - the credential of an `Authorization` value, the part after the scheme (`Bearer xyz` gives `xyz`);
//! - the value of a secret-named parameter in the server URL (`?api_key=...`), and the value of a
//!   secret-named flag among the arguments (`--token X`, `--api-key=X`);
//! - any other env or header value of 6 or more characters, blanked wherever it appears.
//!
//! A line that the line limit cut (see `stderr`) also has its end blanked when it ends with a prefix
//! of a secret of 6 or more characters.

use super::config::McpServerConfig;

/// Name fragments that mark a value as secret. They match anywhere in the name, in any case.
const SECRET_NAME_PARTS: [&str; 11] = [
    "TOKEN",
    "KEY",
    "SECRET",
    "PASSWORD",
    "PASSWD",
    "PWD",
    "AUTH",
    "CREDENTIAL",
    "BEARER",
    "COOKIE",
    "SESSION",
];
/// Shortest value blanked wherever it appears, and shortest prefix blanked at the end of a cut line.
/// A shorter plain value (`1`, `true`) would blank ordinary text.
const MIN_CHARS: usize = 6;
/// What a blanked value is replaced with.
pub const REDACTED: &str = "[redacted]";

/// One value to blank out.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Secret {
    text: String,
    /// Blank the value only where it stands as a whole token, not inside a longer word or number.
    whole_token: bool,
}

/// The values to blank out of the text shown for one server.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Redaction {
    /// Longest first, so a value that holds a shorter one is blanked whole.
    secrets: Vec<Secret>,
}

impl Redaction {
    /// The secrets of a server: its env and header values, the credential of an `Authorization`
    /// header, the secret query values of its URL and the secret flag values among its arguments.
    pub fn for_config(config: &McpServerConfig) -> Self {
        let mut redaction = Self::default();
        for (name, value) in config.env.iter().chain(&config.headers) {
            redaction.add_named_value(name, value);
        }
        for (name, value) in &config.headers {
            if name.eq_ignore_ascii_case("authorization") {
                redaction.add_credential(value);
            }
        }
        if let Some(url) = &config.url {
            redaction.add_query_values(url);
        }
        redaction.add_flag_values(&config.args);
        redaction
            .secrets
            .sort_by(|a, b| b.text.len().cmp(&a.text.len()));
        redaction
    }

    /// The env or header values of a server set by name, as the tests need them. A value whose name
    /// looks secret is a secret; any other value of 6 or more characters is a plain one.
    #[cfg(test)]
    pub fn for_env(env: &[(&str, &str)]) -> Self {
        let mut redaction = Self::default();
        for (name, value) in env {
            redaction.add_named_value(name, value);
        }
        redaction
            .secrets
            .sort_by(|a, b| b.text.len().cmp(&a.text.len()));
        redaction
    }

    /// `text` with every secret blanked out.
    pub fn apply(&self, text: &str) -> String {
        self.secrets
            .iter()
            .fold(text.to_string(), |text, secret| secret.blank_in(&text))
    }

    /// `line`, a line the line limit cut. When it ends with a prefix of a secret of 6 or more
    /// characters, that prefix is blanked. Any other line is returned as it is. A partly written
    /// character the cut left behind (a replacement character) is not counted.
    pub fn blank_cut_end(&self, line: &str) -> String {
        let body = line.trim_end_matches(char::REPLACEMENT_CHARACTER);
        let prefix_len = self
            .secrets
            .iter()
            .filter(|secret| secret.text.chars().count() >= MIN_CHARS)
            .flat_map(|secret| {
                secret
                    .text
                    .char_indices()
                    .skip(MIN_CHARS - 1)
                    .map(|(index, c)| &secret.text[..index + c.len_utf8()])
            })
            .filter(|prefix| body.ends_with(prefix))
            .map(str::len)
            .max();
        match prefix_len {
            Some(len) => format!("{}{REDACTED}", &body[..body.len() - len]),
            None => line.to_string(),
        }
    }

    /// An env or header value. A name that looks secret makes it a secret at any length; any other
    /// value is kept only when it is long enough to be blanked wherever it appears.
    fn add_named_value(&mut self, name: &str, value: &str) {
        if is_secret_name(name) {
            self.push_secret(value);
        } else if value.chars().count() >= MIN_CHARS {
            self.push(value, false);
        }
    }

    /// The credential of an `Authorization` value: the part after the scheme. The whole value is
    /// blanked too, through its name (`AUTH`).
    fn add_credential(&mut self, value: &str) {
        if let Some((_scheme, credential)) = value.trim().split_once(' ') {
            self.push_secret(credential.trim());
        }
    }

    /// The values of the secret-named parameters in the query string of a URL.
    fn add_query_values(&mut self, url: &str) {
        let Some((_, query)) = url.split_once('?') else {
            return;
        };
        for pair in query.split(['&', '#']) {
            if let Some((_, value)) = pair
                .split_once('=')
                .filter(|(name, _)| is_secret_name(name))
            {
                self.push_secret(value);
            }
        }
    }

    /// The values of the secret-named flags among the arguments: `--token X` and `--api-key=X`. A
    /// flag without `=` takes the next argument as its value, unless that argument is another flag.
    fn add_flag_values(&mut self, args: &[String]) {
        let mut args = args.iter().peekable();
        while let Some(arg) = args.next() {
            let Some(flag) = arg.strip_prefix("--") else {
                continue;
            };
            match flag.split_once('=') {
                Some((name, value)) => {
                    if is_secret_name(name) {
                        self.push_secret(value);
                    }
                }
                None if is_secret_name(flag) => {
                    if let Some(value) = args.next_if(|next| !next.starts_with("--")) {
                        self.push_secret(value);
                    }
                }
                None => {}
            }
        }
    }

    /// A secret value: whole-token only when it is shorter than 6 characters.
    fn push_secret(&mut self, text: &str) {
        let whole_token = text.chars().count() < MIN_CHARS;
        self.push(text, whole_token);
    }

    /// Keep a value to blank. Empty and blank values are skipped, since blanking them would mangle
    /// the text around them.
    fn push(&mut self, text: &str, whole_token: bool) {
        if !text.trim().is_empty() {
            self.secrets.push(Secret {
                text: text.to_string(),
                whole_token,
            });
        }
    }
}

impl Secret {
    fn blank_in(&self, text: &str) -> String {
        if self.whole_token {
            blank_whole_tokens(text, &self.text)
        } else {
            text.replace(self.text.as_str(), REDACTED)
        }
    }
}

/// Whether a name looks secret. The `Authorization` header matches through `AUTH`.
fn is_secret_name(name: &str) -> bool {
    let upper = name.to_ascii_uppercase();
    SECRET_NAME_PARTS.iter().any(|part| upper.contains(*part))
}

/// `text` with each occurrence of `token` blanked out where neither neighbour is a letter or a
/// digit. A line end counts as a neighbour that is not one.
fn blank_whole_tokens(text: &str, token: &str) -> String {
    let mut shown = String::with_capacity(text.len());
    let mut copied = 0;
    for (start, matched) in text.match_indices(token) {
        let end = start + matched.len();
        let before = text[..start].chars().next_back();
        let after = text[end..].chars().next();
        if !is_word_char(before) && !is_word_char(after) {
            shown.push_str(&text[copied..start]);
            shown.push_str(REDACTED);
            copied = end;
        }
    }
    shown.push_str(&text[copied..]);
    shown
}

fn is_word_char(neighbour: Option<char>) -> bool {
    matches!(neighbour, Some(c) if c.is_alphanumeric())
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use super::*;
    use crate::commands::tools::mcp::config::McpTransport;

    /// A stdio server with the given env, headers, arguments and URL.
    fn server(
        env: &[(&str, &str)],
        headers: &[(&str, &str)],
        args: &[&str],
        url: Option<&str>,
    ) -> McpServerConfig {
        let to_map = |pairs: &[(&str, &str)]| -> BTreeMap<String, String> {
            pairs
                .iter()
                .map(|(name, value)| (name.to_string(), value.to_string()))
                .collect()
        };
        McpServerConfig {
            id: String::new(),
            name: "test".into(),
            transport: McpTransport::Stdio,
            command: Some("server".into()),
            args: args.iter().map(|arg| arg.to_string()).collect(),
            env: to_map(env),
            cwd: None,
            url: url.map(str::to_string),
            headers: to_map(headers),
            enabled: false,
            slug: String::new(),
        }
    }

    fn redact(config: &McpServerConfig, text: &str) -> String {
        Redaction::for_config(config).apply(text)
    }

    #[test]
    fn a_secret_named_env_value_is_blanked_at_any_length() {
        let config = server(&[("GITHUB_TOKEN", "ab")], &[], &[], None);
        assert_eq!(redact(&config, "sent ab now"), "sent [redacted] now");
    }

    #[test]
    fn secret_names_match_in_any_case_and_anywhere_in_the_name() {
        let config = server(
            &[("db_Passwd", "hunter2"), ("session_id", "s1x")],
            &[],
            &[],
            None,
        );
        assert_eq!(
            redact(&config, "hunter2 and s1x"),
            "[redacted] and [redacted]"
        );
    }

    #[test]
    fn a_short_secret_is_blanked_only_as_a_whole_token() {
        let config = server(&[("MY_KEY", "abc")], &[], &[], None);
        assert_eq!(
            redact(&config, "abcdef abc xabc abc1 (abc) abc."),
            "abcdef [redacted] xabc abc1 ([redacted]) [redacted]."
        );
    }

    #[test]
    fn a_long_secret_is_blanked_inside_a_longer_word() {
        let config = server(&[("MY_KEY", "abcdefgh")], &[], &[], None);
        assert_eq!(redact(&config, "xabcdefgh1"), "x[redacted]1");
    }

    #[test]
    fn an_empty_secret_is_skipped() {
        let config = server(&[("API_KEY", "")], &[], &[], None);
        assert_eq!(redact(&config, "API_KEY is empty"), "API_KEY is empty");
    }

    #[test]
    fn a_plain_value_is_blanked_only_at_six_characters_or_more() {
        let config = server(
            &[("LOG_LEVEL", "debug"), ("REGION", "eu-west")],
            &[],
            &[],
            None,
        );
        assert_eq!(
            redact(&config, "debug in eu-west-1 at eu-1"),
            "debug in [redacted]-1 at eu-1"
        );
    }

    #[test]
    fn a_secret_header_is_blanked_at_any_length() {
        let config = server(&[], &[("X-Api-Key", "k1")], &[], None);
        assert_eq!(redact(&config, "key k1 here"), "key [redacted] here");
    }

    #[test]
    fn an_authorization_header_blanks_the_whole_value_and_its_credential() {
        let config = server(&[], &[("Authorization", "Bearer xyz123")], &[], None);
        assert_eq!(
            redact(&config, "sent Bearer xyz123 and xyz123"),
            "sent [redacted] and [redacted]"
        );
    }

    #[test]
    fn an_authorization_credential_is_blanked_on_its_own() {
        let config = server(&[], &[("authorization", "Bearer abcdef123")], &[], None);
        assert_eq!(
            redact(&config, "auth failed for abcdef123 with Bearer"),
            "auth failed for [redacted] with Bearer"
        );
    }

    #[test]
    fn a_short_authorization_credential_is_a_whole_token() {
        let config = server(&[], &[("Authorization", "Bearer ab")], &[], None);
        assert_eq!(redact(&config, "ab and abc"), "[redacted] and abc");
    }

    #[test]
    fn secret_query_values_of_the_url_are_blanked() {
        let config = server(
            &[],
            &[],
            &[],
            Some("https://host.example/mcp?api_key=s3cr3t&page=2#frag"),
        );
        assert_eq!(
            redact(&config, "GET /mcp?api_key=s3cr3t&page=2 ok"),
            "GET /mcp?api_key=[redacted]&page=2 ok"
        );
    }

    #[test]
    fn a_short_secret_query_value_is_a_whole_token() {
        let config = server(&[], &[], &[], Some("https://host.example/?token=ab"));
        assert_eq!(redact(&config, "ab abc"), "[redacted] abc");
    }

    #[test]
    fn secret_flag_values_are_blanked_in_both_forms() {
        let config = server(
            &[],
            &[],
            &[
                "--token",
                "tok12345",
                "--api-key=xyz789",
                "--verbose",
                "--name",
                "plain",
            ],
            None,
        );
        assert_eq!(
            redact(&config, "tok12345 xyz789 --verbose plain"),
            "[redacted] [redacted] --verbose plain"
        );
    }

    #[test]
    fn a_secret_flag_with_no_value_takes_no_following_flag() {
        let config = server(&[], &[], &["--token", "--verbose", "--name", "plain"], None);
        assert_eq!(redact(&config, "--verbose plain"), "--verbose plain");
    }

    #[test]
    fn the_longest_secret_is_blanked_whole() {
        let config = server(
            &[("A_TOKEN", "abcdefgh"), ("B_TOKEN", "abc")],
            &[],
            &[],
            None,
        );
        assert_eq!(redact(&config, "abcdefgh abc"), "[redacted] [redacted]");
    }

    #[test]
    fn a_cut_line_that_ends_with_a_secret_prefix_is_blanked() {
        let redaction = Redaction::for_env(&[("DB_PASSWORD", "hunter22xyz")]);
        assert_eq!(redaction.blank_cut_end("value hunter"), "value [redacted]");
        assert_eq!(redaction.blank_cut_end("value hunte"), "value hunte");
        assert_eq!(redaction.blank_cut_end("hunter2 more"), "hunter2 more");
    }

    #[test]
    fn a_cut_line_ending_in_a_partly_written_character_is_blanked() {
        let redaction = Redaction::for_env(&[("DB_PASSWORD", "pässwörd")]);
        assert_eq!(redaction.blank_cut_end("x pässwö\u{FFFD}"), "x [redacted]");
    }

    #[test]
    fn a_plain_value_counts_for_a_cut_line_too() {
        let redaction = Redaction::for_env(&[("REGION", "eu-west-1")]);
        assert_eq!(redaction.blank_cut_end("at eu-west"), "at [redacted]");
        assert_eq!(redaction.blank_cut_end("at eu-"), "at eu-");
    }
}
