/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Measures the engine on real lists: build time, compiled size, resident
//! memory before and after, and time per request over a request log.
//!
//! cargo run --release --example measure -- <lists dir> <requests.tsv> [debug]
//!
//! `<lists dir>` holds `*.txt` lists (and optionally `resources.json`);
//! `requests.tsv` has `url<TAB>source<TAB>type` per line. Prints JSON. The
//! time per request includes parsing both addresses, which Gecko does not
//! repeat (it calls `Shield::check` with parsed parts), so it is an upper
//! bound.

use adblock::url_parser::set_domain_resolver;
use sadim_shield_core::{Category, ListInput, Shield};
use std::time::Instant;

#[path = "common/resolver.rs"]
mod resolver;
use resolver::NaiveResolver;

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

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let dir = &args[1];
    let requests = std::fs::read_to_string(&args[2]).expect("requests");
    let debug = args.get(3).map(|a| a == "debug").unwrap_or(false);
    let _ = set_domain_resolver(Box::new(NaiveResolver));

    let mut lists = Vec::new();
    let mut names: Vec<_> = std::fs::read_dir(dir)
        .unwrap()
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().map(|x| x == "txt").unwrap_or(false))
        .collect();
    names.sort();
    for path in &names {
        lists.push(ListInput {
            id: path.file_stem().unwrap().to_string_lossy().into(),
            category: Category::Ads,
            text: std::fs::read_to_string(path).unwrap(),
            trusted: true,
        });
    }
    let resources = std::fs::read_to_string(format!("{dir}/resources.json")).ok();

    let before = rss_kib();
    let t = Instant::now();
    let shield = Shield::build(&lists, &[], resources.as_deref(), debug).expect("build");
    let build_ms = t.elapsed().as_secs_f64() * 1000.0;
    drop(lists);
    let after = rss_kib();

    let parsed: Vec<(&str, &str, &str)> = requests
        .lines()
        .filter_map(|l| {
            let mut it = l.split('\t');
            Some((it.next()?, it.next()?, it.next()?))
        })
        .collect();
    let mut blocked = 0;
    // One pass to warm regex caches, then the timed passes.
    for (u, s, ty) in &parsed {
        shield.check_url(u, s, ty);
    }
    let mut times = Vec::with_capacity(parsed.len());
    let passes = 5;
    for _ in 0..passes {
        for (u, s, ty) in &parsed {
            let t = Instant::now();
            let v = shield.check_url(u, s, ty);
            times.push(t.elapsed().as_nanos() as f64 / 1000.0);
            if v.block {
                blocked += 1;
            }
        }
    }
    times.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let pct = |p: f64| times[((times.len() as f64 - 1.0) * p) as usize];
    let t = Instant::now();
    let c = shield.cosmetic("https://www.youm7.com/");
    let cosmetic_us = t.elapsed().as_nanos() as f64 / 1000.0;
    let after_checks = rss_kib();
    println!(
        "{{\"debug\":{debug},\"lists\":{},\"rules_bytes\":{},\"engine_bytes\":{},\"indexed_rules\":{},\"build_ms\":{build_ms:.0},\"rss_before_kib\":{before},\"rss_after_build_kib\":{after},\"rss_after_checks_kib\":{after_checks},\"requests\":{},\"blocked_per_pass\":{},\"us_median\":{:.2},\"us_p90\":{:.2},\"us_p99\":{:.2},\"us_mean\":{:.2},\"cosmetic_us\":{cosmetic_us:.0},\"cosmetic_hide\":{}}}",
        shield.stats().lists,
        shield.stats().rules_bytes,
        shield.stats().engine_bytes,
        shield.stats().indexed_rules,
        parsed.len(),
        blocked / passes,
        pct(0.5),
        pct(0.9),
        pct(0.99),
        times.iter().sum::<f64>() / times.len() as f64,
        c.hide.len()
    );
}
