/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! SShield's engine set over Brave's adblock-rust 0.12.1, the copy
//! Firefox ESR 153 vendors.
//!
//! A [`SShield`] holds two layers: the lists of the installed bundle, and the
//! emergency rules, which are published apart so a serious rule reaches users
//! within minutes without a whole bundle (docs/SHIELD.md section 6). Both are
//! built off the main thread and swapped in whole by the caller, so a lookup
//! never sees half an update.
//!
//! Dangerous-site lists (phishing hosts and links) are not filter rules: they
//! go to a [`DangerSet`], looked up only for page loads (`danger.rs`).
//!
//! This crate knows nothing about XPCOM; `../ffi` wraps it for Gecko. Its
//! tests run with `cargo test` outside a Firefox tree.

use adblock::blocker::BlockerResult;
use adblock::lists::{FilterSet, ParseOptions};
use adblock::request::{Request, RequestType};
use adblock::resources::{PermissionMask, Resource};
use adblock::Engine;
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::collections::HashSet;
use std::hash::{Hash, Hasher};

mod danger;
pub use danger::{link_hash, link_key, url_expressions, DangerMatch, DangerSet, MAX_EXPRESSIONS};
mod urlskip;
pub use urlskip::{split_rule as split_urlskip_rule, Skips};

/// The bit that lets a list use scriptlets marked "requires trust" (uBlock
/// Origin's `requiresTrust`, adblock-rust's permission mask). Only lists the
/// bundle marks `trusted` get it: uBlock Origin's own and Sadim's.
pub const TRUSTED: PermissionMask = PermissionMask::from_bits(0b0000_0001);

/// One filter list inside a bundle.
#[derive(Debug, Clone, Deserialize)]
pub struct ListInput {
    /// The list's id in the bundle manifest, for example `easylist`.
    pub id: String,
    /// What the list is for. Shown to the user when one of its rules acts.
    #[serde(default)]
    pub category: Category,
    /// The list's text.
    pub text: String,
    /// Whether the list may use scriptlets that need trust.
    #[serde(default)]
    pub trusted: bool,
}

/// Why a list exists. The site panel groups what was stopped by it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Category {
    #[default]
    Ads,
    Trackers,
    Harmful,
    Annoyances,
    Fixes,
    /// Phishing sites from public reports: hosts and links, matched
    /// only for page loads, which get the deceptive-site page.
    Dangerous,
}

impl Category {
    pub fn as_str(&self) -> &'static str {
        match self {
            Category::Ads => "ads",
            Category::Trackers => "trackers",
            Category::Harmful => "harmful",
            Category::Annoyances => "annoyances",
            Category::Fixes => "fixes",
            Category::Dangerous => "dangerous",
        }
    }

    pub fn parse(s: &str) -> Option<Category> {
        Some(match s {
            "ads" => Category::Ads,
            "trackers" => Category::Trackers,
            "harmful" => Category::Harmful,
            "annoyances" => Category::Annoyances,
            "fixes" => Category::Fixes,
            "dangerous" => Category::Dangerous,
            _ => return None,
        })
    }
}

/// One network request, as Gecko already knows it. Gecko has parsed the
/// address and decided whether the request is third-party (by site), so the
/// engine does not parse again.
#[derive(Debug, Clone, Copy)]
pub struct RequestInfo<'a> {
    pub url: &'a str,
    /// The request's host, for example `ads.example.net`.
    pub host: &'a str,
    /// The host of the document that makes the request; the request's own
    /// host for a page load.
    pub source_host: &'a str,
    /// adblock-rust's type names: `document`, `subdocument`, `script`,
    /// `image`, `stylesheet`, `xmlhttprequest`, `ping`, `media`, `font`,
    /// `object`, `websocket`, `csp_report`, `other`.
    pub request_type: &'a str,
    pub third_party: bool,
}

/// What the engine decided for one request.
#[derive(Debug, Default, PartialEq, Eq, Serialize)]
pub struct Verdict {
    /// Stop the request.
    pub block: bool,
    /// When set, answer the request with this `data:` URL instead of stopping
    /// it outright (a stand-in script, an empty image).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub redirect: Option<String>,
    /// When set and the request is not stopped, load this address instead (a
    /// tracking parameter removed, or a redirect page skipped).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rewritten: Option<String>,
    /// The rule that matched, when the engine kept it (debug engines only).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rule: Option<String>,
    /// The id of the list the rule came from, when known.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub list: Option<String>,
    /// The category of that list, when known.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category: Option<Category>,
    /// The emergency layer decided it.
    pub emergency: bool,
}

/// Cosmetic work for one page.
#[derive(Debug, Default, Serialize)]
pub struct Cosmetic {
    /// Selectors to hide with `display: none !important`. Some are
    /// procedural (`:has-text()`, `:upward()`); the content side splits
    /// them out, since this build of adblock-rust cannot tell them apart.
    pub hide: Vec<String>,
    /// Filters with an action (`:style()`, `:remove()`), JSON-encoded as
    /// adblock-rust gives them.
    pub procedural: Vec<String>,
    /// Class and id exceptions, handed back to [`Shield::generic_selectors`].
    pub exceptions: Vec<String>,
    /// The scriptlets to run in the page, as one script.
    pub script: String,
    /// The page turned generic hiding off (`$generichide`).
    pub generichide: bool,
}

/// Counts reported after a build, for the update log and `about:support`.
#[derive(Debug, Default, Clone, Serialize, PartialEq, Eq)]
pub struct BuildStats {
    pub lists: usize,
    pub rules_bytes: usize,
    /// Network rules the category index knows (debug builds only).
    pub indexed_rules: usize,
    pub resources: usize,
    pub emergency_rules: usize,
    /// `urlskip=` rules: redirect pages a page load skips (`urlskip.rs`).
    pub skip_rules: usize,
    /// The compiled engine's size in bytes (adblock-rust's flatbuffer).
    pub engine_bytes: usize,
    /// Hosts and links (hashed URL expressions) in the dangerous lists.
    pub dangerous_hosts: usize,
    pub dangerous_links: usize,
}

#[derive(Debug, PartialEq, Eq)]
pub enum ShieldError {
    /// The resources file is not adblock-rust's JSON format.
    Resources(String),
    /// A list has no text, or no list was given.
    EmptyBundle,
}

impl std::fmt::Display for ShieldError {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            ShieldError::Resources(e) => write!(f, "resources: {e}"),
            ShieldError::EmptyBundle => write!(f, "the bundle has no rules"),
        }
    }
}

impl std::error::Error for ShieldError {}

/// Which list a network rule came from, by a hash of its text. adblock-rust
/// 0.12.1 reports the matched rule's text but not its list, so the panel's
/// "why" needs this index. Two sorted arrays: about 10 bytes a rule.
#[derive(Default)]
struct RuleIndex {
    hashes: Vec<u64>,
    lists: Vec<u16>,
}

fn rule_hash(rule: &str) -> u64 {
    let mut h = DefaultHasher::new();
    rule.trim().hash(&mut h);
    h.finish()
}

/// A network rule, as opposed to a cosmetic one, a comment or a header.
fn is_network_rule(line: &str) -> bool {
    is_rule(line)
        && ![
            "##", "#@#", "#?#", "#@?#", "#$#", "#@$#", "#%#", "#@%#", "#+js",
        ]
        .iter()
        .any(|m| line.contains(m))
}

impl RuleIndex {
    fn build(lists: &[ListInput]) -> RuleIndex {
        let mut pairs: Vec<(u64, u16)> = Vec::new();
        for (i, list) in lists.iter().enumerate() {
            let index = u16::try_from(i).unwrap_or(u16::MAX);
            pairs.extend(
                list.text
                    .lines()
                    .filter(|l| is_network_rule(l))
                    .map(|l| (rule_hash(l), index)),
            );
        }
        // Stable sort, then keep the first list for each rule: the order of
        // the bundle decides which list a rule shared by two is credited to.
        pairs.sort_by_key(|p| p.0);
        pairs.dedup_by_key(|p| p.0);
        RuleIndex {
            hashes: pairs.iter().map(|p| p.0).collect(),
            lists: pairs.iter().map(|p| p.1).collect(),
        }
    }

    fn find(&self, rule: &str) -> Option<usize> {
        let at = self.hashes.binary_search(&rule_hash(rule)).ok()?;
        Some(self.lists[at] as usize)
    }
}

struct Layer {
    engine: Engine,
    ids: Vec<String>,
    categories: Vec<Category>,
    index: RuleIndex,
}

fn build_layer(lists: &[ListInput], resources: &[Resource], debug: bool) -> (Layer, usize) {
    let mut set = FilterSet::new(debug);
    for list in lists {
        let permissions = if list.trusted {
            TRUSTED
        } else {
            PermissionMask::default()
        };
        set.add_filter_list(
            &list.text,
            ParseOptions {
                permissions,
                ..ParseOptions::default()
            },
        );
    }
    let mut engine = Engine::from_filter_set(set, true);
    engine.use_resources(resources.iter().cloned());
    let size = engine.serialize().len();
    let index = if debug {
        RuleIndex::build(lists)
    } else {
        RuleIndex::default()
    };
    (
        Layer {
            engine,
            ids: lists.iter().map(|l| l.id.clone()).collect(),
            categories: lists.iter().map(|l| l.category).collect(),
            index,
        },
        size,
    )
}

fn parse_resources(json: Option<&str>) -> Result<Vec<Resource>, ShieldError> {
    match json {
        None => Ok(Vec::new()),
        Some(text) if text.trim().is_empty() => Ok(Vec::new()),
        Some(text) => serde_json::from_str(text).map_err(|e| ShieldError::Resources(e.to_string())),
    }
}

impl Layer {
    /// The list a matched rule came from: its id and category.
    ///
    /// The engine's optimizer joins rules with the same options into one,
    /// reported as `a <+> b <+> c`; it cannot say which part matched, so the
    /// first part a list has is credited.
    fn source(&self, rule: Option<&str>) -> (Option<String>, Option<Category>) {
        let found = rule.and_then(|r| r.split(" <+> ").find_map(|part| self.index.find(part)));
        match found {
            Some(i) => (self.ids.get(i).cloned(), self.categories.get(i).copied()),
            None => (None, None),
        }
    }
}

/// The two layers, the dangerous sites and the redirect pages to skip.
pub struct Shield {
    lists: Layer,
    emergency: Option<Layer>,
    danger: DangerSet,
    skips: Skips,
    stats: BuildStats,
}

impl Shield {
    /// Builds both layers. `debug` keeps every rule's text and an index of
    /// which list it came from, so the site panel can say which rule acted
    /// and why; it costs memory (docs/SHIELD.md section 9 has the figures).
    /// The emergency layer always keeps its rules' text: it is small.
    pub fn build(
        lists: &[ListInput],
        emergency: &[ListInput],
        resources_json: Option<&str>,
        debug: bool,
    ) -> Result<Shield, ShieldError> {
        let rules_bytes: usize = lists.iter().map(|l| l.text.len()).sum();
        if lists.is_empty() || rules_bytes == 0 {
            return Err(ShieldError::EmptyBundle);
        }
        let resources = parse_resources(resources_json)?;
        let (dangerous, filters): (Vec<&ListInput>, Vec<&ListInput>) = lists
            .iter()
            .partition(|l| l.category == Category::Dangerous);
        let danger = DangerSet::build(dangerous.iter().map(|l| (l.id.as_str(), l.text.as_str())));
        let filters: Vec<ListInput> = filters.into_iter().cloned().collect();
        let (layer, engine_bytes) = build_layer(&filters, &resources, debug);
        // Only a trusted list may send a page load elsewhere, as in uBlock
        // Origin; the others stay in the order so the indexes name the list.
        let skips = Skips::build(
            filters
                .iter()
                .map(|l| if l.trusted { l.text.as_str() } else { "" }),
        );
        let emergency_rules = emergency
            .iter()
            .flat_map(|l| l.text.lines())
            .filter(|line| is_rule(line))
            .count();
        let emergency_layer = if emergency_rules > 0 {
            Some(build_layer(emergency, &resources, true).0)
        } else {
            None
        };
        let indexed_rules = layer.index.hashes.len();
        let stats = BuildStats {
            lists: lists.len(),
            rules_bytes,
            indexed_rules,
            resources: resources.len(),
            emergency_rules,
            skip_rules: skips.len(),
            engine_bytes,
            dangerous_hosts: danger.hosts(),
            dangerous_links: danger.links(),
        };
        Ok(Shield {
            lists: layer,
            emergency: emergency_layer,
            danger,
            skips,
            stats,
        })
    }

    pub fn stats(&self) -> &BuildStats {
        &self.stats
    }

    /// Decides one request Gecko has already parsed.
    ///
    /// The emergency layer is checked first: a block there wins over every
    /// exception in the lists. An exception there undoes a block in the lists,
    /// so a false positive can be undone in minutes too.
    pub fn check(&self, info: &RequestInfo) -> Verdict {
        if info.url.is_empty() || info.host.is_empty() {
            return Verdict::default();
        }
        let request = Request::preparsed(
            info.url,
            info.host,
            info.source_host,
            info.request_type,
            info.third_party,
        );
        self.decide(&request)
    }

    /// Decides one request from its address and its document's address,
    /// parsing both. For tools and tests; Gecko calls [`Shield::check`].
    pub fn check_url(&self, url: &str, source_url: &str, request_type: &str) -> Verdict {
        match Request::new(url, source_url, request_type) {
            Ok(request) => self.decide(&request),
            Err(_) => Verdict::default(),
        }
    }

    /// An exception in the emergency layer for a request something else
    /// would stop. The engine reports exceptions only for a request it would
    /// block, so it is asked as if a rule had matched.
    fn undone_by_emergency(&self, request: &Request) -> bool {
        self.emergency.as_ref().is_some_and(|emergency| {
            emergency
                .engine
                .check_network_request_subset(request, true, false)
                .exception
                .is_some()
        })
    }

    fn decide(&self, request: &Request) -> Verdict {
        if let Some(emergency) = &self.emergency {
            let result = emergency.engine.check_network_request(request);
            if result.matched {
                let (list, category) = emergency.source(result.filter.as_deref());
                return Verdict {
                    block: true,
                    redirect: result.redirect.clone(),
                    rewritten: None,
                    rule: result.filter.clone(),
                    list,
                    category,
                    emergency: true,
                };
            }
        }
        // A page on a dangerous list gets the deceptive-site page, whatever
        // the filter lists say; only an emergency exception undoes it.
        // Subresources are never looked up (docs/SHIELD.md section 12).
        if matches!(request.request_type, RequestType::Document) {
            if let Some(found) = self.danger.find(&request.hostname, &request.url) {
                if self.undone_by_emergency(request) {
                    return Verdict {
                        emergency: true,
                        ..Verdict::default()
                    };
                }
                return Verdict {
                    block: true,
                    redirect: None,
                    rewritten: None,
                    emergency: found.list.starts_with("emergency"),
                    rule: Some(found.entry),
                    list: Some(found.list),
                    category: Some(Category::Dangerous),
                };
            }
        }
        let result: BlockerResult = self.lists.engine.check_network_request(request);
        if result.matched {
            // An exception in the emergency layer undoes a list's block.
            if self.undone_by_emergency(request) {
                return Verdict {
                    emergency: true,
                    ..Verdict::default()
                };
            }
            let (list, category) = self.lists.source(result.filter.as_deref());
            // A page the user opens is stopped only by a list meant to stop
            // harmful sites. An ad or tracker rule that happens to name the
            // page's host lets the page load (docs/SHIELD.md section 5.3).
            if matches!(request.request_type, RequestType::Document)
                && category != Some(Category::Harmful)
            {
                return self.skip(request, true).unwrap_or_default();
            }
            return Verdict {
                block: true,
                redirect: result.redirect,
                rewritten: None,
                rule: result.filter,
                list,
                category,
                emergency: false,
            };
        }
        if matches!(request.request_type, RequestType::Document) {
            if let Some(skipped) = self.skip(request, false) {
                return skipped;
            }
        }
        match result.rewritten_url {
            Some(rewritten) => Verdict {
                rewritten: Some(rewritten),
                ..Verdict::default()
            },
            None => Verdict::default(),
        }
    }

    /// A page load to a redirect page goes to the address it carries
    /// (`urlskip.rs`). `blocked`: a list would stop the page.
    fn skip(&self, request: &Request, blocked: bool) -> Option<Verdict> {
        let (skip, target) = self.skips.find(request, blocked)?;
        Some(Verdict {
            rewritten: Some(target),
            rule: Some(skip.rule.clone()),
            list: self.lists.ids.get(skip.list).cloned(),
            category: self.lists.categories.get(skip.list).copied(),
            ..Verdict::default()
        })
    }

    /// The cosmetic work for a page: hiding selectors, procedural filters and
    /// scriptlets from both layers.
    pub fn cosmetic(&self, url: &str) -> Cosmetic {
        let mut layers = vec![self.lists.engine.url_cosmetic_resources(url)];
        if let Some(emergency) = &self.emergency {
            layers.push(emergency.engine.url_cosmetic_resources(url));
        }
        let mut out = Cosmetic::default();
        let mut hide = HashSet::new();
        let mut procedural = HashSet::new();
        let mut exceptions = HashSet::new();
        for layer in layers {
            out.generichide |= layer.generichide;
            hide.extend(layer.hide_selectors);
            procedural.extend(layer.procedural_actions);
            exceptions.extend(layer.exceptions);
            if !layer.injected_script.is_empty() {
                // uAssets scriptlets keep their shared state in
                // `scriptletGlobals`, which uBlock Origin's own wrapper
                // declares. One scope per layer: a helper both layers use
                // may be a class, and a class cannot be declared twice.
                out.script
                    .push_str("(function () {\nconst scriptletGlobals = {};\n");
                out.script.push_str(&layer.injected_script);
                out.script.push_str("\n})();\n");
            }
        }
        out.hide = sorted(hide);
        out.procedural = sorted(procedural);
        out.exceptions = sorted(exceptions);
        out
    }

    /// Generic hiding selectors for the classes and ids a page uses, minus the
    /// page's exceptions. Called again as the page adds new classes and ids.
    pub fn generic_selectors(
        &self,
        classes: &[String],
        ids: &[String],
        exceptions: &[String],
    ) -> Vec<String> {
        let exceptions: HashSet<String> = exceptions.iter().cloned().collect();
        let mut out: HashSet<String> = self
            .lists
            .engine
            .hidden_class_id_selectors(classes, ids, &exceptions)
            .into_iter()
            .collect();
        if let Some(emergency) = &self.emergency {
            out.extend(
                emergency
                    .engine
                    .hidden_class_id_selectors(classes, ids, &exceptions),
            );
        }
        sorted(out)
    }
}

fn sorted(set: HashSet<String>) -> Vec<String> {
    let mut v: Vec<String> = set.into_iter().collect();
    v.sort();
    v
}

/// A line of a filter list that is a rule, not a comment or a header.
pub fn is_rule(line: &str) -> bool {
    let line = line.trim();
    !(line.is_empty() || line.starts_with('!') || line.starts_with('['))
}

#[cfg(test)]
mod tests;
