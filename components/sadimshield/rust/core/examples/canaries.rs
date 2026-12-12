/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Checks a bundle's canaries against its lists before it is signed, as
//! Sadim checks them before it installs a bundle (`failedCanaries` in
//! SadimShieldRules.sys.mjs): every `block` request is stopped, every
//! `allow` request is not. A `block` canary that names a list is checked
//! only when that list is in the folder.
//!
//! cargo run --release --example canaries -- <lists dir> <canaries.json>
//!
//! Prints one line per canary and exits 1 when one fails.

#[path = "common/resolver.rs"]
mod resolver;

use adblock::url_parser::set_domain_resolver;
use resolver::NaiveResolver;
use sadim_shield_core::{Category, ListInput, Shield};
use serde::Deserialize;

#[derive(Deserialize)]
struct Canary {
    list: Option<String>,
    url: String,
    source: String,
    #[serde(rename = "type")]
    request_type: String,
}

#[derive(Deserialize)]
struct Canaries {
    block: Vec<Canary>,
    allow: Vec<Canary>,
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() != 3 {
        eprintln!("usage: canaries <lists dir> <canaries.json>");
        std::process::exit(2);
    }
    let _ = set_domain_resolver(Box::new(NaiveResolver));
    let canaries: Canaries =
        serde_json::from_str(&std::fs::read_to_string(&args[2]).expect("canaries"))
            .expect("canaries JSON");

    let mut lists = Vec::new();
    for entry in std::fs::read_dir(&args[1]).expect("lists dir") {
        let path = entry.expect("entry").path();
        if path.extension().map(|x| x == "txt").unwrap_or(false) {
            lists.push(ListInput {
                id: path.file_stem().unwrap().to_string_lossy().into(),
                category: Category::Ads,
                text: std::fs::read_to_string(&path).expect("list"),
                trusted: false,
            });
        }
    }
    let ids: Vec<String> = lists.iter().map(|l| l.id.clone()).collect();
    let shield = Shield::build(&lists, &[], None, true).expect("build");

    let mut failed = 0;
    for c in &canaries.block {
        if let Some(list) = &c.list {
            if !ids.contains(list) {
                println!("skip     {} ({list} not in the folder)", c.url);
                continue;
            }
        }
        let v = shield.check_url(&c.url, &c.source, &c.request_type);
        if v.block {
            println!(
                "blocked  {} by {} in {}",
                c.url,
                v.rule.as_deref().unwrap_or("?"),
                v.list.as_deref().unwrap_or("?")
            );
        } else {
            failed += 1;
            println!("FAIL     {} is not blocked", c.url);
        }
    }
    for c in &canaries.allow {
        let v = shield.check_url(&c.url, &c.source, &c.request_type);
        if v.block {
            failed += 1;
            println!(
                "FAIL     {} is blocked by {} in {}",
                c.url,
                v.rule.as_deref().unwrap_or("?"),
                v.list.as_deref().unwrap_or("?")
            );
        } else {
            println!("allowed  {}", c.url);
        }
    }
    if failed > 0 {
        std::process::exit(1);
    }
}
