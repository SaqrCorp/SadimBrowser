/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! C functions over `sadim_shield_core` for `SadimShield.cpp`. cbindgen turns
//! them into `sadim_shield_ffi.h`. Laid out like Firefox's own
//! toolkit/components/content-classifier/content_classifier_engine.
//!
//! Every function takes the engine by pointer. adblock-rust is built with
//! `single-thread` in Gecko, so the engine is not `Sync`: the C++ side calls
//! these functions for one engine under one lock (`SadimShieldEngine::mLock`).

use nserror::{nsresult, NS_ERROR_FAILURE, NS_ERROR_INVALID_ARG, NS_OK};
use nsstring::{nsACString, nsCString};
use sadim_shield_core::{Category, ListInput, RequestInfo, Shield};
use thin_vec::ThinVec;

pub struct SadimShieldFFIEngine {
    shield: Shield,
}

/// `out_flags` bits from [`sadim_shield_check`].
pub const SADIM_SHIELD_BLOCK: u32 = 1;
pub const SADIM_SHIELD_EMERGENCY: u32 = 2;
pub const SADIM_SHIELD_REDIRECT: u32 = 4;
pub const SADIM_SHIELD_REWRITE: u32 = 8;
/// The list that acted is in the harmful category: a page load it stops
/// shows the harmful-site page.
pub const SADIM_SHIELD_HARMFUL: u32 = 16;
/// A dangerous list (phishing) stopped a page load: it shows the
/// deceptive-site page (docs/SHIELD.md section 12).
pub const SADIM_SHIELD_DANGEROUS: u32 = 32;

fn utf8(s: &nsACString) -> &str {
    std::str::from_utf8(s.as_ref()).unwrap_or("")
}

/// Runs one C entry point's body, turning a panic into `NS_ERROR_FAILURE`.
///
/// A Rust panic that unwinds into C++ is undefined behaviour, and in the abort
/// build it takes the whole browser down with no word to the reader. Every
/// `extern "C"` function below runs its work through this, so a panic inside
/// the engine comes back to Gecko as a failed call instead.
fn guard(body: impl FnOnce() -> nsresult) -> nsresult {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(body)) {
        Ok(rv) => rv,
        Err(_) => NS_ERROR_FAILURE,
    }
}

/// Builds an engine. The four list arrays run in parallel: one entry per list.
/// `emergency` is the emergency rules' text, possibly empty. `resources` is
/// adblock-rust's resources JSON, possibly empty. On failure `out_error`
/// holds the reason.
#[no_mangle]
pub unsafe extern "C" fn sadim_shield_build(
    ids: &ThinVec<nsCString>,
    categories: &ThinVec<nsCString>,
    texts: &ThinVec<nsCString>,
    trusted: &ThinVec<bool>,
    emergency: &nsACString,
    resources: &nsACString,
    debug: bool,
    out_engine: *mut *mut SadimShieldFFIEngine,
    out_error: *mut nsACString,
) -> nsresult {
    guard(|| {
        if out_engine.is_null() || out_error.is_null() {
            return NS_ERROR_INVALID_ARG;
        }
        let n = ids.len();
        if categories.len() != n || texts.len() != n || trusted.len() != n {
            (*out_error).assign("the list arrays differ in length");
            return NS_ERROR_INVALID_ARG;
        }
        let mut lists = Vec::with_capacity(n);
        for i in 0..n {
            let category = match Category::parse(utf8(&categories[i])) {
                Some(c) => c,
                None => {
                    (*out_error).assign(&format!("unknown category for list {}", utf8(&ids[i])));
                    return NS_ERROR_INVALID_ARG;
                }
            };
            lists.push(ListInput {
                id: utf8(&ids[i]).to_owned(),
                category,
                text: String::from_utf8_lossy(texts[i].as_ref()).into_owned(),
                trusted: trusted[i],
            });
        }
        let emergency = [ListInput {
            id: "emergency".into(),
            category: Category::Harmful,
            text: String::from_utf8_lossy(emergency.as_ref()).into_owned(),
            trusted: true,
        }];
        let resources = String::from_utf8_lossy(resources.as_ref());
        match Shield::build(&lists, &emergency, Some(&resources), debug) {
            Ok(shield) => {
                *out_engine = Box::into_raw(Box::new(SadimShieldFFIEngine { shield }));
                NS_OK
            }
            Err(e) => {
                (*out_error).assign(&e.to_string());
                NS_ERROR_FAILURE
            }
        }
    })
}

#[no_mangle]
pub unsafe extern "C" fn sadim_shield_destroy(engine: *mut SadimShieldFFIEngine) {
    // Nothing here can report a failure, so a panic is swallowed rather than
    // handed to C++; the engine is left to leak instead of the browser dying.
    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        if !engine.is_null() {
            drop(Box::from_raw(engine));
        }
    }));
}

/// Decides one request Gecko has parsed. `out_redirect` gets the stand-in's
/// `data:` URL, `out_rewritten` the address without its tracking parameters,
/// `out_note` a JSON record of the decision for the site panel (the rule, its
/// list and category; never the stand-in's body).
#[no_mangle]
pub unsafe extern "C" fn sadim_shield_check(
    engine: *const SadimShieldFFIEngine,
    url: &nsACString,
    host: &nsACString,
    source_host: &nsACString,
    request_type: &nsACString,
    third_party: bool,
    out_flags: *mut u32,
    out_redirect: *mut nsACString,
    out_rewritten: *mut nsACString,
    out_note: *mut nsACString,
) -> nsresult {
    guard(|| {
        if engine.is_null()
            || out_flags.is_null()
            || out_redirect.is_null()
            || out_rewritten.is_null()
            || out_note.is_null()
        {
            return NS_ERROR_INVALID_ARG;
        }
        let shield = &(*engine).shield;
        let verdict = shield.check(&RequestInfo {
            url: utf8(url),
            host: utf8(host),
            source_host: utf8(source_host),
            request_type: utf8(request_type),
            third_party,
        });
        let mut flags = 0;
        if verdict.block {
            flags |= SADIM_SHIELD_BLOCK;
        }
        if verdict.emergency {
            flags |= SADIM_SHIELD_EMERGENCY;
        }
        if verdict.category == Some(Category::Harmful) {
            flags |= SADIM_SHIELD_HARMFUL;
        }
        if verdict.category == Some(Category::Dangerous) {
            flags |= SADIM_SHIELD_DANGEROUS;
        }
        (*out_redirect).truncate();
        (*out_rewritten).truncate();
        (*out_note).truncate();
        if let Some(redirect) = &verdict.redirect {
            flags |= SADIM_SHIELD_REDIRECT;
            (*out_redirect).assign(redirect);
        }
        if let Some(rewritten) = &verdict.rewritten {
            flags |= SADIM_SHIELD_REWRITE;
            (*out_rewritten).assign(rewritten);
        }
        *out_flags = flags;
        if flags != 0 {
            let note = serde_json::json!({
                "rule": verdict.rule,
                "list": verdict.list,
                "category": verdict.category,
                "emergency": verdict.emergency,
                "action": if verdict.redirect.is_some() {
                    "redirect"
                } else if verdict.block {
                    "block"
                } else if verdict.rewritten.is_some() {
                    "rewrite"
                } else {
                    "allow"
                },
            });
            (*out_note).assign(&note.to_string());
        }
        NS_OK
    })
}

/// The same decision from two whole addresses, as JSON. For the update
/// checks (canaries) and the panel's rule tester.
#[no_mangle]
pub unsafe extern "C" fn sadim_shield_check_url(
    engine: *const SadimShieldFFIEngine,
    url: &nsACString,
    source_url: &nsACString,
    request_type: &nsACString,
    out_json: *mut nsACString,
) -> nsresult {
    guard(|| {
        if engine.is_null() || out_json.is_null() {
            return NS_ERROR_INVALID_ARG;
        }
        let verdict = (*engine)
            .shield
            .check_url(utf8(url), utf8(source_url), utf8(request_type));
        match serde_json::to_string(&verdict) {
            Ok(json) => {
                (*out_json).assign(&json);
                NS_OK
            }
            Err(_) => NS_ERROR_FAILURE,
        }
    })
}

/// The cosmetic work for a page, as JSON (`sadim_shield_core::Cosmetic`).
#[no_mangle]
pub unsafe extern "C" fn sadim_shield_cosmetic(
    engine: *const SadimShieldFFIEngine,
    url: &nsACString,
    out_json: *mut nsACString,
) -> nsresult {
    guard(|| {
        if engine.is_null() || out_json.is_null() {
            return NS_ERROR_INVALID_ARG;
        }
        let cosmetic = (*engine).shield.cosmetic(utf8(url));
        match serde_json::to_string(&cosmetic) {
            Ok(json) => {
                (*out_json).assign(&json);
                NS_OK
            }
            Err(_) => NS_ERROR_FAILURE,
        }
    })
}

/// Generic hiding selectors for the classes and ids a page uses.
#[no_mangle]
pub unsafe extern "C" fn sadim_shield_generic_selectors(
    engine: *const SadimShieldFFIEngine,
    classes: &ThinVec<nsCString>,
    ids: &ThinVec<nsCString>,
    exceptions: &ThinVec<nsCString>,
    out_selectors: *mut ThinVec<nsCString>,
) -> nsresult {
    guard(|| {
        if engine.is_null() || out_selectors.is_null() {
            return NS_ERROR_INVALID_ARG;
        }
        let owned = |v: &ThinVec<nsCString>| -> Vec<String> {
            v.iter().map(|s| utf8(s).to_owned()).collect()
        };
        let found =
            (*engine)
                .shield
                .generic_selectors(&owned(classes), &owned(ids), &owned(exceptions));
        let out = &mut *out_selectors;
        out.clear();
        for selector in found {
            out.push(nsCString::from(selector.as_str()));
        }
        NS_OK
    })
}

/// The build's counts, as JSON (`sadim_shield_core::BuildStats`).
#[no_mangle]
pub unsafe extern "C" fn sadim_shield_stats(
    engine: *const SadimShieldFFIEngine,
    out_json: *mut nsACString,
) -> nsresult {
    guard(|| {
        if engine.is_null() || out_json.is_null() {
            return NS_ERROR_INVALID_ARG;
        }
        match serde_json::to_string((*engine).shield.stats()) {
            Ok(json) => {
                (*out_json).assign(&json);
                NS_OK
            }
            Err(_) => NS_ERROR_FAILURE,
        }
    })
}
