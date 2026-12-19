/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Checks a bundle's canaries against its lists before it is signed, as
//! Sadim checks them before it installs a bundle (`failedCanaries` in
//! SadimShieldRules.sys.mjs): every `block` request is stopped, every
//! `allow` request is not. A `block` canary that names a list is checked
//! only when that list is in the folder.
//!
//! cargo run --release --example canaries -- <bundle or lists dir> <canaries.json>
//!
//! A folder with `manifest.payload.json` (what tools/build.mjs writes) is
//! read as Sadim reads a bundle: each list with its category and trust, so a
//! page is stopped only as the browser would stop it (a dangerous list or a
//! harmful list; section 5.3 of docs/SHIELD.md). Any other folder's `<id>.txt`
//! files are read as ad lists. Every list is compiled, as at the Strict
//! level, which holds the most.
//!
//! Prints one line per canary and exits 1 when one fails.

#[path = "common/resolver.rs"]
mod resolver;

use adblock::url_parser::set_domain_resolver;
use resolver::NaiveResolver;
use sadim_shield_core::{Category, ListInput, Shield};
use serde::Deserialize;
use std::path::Path;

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

/// A list as a bundle's manifest names it.
#[derive(Deserialize)]
struct BundleList {
    id: String,
    category: String,
    path: String,
    #[serde(default)]
    trusted: bool,
}

#[derive(Deserialize)]
struct Bundle {
    lists: Vec<BundleList>,
}

/// The lists of a built bundle, or the `<id>.txt` files of a folder.
fn read_lists(dir: &Path) -> Vec<ListInput> {
    let manifest = dir.join("manifest.payload.json");
    if manifest.exists() {
        let bundle: Bundle =
            serde_json::from_str(&std::fs::read_to_string(&manifest).expect("manifest"))
                .expect("manifest JSON");
        return bundle
            .lists
            .into_iter()
            .map(|l| ListInput {
                text: std::fs::read_to_string(dir.join(&l.path)).expect("list"),
                category: Category::parse(&l.category).expect("category"),
                trusted: l.trusted,
                id: l.id,
            })
            .collect();
    }
    let mut lists = Vec::new();
    for entry in std::fs::read_dir(dir).expect("lists dir") {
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
    lists
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() != 3 {
        eprintln!("usage: canaries <bundle or lists dir> <canaries.json>");
        std::process::exit(2);
    }
    let _ = set_domain_resolver(Box::new(NaiveResolver));
    let canaries: Canaries =
        serde_json::from_str(&std::fs::read_to_string(&args[2]).expect("canaries"))
            .expect("canaries JSON");

    let lists = read_lists(Path::new(&args[1]));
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
