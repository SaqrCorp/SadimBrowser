/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Dangerous sites: phishing hosts and links from public reports
//! (docs/SHIELD.md section 12). They are not filter rules, so they do not go
//! through adblock-rust: a page load is looked up by its host, each parent of
//! its host, and its exact address, all on the device.
//!
//! A dangerous list has one entry a line:
//!
//! - a host, such as `login-example.net`: the host and every host under it;
//! - `=` and 16 hex digits: the first 8 bytes of SHA-256 of one link's key
//!   ([`link_key`]), for a link on a host the list does not name whole.
//!   shield/tools/dangerous.mjs writes the same hash.
//!
//! Lines starting with `#` or `!` are comments. Anything else is skipped.
//! Hosts and links are kept as 64-bit hashes in sorted arrays: about 10
//! bytes an entry, not the text.

use sha2::{Digest, Sha256};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};

/// A link without its scheme and fragment: the host in lower case, then the
/// path and query as the browser wrote them. A bare `/` path is dropped, so
/// `https://a.example/` and `http://a.example` are the same link. `None` for
/// anything but http and https.
pub fn link_key(url: &str) -> Option<String> {
    let at = url.find("://")?;
    let scheme = url[..at].to_ascii_lowercase();
    if scheme != "http" && scheme != "https" {
        return None;
    }
    let rest = &url[at + 3..];
    let rest = rest.split('#').next().unwrap_or("");
    let split = rest.find(['/', '?']).unwrap_or(rest.len());
    let (authority, tail) = rest.split_at(split);
    let host = authority
        .rsplit('@')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    if host.is_empty() {
        return None;
    }
    let tail = if tail == "/" { "" } else { tail };
    Some(format!("{host}{tail}"))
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
    /// The host it names, or `link` for an exact link.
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

    /// Looks up a page load: its host and each parent of it, then its link.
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
        let key = link_key(url)?;
        let i = self.links.find(link_hash(&key))?;
        Some(DangerMatch {
            list: self.ids[i].clone(),
            entry: "link".into(),
        })
    }
}
