/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Skipping redirect pages: a page load to a known redirector
//! (`l.facebook.com/l.php?u=…`, an affiliate click counter, a mail link
//! tracker) goes straight to the address it carries, so the redirector never
//! sees the visit. The lists write these rules with the `urlskip=` option,
//! which adblock-rust 0.12.1 does not parse: it drops such a line whole. This
//! module reads those lines itself (docs/SHIELD.md section 5.7).
//!
//! A rule is a pattern with its options, plus `urlskip=` and steps separated
//! by spaces, applied in order to the page's address:
//!
//! | Step | Does |
//! | --- | --- |
//! | `?name` | the value of the query parameter `name` |
//! | `&n` | the name of the n-th query parameter (from 1), decoded again |
//! | `#` | what follows the first `#` |
//! | `/re/` | the first group the regular expression captures |
//! | `-base64`, `-safebase64` | base64 (or its `-_` form) decoded |
//! | `-uricomponent` | percent escapes decoded |
//! | `+https` | the address with `https://` in front of it |
//! | `-blocked` | skip even when a list would stop the page |
//!
//! The result must be an `http` or `https` address, and differ from the page's
//! own; otherwise nothing happens. An unknown step makes the rule do nothing.
//! The pattern and the other options are matched by a small engine of their
//! own, so `$doc`, `$domain=`, `$match-case` and exceptions (`@@…$urlskip`)
//! behave as they do for every other rule. Only page loads are skipped.

use adblock::lists::{parse_filter, FilterSet, ParseOptions};
use adblock::request::Request;
use adblock::Engine;
use regex::Regex;
use std::collections::HashMap;

/// One step of a rule.
#[derive(Debug)]
enum Step {
    Param(String),
    ParamAt(usize),
    Hash,
    Capture(Regex),
    Base64 { safe: bool },
    UriComponent,
    Https,
}

/// A rule's steps and where it came from.
#[derive(Debug)]
pub struct Skip {
    steps: Vec<Step>,
    /// The steps as written, to drop a directive the lists repeat.
    text: String,
    /// `-blocked`: skip even when a list would stop the page.
    blocked: bool,
    /// The rule as the list wrote it, for the site panel.
    pub rule: String,
    /// The index of the list in the layer's list order.
    pub list: usize,
}

/// Request types whose rules can never apply to a page load.
const OTHER_TYPES: &[&str] = &[
    "script",
    "image",
    "stylesheet",
    "css",
    "xhr",
    "xmlhttprequest",
    "frame",
    "subdocument",
    "media",
    "font",
    "other",
    "ping",
    "websocket",
    "object",
    "popup",
];

/// Splits options at commas that are not escaped with a backslash.
fn split_options(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '\\' if chars.peek() == Some(&',') => {
                current.push(',');
                chars.next();
            }
            ',' => out.push(std::mem::take(&mut current)),
            _ => current.push(c),
        }
    }
    out.push(current);
    out
}

/// A list line with `urlskip=`, as the rule the matcher engine compiles
/// (the line without `urlskip=`, limited to page loads) and the steps.
/// `None` for other lines and for rules that never apply to a page load.
pub fn split_rule(line: &str) -> Option<(String, String)> {
    let line = line.trim();
    if line.starts_with('!') || line.contains("##") || line.contains("#@#") {
        return None;
    }
    // The option, after the `$` that starts the options or a comma.
    let at = line
        .match_indices("urlskip")
        .map(|(i, _)| i)
        .find(|&i| i > 0 && matches!(line.as_bytes()[i - 1], b'$' | b','))?;
    let dollar = line[..at].rfind('$')?;
    let pattern = &line[..dollar];
    let mut steps = None;
    let mut options = Vec::new();
    for option in split_options(&line[dollar + 1..]) {
        if let Some(value) = option.strip_prefix("urlskip=") {
            steps = Some(value.trim().to_string());
        } else if option == "urlskip" {
            // An exception's bare option: the matcher only needs the pattern.
        } else if !option.is_empty() {
            options.push(option);
        }
    }
    let exception = pattern.starts_with("@@");
    let steps = match steps {
        Some(s) if !s.is_empty() => s,
        _ if exception => String::new(),
        _ => return None,
    };
    let name = |o: &String| o.trim_start_matches('~').to_ascii_lowercase();
    let typed = options.iter().any(|o| {
        let n = name(o);
        n == "doc" || n == "document" || n == "all" || OTHER_TYPES.contains(&n.as_str())
    });
    if typed {
        if !options.iter().any(|o| {
            let n = o.to_ascii_lowercase();
            n == "doc" || n == "document" || n == "all"
        }) {
            return None;
        }
    } else {
        options.push("document".into());
    }
    Some((format!("{pattern}${}", options.join(",")), steps))
}

fn parse_steps(text: &str) -> Option<(Vec<Step>, bool)> {
    let mut steps = Vec::new();
    let mut blocked = false;
    for step in text.split(' ').filter(|s| !s.is_empty()) {
        steps.push(match step {
            "#" => Step::Hash,
            "+https" => Step::Https,
            "-base64" => Step::Base64 { safe: false },
            "-safebase64" => Step::Base64 { safe: true },
            "-uricomponent" => Step::UriComponent,
            "-blocked" => {
                blocked = true;
                continue;
            }
            _ if step.len() > 2 && step.starts_with('/') && step.ends_with('/') => {
                Step::Capture(Regex::new(&step[1..step.len() - 1]).ok()?)
            }
            _ if step.len() > 1 && step.starts_with('?') => Step::Param(step[1..].to_string()),
            _ if step.len() > 1 && step.starts_with('&') => {
                Step::ParamAt(step[1..].parse::<usize>().ok().filter(|n| *n > 0)?)
            }
            _ => return None,
        });
    }
    (!steps.is_empty()).then_some((steps, blocked))
}

fn hex(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

/// Percent escapes decoded to bytes; `None` for a broken escape when strict.
fn unescape(text: &str, plus_is_space: bool, strict: bool) -> Option<Vec<u8>> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let b = bytes[i];
        if b == b'%' {
            let pair = bytes
                .get(i + 1)
                .and_then(|h| hex(*h))
                .zip(bytes.get(i + 2).and_then(|l| hex(*l)));
            if let Some((h, l)) = pair {
                out.push(h << 4 | l);
                i += 3;
                continue;
            }
            if strict {
                return None;
            }
        }
        out.push(if plus_is_space && b == b'+' { b' ' } else { b });
        i += 1;
    }
    Some(out)
}

/// A query string's pairs, decoded as `URLSearchParams` decodes them.
fn query_pairs(url: &str) -> Vec<(String, String)> {
    // A `?` in the fragment starts no query.
    let url = url.split('#').next().unwrap_or("");
    let Some(start) = url.find('?') else {
        return Vec::new();
    };
    let query = &url[start + 1..];
    let decode = |s: &str| {
        String::from_utf8_lossy(&unescape(s, true, false).unwrap_or_default()).into_owned()
    };
    query
        .split('&')
        .filter(|p| !p.is_empty())
        .map(|p| match p.split_once('=') {
            Some((k, v)) => (decode(k), decode(v)),
            None => (decode(p), String::new()),
        })
        .collect()
}

/// `atob`: whitespace ignored, padding optional, each byte one character.
fn base64(text: &str, safe: bool) -> Option<String> {
    let mut data: Vec<u8> = text
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .map(|b| match (safe, b) {
            (true, b'-') => b'+',
            (true, b'_') => b'/',
            _ => b,
        })
        .collect();
    if data.len() % 4 == 0 {
        for _ in 0..2 {
            if data.last() == Some(&b'=') {
                data.pop();
            }
        }
    }
    if data.len() % 4 == 1 {
        return None;
    }
    let value = |b: u8| -> Option<u32> {
        Some(match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return None,
        } as u32)
    };
    let mut out = String::with_capacity(data.len() * 3 / 4);
    for chunk in data.chunks(4) {
        let mut n = 0u32;
        for (i, b) in chunk.iter().enumerate() {
            n |= value(*b)? << (18 - 6 * i);
        }
        let bytes = [(n >> 16) as u8, (n >> 8) as u8, n as u8];
        for b in &bytes[..chunk.len() - 1] {
            out.push(*b as char);
        }
    }
    Some(out)
}

/// The result of the steps must be an http or https address with a host.
fn is_web_address(url: &str) -> bool {
    let lower = url.get(..8).unwrap_or(url).to_ascii_lowercase();
    let rest = if lower.starts_with("https://") {
        &url[8..]
    } else if lower.starts_with("http://") {
        &url[7..]
    } else {
        return false;
    };
    let host_end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    host_end > 0 && !url.chars().any(|c| c.is_control() || c == ' ')
}

impl Skip {
    /// The address this rule sends the page to, if any.
    fn target(&self, url: &str) -> Option<String> {
        let mut out = url.to_string();
        for step in &self.steps {
            out = match step {
                Step::Param(name) => {
                    let value = query_pairs(&out).into_iter().find(|(k, _)| k == name)?.1;
                    value.replace(' ', "%20")
                }
                Step::ParamAt(n) => {
                    let key = query_pairs(&out).into_iter().nth(n - 1)?.0;
                    String::from_utf8(unescape(&key, false, true)?).ok()?
                }
                Step::Hash => out.split_once('#').map(|(_, h)| h.to_string())?,
                Step::Capture(re) => re.captures(&out)?.get(1)?.as_str().to_string(),
                Step::Base64 { safe } => base64(&out, *safe)?,
                Step::UriComponent => String::from_utf8(unescape(&out, false, true)?).ok()?,
                Step::Https => {
                    let lower = out.to_ascii_lowercase();
                    let rest = if lower.starts_with("https://") {
                        &out[8..]
                    } else if lower.starts_with("http://") {
                        &out[7..]
                    } else {
                        &out[..]
                    };
                    let scheme = rest.find("://").is_some_and(|i| {
                        i > 0
                            && rest[..i]
                                .chars()
                                .all(|c| c.is_alphanumeric() || c == '-' || c == '_')
                    });
                    if scheme {
                        return None;
                    }
                    format!("https://{rest}")
                }
            };
        }
        (is_web_address(&out) && out != url).then_some(out)
    }
}

/// One matcher rule and every distinct set of steps written for it.
struct Matcher {
    /// An engine with this rule alone, to ask whether it matches a page the
    /// layer's engine reported another rule for.
    engine: Engine,
    skips: Vec<Skip>,
}

/// The `urlskip=` rules of a layer's lists.
pub struct Skips {
    /// Every matcher rule with the exceptions, for the first answer.
    engine: Option<Engine>,
    matchers: Vec<Matcher>,
    // The matcher rule's text -> its index in `matchers`. The engine reports
    // the text of the rule that matched.
    index: HashMap<String, usize>,
    count: usize,
}

/// An engine over these rules. Not optimized: the optimizer joins rules, and
/// each rule's text must come back as written.
fn engine(text: &str) -> Engine {
    let mut set = FilterSet::new(true);
    set.add_filter_list(text, ParseOptions::default());
    Engine::from_filter_set(set, false)
}

impl Skips {
    /// Reads the `urlskip=` lines of the lists, in order; `lists` gives
    /// each list's text. A line whose steps or options cannot be read is left
    /// out.
    pub fn build<'a>(lists: impl Iterator<Item = &'a str>) -> Skips {
        let mut matchers: Vec<Matcher> = Vec::new();
        let mut index: HashMap<String, usize> = HashMap::new();
        let mut count = 0;
        let mut text = String::new();
        for (list, body) in lists.enumerate() {
            for line in body.lines().filter(|l| l.contains("urlskip")) {
                let Some((matcher, steps)) = split_rule(line) else {
                    continue;
                };
                // adblock-rust 0.12.1 refuses some options (`to=`); such a
                // rule would never match, so it is not counted either.
                if parse_filter(&matcher, true, ParseOptions::default()).is_err() {
                    continue;
                }
                if !matcher.starts_with("@@") {
                    let Some((parsed, blocked)) = parse_steps(&steps) else {
                        continue;
                    };
                    let at = *index.entry(matcher.clone()).or_insert_with(|| {
                        matchers.push(Matcher {
                            engine: engine(&matcher),
                            skips: Vec::new(),
                        });
                        matchers.len() - 1
                    });
                    let skips = &mut matchers[at].skips;
                    if skips.iter().any(|s| s.text == steps) {
                        continue;
                    }
                    skips.push(Skip {
                        steps: parsed,
                        text: steps,
                        blocked,
                        rule: line.trim().to_string(),
                        list,
                    });
                    count += 1;
                }
                text.push_str(&matcher);
                text.push('\n');
            }
        }
        Skips {
            engine: (count > 0).then(|| engine(&text)),
            matchers,
            index,
            count,
        }
    }

    /// How many rules were read.
    pub fn len(&self) -> usize {
        self.count
    }

    pub fn is_empty(&self) -> bool {
        self.count == 0
    }

    /// The rule that skips this page load and where it goes. `blocked` says
    /// whether a list would stop the page.
    pub fn find(&self, request: &Request, blocked: bool) -> Option<(&Skip, String)> {
        let result = self.engine.as_ref()?.check_network_request(request);
        if !result.matched || result.exception.is_some() {
            return None;
        }
        // The engine names one matching rule; when none of its steps lead
        // anywhere, every other rule that matches the page gets its turn.
        let first = self.index.get(result.filter?.trim()).copied();
        let others = (0..self.matchers.len())
            .filter(|&i| Some(i) != first)
            .filter(|&i| {
                self.matchers[i]
                    .engine
                    .check_network_request(request)
                    .matched
            });
        first.into_iter().chain(others).find_map(|i| {
            self.matchers[i]
                .skips
                .iter()
                .filter(|skip| !blocked || skip.blocked)
                .find_map(|skip| Some((skip, skip.target(&request.url)?)))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn skip(steps: &str) -> Skip {
        let (steps, blocked) = parse_steps(steps).expect("steps");
        Skip {
            steps,
            text: String::new(),
            blocked,
            rule: String::new(),
            list: 0,
        }
    }

    #[test]
    fn splits_the_matcher_from_the_steps() {
        assert_eq!(
            split_rule("||l.facebook.com/l.php?u=$doc,urlskip=?u"),
            Some(("||l.facebook.com/l.php?u=$doc".into(), "?u".into()))
        );
        assert_eq!(
            split_rule("||url.roderurl.info/st?$urlskip=?url"),
            Some(("||url.roderurl.info/st?$document".into(), "?url".into()))
        );
        assert_eq!(
            split_rule("||a.example/r?$urlskip=?u +https,doc,1p"),
            Some(("||a.example/r?$doc,1p".into(), "?u +https".into()))
        );
        // A comma inside a regular expression is escaped.
        assert_eq!(
            split_rule(r"||a.example/x$doc,urlskip=/x(\d{2\,3})/"),
            Some(("||a.example/x$doc".into(), r"/x(\d{2,3})/".into()))
        );
        // A rule for media never applies to a page load.
        assert_eq!(
            split_rule("/x.mp3^$media,domain=a.example,urlskip=/(y)/ +https"),
            None
        );
        assert_eq!(split_rule("! ||a.example/r?$doc,urlskip=?u"), None);
        assert_eq!(split_rule("||a.example^$doc"), None);
        assert_eq!(
            split_rule("@@||a.example^$urlskip"),
            Some(("@@||a.example^$document".into(), String::new()))
        );
    }

    #[test]
    fn query_steps() {
        assert_eq!(
            skip("?u")
                .target("https://l.example/l.php?x=1&u=https%3A%2F%2Fb.example%2Fp%3Fq%3D1&h=2"),
            Some("https://b.example/p?q=1".into())
        );
        assert_eq!(skip("?u").target("https://l.example/l.php?x=1"), None);
        // Spaces from "+" come back as %20, as uBlock Origin writes them.
        assert_eq!(
            skip("?u").target("https://l.example/?u=https://b.example/a+b"),
            Some("https://b.example/a%20b".into())
        );
        assert_eq!(
            skip("&1 -base64").target("https://m.example/go?aHR0cHM6Ly9iLmV4YW1wbGUvcA=="),
            Some("https://b.example/p".into())
        );
        assert_eq!(skip("&2").target("https://m.example/go?a"), None);
    }

    #[test]
    fn decoding_steps() {
        assert_eq!(
            skip("?to -base64").target("https://s.example/r?to=aHR0cHM6Ly9iLmV4YW1wbGUv"),
            Some("https://b.example/".into())
        );
        assert_eq!(
            skip("?to -safebase64").target("https://s.example/r?to=aHR0cHM6Ly9iLmV4YW1wbGUvP3g-eQ"),
            Some("https://b.example/?x>y".into())
        );
        assert_eq!(
            skip("?to -base64").target("https://s.example/r?to=@@@"),
            None
        );
        assert_eq!(
            skip(r"/\/CL0\/(http.*?)\/\d\// -uricomponent")
                .target("https://click.example/CL0/https:%2F%2Fb.example%2Fp/1/abc"),
            Some("https://b.example/p".into())
        );
        assert_eq!(
            skip("-uricomponent").target("https://a.example/%E0%A4%A"),
            None
        );
        assert_eq!(
            skip("?url +https").target("https://p.example/x?a=1&url=http://b.example/y"),
            Some("https://b.example/y".into())
        );
        assert_eq!(
            skip("?url +https").target("https://p.example/x?url=b.example/y"),
            Some("https://b.example/y".into())
        );
        assert_eq!(
            skip("?url +https").target("https://p.example/x?url=ftp://b.example/"),
            None
        );
        assert_eq!(
            skip("#").target("https://r.example/go#https://b.example/"),
            Some("https://b.example/".into())
        );
    }

    #[test]
    fn only_web_addresses_and_known_steps() {
        assert_eq!(
            skip("?u").target("https://l.example/?u=javascript:alert(1)"),
            None
        );
        assert_eq!(
            skip("?u").target("https://l.example/?u=data:text/html,x"),
            None
        );
        assert_eq!(skip("?u").target("https://l.example/?u=https://"), None);
        assert!(parse_steps("?u -rot13").is_none());
        assert!(parse_steps("/(unclosed/").is_none());
        assert!(parse_steps("&0").is_none());
        assert!(parse_steps("-blocked").is_none());
        assert!(skip("?u -blocked").blocked);
    }

    #[test]
    fn a_query_in_the_fragment_is_no_query() {
        let nested = "https%3A%2F%2Fnested.example%2F%23%3Fu%3Dhttps%3A%2F%2Fdest.example%2F";
        assert_eq!(
            skip("?outer ?u").target(&format!("https://r.example/?outer={nested}")),
            None
        );
        assert_eq!(
            skip("?u").target("https://r.example/?u=https://b.example/#?u=https://c.example/"),
            Some("https://b.example/".into())
        );
        assert_eq!(
            skip("&1").target("https://r.example/#?https://c.example/"),
            None
        );
    }

    fn find(skips: &Skips, url: &str, blocked: bool) -> Option<String> {
        let request = Request::new(url, url, "document").expect("request");
        skips.find(&request, blocked).map(|(_, target)| target)
    }

    #[test]
    fn every_matching_directive_gets_its_turn() {
        let skips = Skips::build(
            ["||r.example^$doc,urlskip=?first\n\
                 ||r.example^$doc,urlskip=?second\n\
                 ||r.example^$doc,urlskip=?second\n\
                 ||m.example^$doc,urlskip=?first\n\
                 ||m.example^$doc,1p,urlskip=?second\n\
                 ||b.example^$doc,urlskip=?first\n\
                 ||b.example^$doc,1p,urlskip=?second -blocked"]
            .into_iter(),
        );
        assert_eq!(skips.len(), 6);
        let dest = "https%3A%2F%2Fdest.example%2F";
        for host in ["r", "m"] {
            assert_eq!(
                find(
                    &skips,
                    &format!("https://{host}.example/?second={dest}"),
                    false
                ),
                Some("https://dest.example/".into())
            );
            assert_eq!(
                find(
                    &skips,
                    &format!("https://{host}.example/?first={dest}"),
                    false
                ),
                Some("https://dest.example/".into())
            );
        }
        // Only the directive with -blocked skips a page a list would stop.
        let url = format!("https://b.example/?first={dest}&second={dest}");
        assert_eq!(
            find(&skips, &url, true),
            Some("https://dest.example/".into())
        );
        assert_eq!(
            find(&skips, &format!("https://b.example/?first={dest}"), true),
            None
        );
    }
}
