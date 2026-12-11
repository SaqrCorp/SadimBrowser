/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Measures the dangerous-site lookup on real cleaned lists
//! (docs/SHIELD.md section 12.4): build time, resident memory before and
//! after, and time per page load.
//!
//! cargo run --release --example danger -- <hosts.txt> <links.txt> <pages.txt>
//!
//! The lists are shield/tools/dangerous.mjs's output; `pages.txt` has one
//! address a line, looked up by its host and its link as a top-level load
//! is. Prints JSON.

use sadim_shield_core::DangerSet;
use std::time::Instant;

fn rss_kib() -> u64 {
    std::fs::read_to_string("/proc/self/status")
        .ok()
        .and_then(|s| {
            s.lines()
                .find(|l| l.starts_with("VmRSS:"))
                .and_then(|l| l.split_whitespace().nth(1)?.parse().ok())
        })
        .unwrap_or(0)
}

fn host_of(url: &str) -> &str {
    let rest = url.split_once("://").map(|p| p.1).unwrap_or(url);
    let end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let authority = &rest[..end];
    let host = authority.rsplit('@').next().unwrap_or("");
    host.split(':').next().unwrap_or("")
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let hosts = std::fs::read_to_string(&args[1]).expect("hosts");
    let links = std::fs::read_to_string(&args[2]).expect("links");
    let pages = std::fs::read_to_string(&args[3]).expect("pages");
    let pages: Vec<&str> = pages.lines().filter(|l| !l.is_empty()).collect();

    let before = rss_kib();
    let start = Instant::now();
    let set = DangerSet::build([("hosts", hosts.as_str()), ("links", links.as_str())]);
    let build_ms = start.elapsed().as_secs_f64() * 1e3;
    let after = rss_kib();

    let rounds = 20;
    let mut matched = 0;
    let start = Instant::now();
    for _ in 0..rounds {
        matched = 0;
        for url in &pages {
            if set.find(host_of(url), url).is_some() {
                matched += 1;
            }
        }
    }
    let per_lookup_ns = start.elapsed().as_secs_f64() * 1e9 / (rounds * pages.len()) as f64;

    println!(
        "{{\"hosts\": {}, \"links\": {}, \"build_ms\": {:.1}, \"rss_before_kib\": {}, \"rss_after_kib\": {}, \"pages\": {}, \"matched\": {}, \"lookup_ns\": {:.0}}}",
        set.hosts(),
        set.links(),
        build_ms,
        before,
        after,
        pages.len(),
        matched,
        per_lookup_ns
    );
}
