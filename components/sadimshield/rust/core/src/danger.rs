/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Dangerous sites: phishing hosts and links from public reports
//! (docs/SHIELD.md section 12). They are not filter rules, so they do not go
//! through adblock-rust: a page load is looked up by its host, each parent of
//! its host, and the URL expressions of its address (host suffixes by path
//! prefixes, [`url_expressions`]), all on the device.
//!
//! A dangerous list has one entry a line:
//!
//! - a host, such as `login-example.net`: the host and every host under it;
//! - `=` and 16 hex digits: the first 8 bytes of SHA-256 of one URL
//!   expression ([`link_key`] and [`url_expressions`]), for a link on a host
//!   the list does not name whole. shield/tools/dangerous.mjs writes the same
//!   hash.
//!
//! Lines starting with `#` or `!` are comments. Anything else is skipped.
//! Hosts and links are kept as 64-bit hashes in sorted arrays: about 10
//! bytes an entry, not the text.

use sha2::{Digest, Sha256};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};

/// The most expressions one address makes: five host strings by six path
/// strings, as Safe Browsing's URL hashing document sets out.
pub const MAX_EXPRESSIONS: usize = 30;
/// Most hosts tried: the exact host and up to four suffixes of it.
const MAX_HOST_SUFFIXES: usize = 4;
/// Most path prefixes tried: the root and up to three directories below it.
const MAX_PATH_PREFIXES: usize = 4;

/// An address cut into what the expressions use: no scheme, user, port or
/// fragment.
struct Page {
    host: String,
    /// Starts with `/`, runs of `/` made one.
    path: String,
    /// What follows the first `?`, when there is a `?`.
    query: Option<String>,
}

/// The host of an authority (`user@host:port`): lower case, no port, no
/// leading, trailing or repeated dots. A `[v6]` address stays as written.
fn authority_host(authority: &str) -> Option<String> {
    let authority = authority.rsplit('@').next().unwrap_or("");
    if authority.starts_with('[') {
        let end = authority.find(']')?;
        return Some(authority[..=end].to_ascii_lowercase());
    }
    let host = authority.split(':').next().unwrap_or("");
    let mut out = String::with_capacity(host.len());
    let mut after_dot = true;
    for c in host.chars() {
        if c == '.' {
            if !after_dot {
                out.push('.');
            }
            after_dot = true;
        } else {
            out.push(c.to_ascii_lowercase());
            after_dot = false;
        }
    }
    let out = out.trim_end_matches('.');
    (!out.is_empty()).then(|| out.to_owned())
}

fn parse(url: &str) -> Option<Page> {
    // Safe Browsing drops tab, CR and LF before anything else.
    let url: String = url
        .chars()
        .filter(|c| !matches!(c, '\t' | '\r' | '\n'))
        .collect();
    let at = url.find("://")?;
    let scheme = url[..at].to_ascii_lowercase();
    if scheme != "http" && scheme != "https" {
        return None;
    }
    let rest = &url[at + 3..];
    let rest = rest.split('#').next().unwrap_or("");
    let split = rest.find(['/', '?']).unwrap_or(rest.len());
    let (authority, tail) = rest.split_at(split);
    let host = authority_host(authority)?;
    let (path, query) = match tail.split_once('?') {
        Some((path, query)) => (path, Some(query.to_owned())),
        None => (tail, None),
    };
    let mut collapsed = String::with_capacity(path.len() + 1);
    for c in path.chars() {
        if c != '/' || !collapsed.ends_with('/') {
            collapsed.push(c);
        }
    }
    if collapsed.is_empty() {
        collapsed.push('/');
    }
    Some(Page {
        host,
        path: collapsed,
        query,
    })
}

/// One expression: the host, then the path and query. A bare `/` path with no
/// query is dropped, so `https://a.example/` and `http://a.example` give the
/// same `a.example`.
fn expression(host: &str, path: &str, query: Option<&str>) -> String {
    let mut out = String::with_capacity(host.len() + path.len() + 1);
    out.push_str(host);
    if path != "/" || query.is_some() {
        out.push_str(path);
    }
    if let Some(query) = query {
        out.push('?');
        out.push_str(query);
    }
    out
}

fn is_ip(host: &str) -> bool {
    if host.starts_with('[') {
        return true;
    }
    let mut parts = 0;
    for part in host.split('.') {
        parts += 1;
        if part.is_empty() || part.len() > 3 || !part.bytes().all(|b| b.is_ascii_digit()) {
            return false;
        }
    }
    parts == 4
}

/// The exact host, then up to four suffixes of it: starting from its last
/// five labels and dropping the first label each time, never down to a
/// single label. An IP address has no suffixes.
fn host_strings(host: &str) -> Vec<&str> {
    let mut out = vec![host];
    if is_ip(host) {
        return out;
    }
    let mut starts = vec![0];
    starts.extend(host.match_indices('.').map(|(i, _)| i + 1));
    let labels = starts.len();
    let first = labels.saturating_sub(MAX_HOST_SUFFIXES + 1);
    for &start in &starts[first..labels.saturating_sub(1)] {
        if start != 0 {
            out.push(&host[start..]);
        }
    }
    out
}

/// The exact path with its query, the exact path alone, then the paths from
/// the root down, each up to a `/`: at most six.
fn path_strings<'a>(path: &'a str, query: Option<&'a str>) -> Vec<(&'a str, Option<&'a str>)> {
    let mut out = Vec::with_capacity(6);
    if query.is_some() {
        out.push((path, query));
    }
    out.push((path, None));
    let slashes = path.match_indices('/').map(|(i, _)| i);
    for i in slashes.take(MAX_PATH_PREFIXES) {
        let prefix = &path[..=i];
        if prefix != path {
            out.push((prefix, None));
        }
    }
    out
}

/// The expressions Safe Browsing's URL hashing document sets out for an
/// address, in its order: each host string (the exact host first) with each
/// path string (the exact path and query first), at most
/// [`MAX_EXPRESSIONS`]. `a.b.c/1/2.html?q` gives `a.b.c/1/2.html?q`,
/// `a.b.c/1/2.html`, `a.b.c`, `a.b.c/1/`, then the same four on `b.c`. The
/// scheme, user, port and fragment are left out. Empty for anything but http
/// and https. tests/shield/vectors/url-expressions.json has the shared cases,
/// and shield/tools/dangerous.mjs `urlExpressions` makes the same list.
///
/// Not done: Safe Browsing's repeated percent-unescape, so a link written
/// with extra escapes names a different path than its plain form. Gecko's
/// address and WHATWG's parser, which the list builder uses, have already
/// resolved `.` and `..` segments, lower-cased and punycoded the host.
pub fn url_expressions(url: &str) -> Vec<String> {
    let Some(page) = parse(url) else {
        return Vec::new();
    };
    let paths = path_strings(&page.path, page.query.as_deref());
    let mut out = Vec::with_capacity(MAX_EXPRESSIONS);
    for host in host_strings(&page.host) {
        for &(path, query) in &paths {
            out.push(expression(host, path, query));
        }
    }
    out
}

/// The exact link of an address, its first expression: the host in lower
/// case, then the path and query as the browser wrote them. `None` for
/// anything but http and https.
pub fn link_key(url: &str) -> Option<String> {
    let page = parse(url)?;
    Some(expression(&page.host, &page.path, page.query.as_deref()))
}

/// The hash a list writes for a link key: the first 8 bytes of its SHA-256.
pub fn link_hash(key: &str) -> u64 {
    let digest = Sha256::digest(key.as_bytes());
    let mut first = [0u8; 8];
    first.copy_from_slice(&digest[..8]);
    u64::from_be_bytes(first)
}

fn host_hash(host: &str) -> u64 {
    let mut h = DefaultHasher::new();
    host.hash(&mut h);
    h.finish()
}

/// A host as a list may name it: lower case, no trailing dot, at least two
/// labels, letters, digits, `-`, `_` and `.` only.
fn clean_host(line: &str) -> Option<String> {
    let host = line.trim_end_matches('.').to_ascii_lowercase();
    let ok = host.contains('.')
        && !host.starts_with('.')
        && !host.contains("..")
        && host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.');
    ok.then_some(host)
}

#[derive(Default)]
struct Sorted {
    hashes: Vec<u64>,
    lists: Vec<u16>,
}

impl Sorted {
    fn from_pairs(mut pairs: Vec<(u64, u16)>) -> Sorted {
        // Stable sort: the first list to name an entry is credited with it.
        pairs.sort_by_key(|p| p.0);
        pairs.dedup_by_key(|p| p.0);
        Sorted {
            hashes: pairs.iter().map(|p| p.0).collect(),
            lists: pairs.iter().map(|p| p.1).collect(),
        }
    }

    fn find(&self, hash: u64) -> Option<usize> {
        let at = self.hashes.binary_search(&hash).ok()?;
        Some(self.lists[at] as usize)
    }
}

/// What a dangerous list matched.
#[derive(Debug, PartialEq, Eq)]
pub struct DangerMatch {
    /// The id of the list.
    pub list: String,
    /// The host it names, or `link` for a listed link or directory.
    pub entry: String,
}

/// Every dangerous list of a bundle, looked up together.
#[derive(Default)]
pub struct DangerSet {
    ids: Vec<String>,
    hosts: Sorted,
    links: Sorted,
}

impl DangerSet {
    /// `lists` is (id, text) for each dangerous list, in bundle order.
    pub fn build<'a>(lists: impl IntoIterator<Item = (&'a str, &'a str)>) -> DangerSet {
        let mut ids = Vec::new();
        let mut hosts = Vec::new();
        let mut links = Vec::new();
        for (i, (id, text)) in lists.into_iter().enumerate() {
            let index = u16::try_from(i).unwrap_or(u16::MAX);
            ids.push(id.to_owned());
            for line in text.lines() {
                let line = line.trim();
                if line.is_empty() || line.starts_with('#') || line.starts_with('!') {
                    continue;
                }
                if let Some(hex) = line.strip_prefix('=') {
                    if hex.len() == 16 {
                        if let Ok(hash) = u64::from_str_radix(hex, 16) {
                            links.push((hash, index));
                        }
                    }
                    continue;
                }
                if let Some(host) = clean_host(line) {
                    hosts.push((host_hash(&host), index));
                }
            }
        }
        DangerSet {
            ids,
            hosts: Sorted::from_pairs(hosts),
            links: Sorted::from_pairs(links),
        }
    }

    pub fn hosts(&self) -> usize {
        self.hosts.hashes.len()
    }

    pub fn links(&self) -> usize {
        self.links.hashes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.hosts() == 0 && self.links() == 0
    }

    /// Looks up a page load: its host and each parent of it, then the URL
    /// expressions of its address, so a listed link also names the same page
    /// under other queries, and a listed directory names what is under it.
    pub fn find(&self, host: &str, url: &str) -> Option<DangerMatch> {
        if self.is_empty() {
            return None;
        }
        let host = host.trim_end_matches('.').to_ascii_lowercase();
        let mut rest = host.as_str();
        loop {
            if let Some(i) = self.hosts.find(host_hash(rest)) {
                return Some(DangerMatch {
                    list: self.ids[i].clone(),
                    entry: rest.to_owned(),
                });
            }
            match rest.find('.') {
                Some(dot) => rest = &rest[dot + 1..],
                None => break,
            }
        }
        if self.links.hashes.is_empty() {
            return None;
        }
        url_expressions(url)
            .iter()
            .find_map(|key| self.links.find(link_hash(key)))
            .map(|i| DangerMatch {
                list: self.ids[i].clone(),
                entry: "link".into(),
            })
    }
}
