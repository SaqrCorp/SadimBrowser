/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

use super::*;
use adblock::url_parser::{set_domain_resolver, ResolvesDomain};
use std::sync::Once;

/// Inside Gecko the public suffix list resolves domains. Here, a resolver that
/// knows the two suffixes the tests use.
struct TestResolver;

impl ResolvesDomain for TestResolver {
    fn get_host_domain(&self, host: &str) -> (usize, usize) {
        let labels = if host.ends_with(".com.eg") || host.ends_with(".co.uk") {
            3
        } else {
            2
        };
        let parts: Vec<&str> = host.split('.').collect();
        if parts.len() <= labels {
            return (0, host.len());
        }
        let keep: usize = parts[parts.len() - labels..]
            .iter()
            .map(|p| p.len())
            .sum::<usize>()
            + labels
            - 1;
        (host.len() - keep, host.len())
    }
}

static INIT: Once = Once::new();

fn init() {
    INIT.call_once(|| {
        let _ = set_domain_resolver(Box::new(TestResolver));
    });
}

fn list(id: &str, category: Category, text: &str) -> ListInput {
    ListInput {
        id: id.into(),
        category,
        text: text.into(),
        trusted: false,
    }
}

const RESOURCES: &str = r#"[
  {"name": "noop.js", "aliases": ["noopjs"], "kind": {"mime": "application/javascript"}, "content": "KGZ1bmN0aW9uKCkgeyd1c2Ugc3RyaWN0Jzt9KSgpOw=="},
  {"name": "set-constant.js", "aliases": ["set.js"], "kind": "template", "content": "c2V0KCd7ezF9fScsJ3t7Mn19Jyk7"}
]"#;

fn shield(lists: &[ListInput], emergency: &[ListInput]) -> Shield {
    init();
    Shield::build(lists, emergency, Some(RESOURCES), true).expect("build")
}

fn doc(url: &'static str, host: &'static str) -> RequestInfo<'static> {
    RequestInfo {
        url,
        host,
        source_host: host,
        request_type: "document",
        third_party: false,
    }
}

#[test]
fn blocks_a_third_party_ad_and_names_its_list() {
    let s = shield(
        &[
            list("easylist", Category::Ads, "||ads.example.net^$third-party"),
            list("easyprivacy", Category::Trackers, "||track.example.org^"),
        ],
        &[],
    );
    let v = s.check_url(
        "https://ads.example.net/a.js",
        "https://news.example.com/",
        "script",
    );
    assert!(v.block);
    assert_eq!(v.category, Some(Category::Ads));
    assert_eq!(v.list.as_deref(), Some("easylist"));
    assert_eq!(v.rule.as_deref(), Some("||ads.example.net^$third-party"));
    assert!(!v.emergency);

    let v = s.check_url(
        "https://track.example.org/p",
        "https://news.example.com/",
        "image",
    );
    assert_eq!(v.category, Some(Category::Trackers));
}

#[test]
fn first_party_request_passes_a_third_party_rule() {
    let s = shield(
        &[list("l", Category::Ads, "||ads.example.net^$third-party")],
        &[],
    );
    let v = s.check_url(
        "https://ads.example.net/a.js",
        "https://www.example.net/",
        "script",
    );
    assert!(!v.block);
    assert_eq!(v, Verdict::default());
}

#[test]
fn exception_in_another_list_unblocks() {
    let s = shield(
        &[
            list("easylist", Category::Ads, "||cdn.example.net/ads/"),
            list(
                "unbreak",
                Category::Fixes,
                "@@||cdn.example.net/ads/player.js",
            ),
        ],
        &[],
    );
    assert!(
        s.check_url(
            "https://cdn.example.net/ads/x.js",
            "https://a.com/",
            "script"
        )
        .block
    );
    assert!(
        !s.check_url(
            "https://cdn.example.net/ads/player.js",
            "https://a.com/",
            "script"
        )
        .block
    );
}

#[test]
fn redirect_rule_answers_with_a_stand_in() {
    let s = shield(
        &[list(
            "l",
            Category::Trackers,
            "||www.googletagmanager.com/gtm.js$script,redirect=noop.js",
        )],
        &[],
    );
    let v = s.check_url(
        "https://www.googletagmanager.com/gtm.js?id=1",
        "https://a.com/",
        "script",
    );
    assert!(v.block);
    let r = v.redirect.expect("redirect");
    assert!(r.starts_with("data:application/javascript;base64,"), "{r}");
}

#[test]
fn removeparam_rewrites_without_blocking() {
    let s = shield(
        &[list("l", Category::Trackers, "$removeparam=utm_source")],
        &[],
    );
    let v = s.check_url(
        "https://a.com/page?utm_source=x&id=2",
        "https://a.com/",
        "document",
    );
    assert!(!v.block);
    assert_eq!(v.rewritten.as_deref(), Some("https://a.com/page?id=2"));
    // As in uBlock Origin, a rule with no type applies to pages, frames and
    // XHR only.
    for ty in ["document", "subdocument", "xmlhttprequest"] {
        let v = s.check_url(
            "http://a.com:8000/p?utm_source=mail&id=1",
            "http://a.com:8000/",
            ty,
        );
        assert_eq!(
            v.rewritten.as_deref(),
            Some("http://a.com:8000/p?id=1"),
            "{ty}"
        );
    }
    let v = s.check_url(
        "http://a.com:8000/p.gif?utm_source=mail",
        "http://a.com:8000/",
        "image",
    );
    assert_eq!(v.rewritten, None);
}

#[test]
fn shipped_tracking_params_list_cleans_but_keeps_unsubscribe_identifiers() {
    let text = include_str!("../../../../../shield/filters/sshield-tracking-params.txt");
    let s = shield(&[list("sshield-params", Category::Trackers, text)], &[]);
    let v = s.check_url(
        "https://shop.example.com/p?id=7&li_fat_id=abc&_hsmi=9",
        "https://shop.example.com/",
        "document",
    );
    assert!(!v.block);
    assert_eq!(
        v.rewritten.as_deref(),
        Some("https://shop.example.com/p?id=7")
    );
    let v = s.check_url(
        "https://mail.example.com/unsubscribe?mkt_tok=abc&_kx=1",
        "https://mail.example.com/",
        "document",
    );
    assert_eq!(
        v.rewritten.as_deref(),
        Some("https://mail.example.com/unsubscribe?mkt_tok=abc")
    );
}

#[test]
fn urlskip_sends_a_page_load_past_a_redirect_page() {
    let s = shield(
        &[
            list(
                "easylist",
                Category::Ads,
                "||ads.example.net^\n||out.example.org/?u=$doc,urlskip=?u",
            ),
            ListInput {
                trusted: true,
                ..list(
                    "ubo-privacy",
                    Category::Trackers,
                    "||l.facebook.com/l.php?u=$doc,urlskip=?u\n\
                     ||go.example.net/c/*^url=http$doc,urlskip=?url -blocked\n\
                     ||go.example.net^\n\
                     @@||l.facebook.com/l.php?u=https%3A%2F%2Fkept.example$urlskip",
                )
            },
        ],
        &[],
    );
    // As in uBlock Origin, only a trusted list may send a page elsewhere.
    assert_eq!(s.stats().skip_rules, 2);
    let v = s.check(&doc(
        "https://out.example.org/?u=https%3A%2F%2Fnews.example.com%2F",
        "out.example.org",
    ));
    assert_eq!(v, Verdict::default());
    let v = s.check(&doc(
        "https://l.facebook.com/l.php?u=https%3A%2F%2Fnews.example.com%2Fa%3Fid%3D1&h=AT0",
        "l.facebook.com",
    ));
    assert!(!v.block);
    assert_eq!(
        v.rewritten.as_deref(),
        Some("https://news.example.com/a?id=1")
    );
    assert_eq!(v.list.as_deref(), Some("ubo-privacy"));
    assert_eq!(v.category, Some(Category::Trackers));
    assert_eq!(
        v.rule.as_deref(),
        Some("||l.facebook.com/l.php?u=$doc,urlskip=?u")
    );
    // A redirect page a list names is skipped only with -blocked.
    let v = s.check(&doc(
        "https://go.example.net/c/1?url=https://shop.example.com/p",
        "go.example.net",
    ));
    assert_eq!(v.rewritten.as_deref(), Some("https://shop.example.com/p"));
    // An exception keeps the redirect page.
    let v = s.check(&doc(
        "https://l.facebook.com/l.php?u=https%3A%2F%2Fkept.example%2F",
        "l.facebook.com",
    ));
    assert_eq!(v, Verdict::default());
    // Only page loads: the same address fetched by a page is left alone, and
    // the urlskip line is no blocking rule.
    let v = s.check_url(
        "https://l.facebook.com/l.php?u=https%3A%2F%2Fnews.example.com%2F",
        "https://www.facebook.com/",
        "xmlhttprequest",
    );
    assert_eq!(v, Verdict::default());
    // A page with no address to go to loads as it is.
    let v = s.check(&doc("https://l.facebook.com/l.php?x=1", "l.facebook.com"));
    assert_eq!(v, Verdict::default());
}

#[test]
fn emergency_block_beats_a_list_exception() {
    let s = shield(
        &[list("l", Category::Ads, "@@||scam.example.com^")],
        &[list(
            "emergency",
            Category::Harmful,
            "||scam.example.com^$important",
        )],
    );
    let v = s.check_url("https://scam.example.com/pay", "https://a.com/", "script");
    assert!(v.block);
    assert!(v.emergency);
    assert_eq!(v.category, Some(Category::Harmful));
    assert_eq!(v.list.as_deref(), Some("emergency"));
    assert_eq!(s.stats().emergency_rules, 1);
}

#[test]
fn emergency_exception_undoes_a_false_positive() {
    let s = shield(
        &[list("l", Category::Ads, "||bank.example.com/app.js")],
        &[list(
            "emergency",
            Category::Fixes,
            "@@||bank.example.com/app.js",
        )],
    );
    let v = s.check_url(
        "https://bank.example.com/app.js",
        "https://bank.example.com/",
        "script",
    );
    assert!(!v.block);
    assert!(v.emergency);
}

#[test]
fn empty_emergency_file_builds_no_layer() {
    let s = shield(
        &[list("l", Category::Ads, "||a.net^")],
        &[list(
            "emergency",
            Category::Harmful,
            "! nothing today\n[Adblock Plus 2.0]\n",
        )],
    );
    assert_eq!(s.stats().emergency_rules, 0);
    assert!(s.emergency.is_none());
}

#[test]
fn cosmetic_merges_both_layers() {
    let s = shield(
        &[list(
            "l",
            Category::Ads,
            "example.com##.ad-box\nexample.com##+js(set, adsOff, true)\nexample.com##div:has-text(Sponsored)",
        )],
        &[list("emergency", Category::Annoyances, "example.com##.scam-banner")],
    );
    let c = s.cosmetic("https://www.example.com/article");
    // Without adblock-rust's css-validation feature a procedural selector
    // arrives as a plain selector; the content side runs it.
    assert_eq!(
        c.hide,
        vec![
            ".ad-box".to_string(),
            ".scam-banner".to_string(),
            "div:has-text(Sponsored)".to_string()
        ]
    );
    assert!(c.procedural.is_empty());
    assert!(c.script.contains("adsOff"), "{}", c.script);
    assert!(!c.generichide);
}

#[test]
fn style_and_remove_actions_are_procedural() {
    let s = shield(
        &[list(
            "l",
            Category::Annoyances,
            "example.com##.overlay:remove()\nexample.com##body:style(overflow: auto !important)",
        )],
        &[],
    );
    let c = s.cosmetic("https://example.com/");
    assert!(c.hide.is_empty(), "{:?}", c.hide);
    assert_eq!(c.procedural.len(), 2, "{:?}", c.procedural);
    assert!(
        c.procedural.iter().any(|p| p.contains("\"remove\"")),
        "{:?}",
        c.procedural
    );
}

#[test]
fn cosmetic_for_another_site_is_empty() {
    let s = shield(&[list("l", Category::Ads, "example.com##.ad-box")], &[]);
    let c = s.cosmetic("https://other.org/");
    assert!(c.hide.is_empty() && c.script.is_empty() && c.procedural.is_empty());
}

#[test]
fn generic_selectors_follow_classes_and_exceptions() {
    let s = shield(
        &[list(
            "l",
            Category::Ads,
            "##.banner-ad\n##.promo\n~good.com##.promo",
        )],
        &[],
    );
    let found = s.generic_selectors(&["banner-ad".into(), "text".into()], &[], &[]);
    assert_eq!(found, vec![".banner-ad".to_string()]);
    let c = s.cosmetic("https://good.com/");
    let found = s.generic_selectors(&["promo".into()], &[], &c.exceptions);
    assert!(found.is_empty(), "{found:?}");
}

#[test]
fn generichide_turns_generic_rules_off() {
    let s = shield(
        &[list(
            "l",
            Category::Ads,
            "##.banner-ad\n@@||plain.org^$generichide",
        )],
        &[],
    );
    assert!(s.cosmetic("https://plain.org/").generichide);
}

#[test]
fn trusted_scriptlet_needs_a_trusted_list() {
    init();
    let resources = r#"[{"name": "trusted-set.js", "kind": "template", "content": "dHJ1c3RlZCgne3sxfX0nKTs=", "permission": 1}]"#;
    let rule = "example.com##+js(trusted-set, x)";
    let untrusted = Shield::build(
        &[list("l", Category::Ads, rule)],
        &[],
        Some(resources),
        false,
    )
    .unwrap();
    assert!(untrusted.cosmetic("https://example.com/").script.is_empty());
    let mut trusted = list("ubo", Category::Ads, rule);
    trusted.trusted = true;
    let s = Shield::build(&[trusted], &[], Some(resources), false).unwrap();
    assert!(s
        .cosmetic("https://example.com/")
        .script
        .contains("trusted('x')"));
}

#[test]
fn bad_input_is_refused() {
    init();
    assert_eq!(
        Shield::build(&[], &[], None, false).err(),
        Some(ShieldError::EmptyBundle)
    );
    assert_eq!(
        Shield::build(&[list("l", Category::Ads, "")], &[], None, false).err(),
        Some(ShieldError::EmptyBundle)
    );
    assert!(matches!(
        Shield::build(
            &[list("l", Category::Ads, "||a^")],
            &[],
            Some("{not json"),
            false
        ),
        Err(ShieldError::Resources(_))
    ));
}

#[test]
fn unparsable_url_is_not_blocked() {
    let s = shield(&[list("l", Category::Ads, "*")], &[]);
    assert_eq!(
        s.check_url("not a url", "https://a.com/", "script"),
        Verdict::default()
    );
}

#[test]
fn without_debug_the_list_is_unknown_but_blocking_works() {
    init();
    let s = Shield::build(
        &[list("l", Category::Ads, "||ads.example.net^")],
        &[],
        None,
        false,
    )
    .unwrap();
    let v = s.check_url("https://ads.example.net/x", "https://a.com/", "image");
    assert!(v.block);
    assert_eq!(v.list, None);
    assert_eq!(v.category, None);
    assert_eq!(s.stats().indexed_rules, 0);
    assert!(s.stats().engine_bytes > 0);
}

#[test]
fn is_rule_skips_comments_and_headers() {
    assert!(is_rule("||a.com^"));
    assert!(is_rule("  example.com##.x "));
    assert!(!is_rule("! Title: x"));
    assert!(!is_rule("[Adblock Plus 2.0]"));
    assert!(!is_rule("   "));
}

#[test]
fn verdict_names_the_list_and_first_list_wins_a_shared_rule() {
    let s = shield(
        &[
            list("easyprivacy", Category::Trackers, "||px.example.org^"),
            list(
                "ubo-privacy",
                Category::Trackers,
                "||px.example.org^\n||beacon.example.org^",
            ),
        ],
        &[],
    );
    let v = s.check_url("https://px.example.org/p.gif", "https://a.com/", "image");
    assert_eq!(v.list.as_deref(), Some("easyprivacy"));
    let v = s.check_url("https://beacon.example.org/b", "https://a.com/", "ping");
    assert_eq!(v.list.as_deref(), Some("ubo-privacy"));
    assert_eq!(s.stats().indexed_rules, 2);
}

#[test]
fn rules_the_optimizer_joins_are_still_credited_to_their_list() {
    let s = shield(
        &[
            list("easylist", Category::Ads, "/banner-ad.js\n/adframe.js"),
            list(
                "easyprivacy",
                Category::Trackers,
                "/fbevents.js\n/fbevents.min.js\n/pixel-track.js",
            ),
        ],
        &[],
    );
    let v = s.check_url(
        "https://cdn.example.net/en_US/fbevents.js",
        "https://a.com/",
        "script",
    );
    assert!(v.block);
    assert!(v.rule.as_deref().unwrap_or("").contains("/fbevents.js"));
    assert_eq!(v.list.as_deref(), Some("easyprivacy"));
    assert_eq!(v.category, Some(Category::Trackers));
    let v = s.check_url(
        "https://cdn.example.net/adframe.js",
        "https://a.com/",
        "script",
    );
    assert_eq!(v.list.as_deref(), Some("easylist"));
}

#[test]
fn preparsed_check_uses_geckos_third_party_answer() {
    let s = shield(
        &[list("l", Category::Ads, "||ads.example.net^$third-party")],
        &[],
    );
    let mut info = RequestInfo {
        url: "https://ads.example.net/a.js",
        host: "ads.example.net",
        source_host: "news.example.com",
        request_type: "script",
        third_party: true,
    };
    assert!(s.check(&info).block);
    info.third_party = false;
    assert!(!s.check(&info).block);
}

#[test]
fn preparsed_check_matches_a_top_level_page_and_domain_option() {
    let s = shield(
        &[list(
            "badware",
            Category::Harmful,
            "||scam.example.com^$document\n||cdn.example.net/x.js$domain=news.example.com",
        )],
        &[],
    );
    let v = s.check(&doc("https://scam.example.com/login", "scam.example.com"));
    assert!(v.block);
    assert_eq!(v.category, Some(Category::Harmful));
    let on_news = RequestInfo {
        url: "https://cdn.example.net/x.js",
        host: "cdn.example.net",
        source_host: "www.news.example.com",
        request_type: "script",
        third_party: true,
    };
    assert!(s.check(&on_news).block);
    let elsewhere = RequestInfo {
        source_host: "other.org",
        ..on_news
    };
    assert!(!s.check(&elsewhere).block);
}

#[test]
fn a_rule_without_a_type_does_not_stop_a_page_load() {
    // uBlock Origin's "strict blocking" stops a page an ad rule names; Sadim
    // stops a page only for a rule that names documents (docs/SHIELD.md 5.3).
    let s = shield(
        &[
            list("easylist", Category::Ads, "||ads.example.net^"),
            list("badware", Category::Harmful, "||malware.example.org^"),
        ],
        &[list("emergency", Category::Harmful, "||phish.example.com^")],
    );
    assert_eq!(
        s.check(&doc("https://ads.example.net/", "ads.example.net")),
        Verdict::default()
    );
    let v = s.check(&doc("https://malware.example.org/x", "malware.example.org"));
    assert!(v.block && v.category == Some(Category::Harmful));
    let v = s.check(&doc("https://phish.example.com/", "phish.example.com"));
    assert!(v.block && v.emergency);
    let sub = RequestInfo {
        url: "https://ads.example.net/frame.html",
        host: "ads.example.net",
        source_host: "news.example.com",
        request_type: "subdocument",
        third_party: true,
    };
    assert!(s.check(&sub).block);
}

#[test]
fn empty_url_or_host_is_not_blocked() {
    let s = shield(&[list("l", Category::Ads, "*")], &[]);
    let info = RequestInfo {
        url: "",
        host: "",
        source_host: "a.com",
        request_type: "script",
        third_party: true,
    };
    assert_eq!(s.check(&info), Verdict::default());
}

#[test]
fn non_http_schemes_are_never_blocked() {
    let s = shield(&[list("l", Category::Ads, "*$image")], &[]);
    let v = s.check_url("data:image/png;base64,AAAA", "https://a.com/", "image");
    assert!(!v.block);
}

#[test]
fn network_rule_detection_skips_cosmetic_and_scriptlet_lines() {
    assert!(is_network_rule("||a.com^$script"));
    assert!(is_network_rule("@@||a.com^"));
    assert!(!is_network_rule("a.com##.ad"));
    assert!(!is_network_rule("a.com#@#.ad"));
    assert!(!is_network_rule("a.com##+js(noop)"));
    assert!(!is_network_rule("a.com#?#div:has-text(x)"));
    assert!(!is_network_rule("! comment"));
}

#[test]
fn category_names_round_trip() {
    for c in [
        Category::Ads,
        Category::Trackers,
        Category::Harmful,
        Category::Annoyances,
        Category::Fixes,
        Category::Dangerous,
    ] {
        assert_eq!(Category::parse(c.as_str()), Some(c));
    }
    assert_eq!(Category::parse("other"), None);
}

#[test]
fn each_layer_runs_its_scriptlets_in_its_own_scope() {
    init();
    // A uAssets-style scriptlet: a function that calls a helper class and
    // reads `scriptletGlobals`.
    let helper = "class Helper { static globals() { return scriptletGlobals; } }";
    let scriptlet =
        "function fnSet(name, value) { Helper.globals().seen = true; window[name] = value; }";
    let resources = format!(
        r#"[{{"name": "helper.fn", "kind": {{"mime": "fn/javascript"}}, "content": "{}"}},
           {{"name": "fn-set.js", "kind": {{"mime": "application/javascript"}}, "content": "{}",
             "dependencies": ["helper.fn"]}}]"#,
        base64(helper),
        base64(scriptlet)
    );
    let s = Shield::build(
        &[list("l", Category::Ads, "example.com##+js(fn-set, a, 1)")],
        &[list(
            "emergency",
            Category::Ads,
            "example.com##+js(fn-set, b, 2)",
        )],
        Some(&resources),
        false,
    )
    .unwrap();
    let script = s.cosmetic("https://example.com/").script;
    assert_eq!(
        script.matches("const scriptletGlobals = {};").count(),
        2,
        "{script}"
    );
    assert_eq!(script.matches("class Helper").count(), 2, "{script}");
    assert_eq!(script.matches("})();").count(), 2, "{script}");
    assert!(
        script.contains("fnSet(") && script.starts_with("(function () {"),
        "{script}"
    );
}

/// Standard base64, for resources written in a test.
fn base64(text: &str) -> String {
    const A: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in text.as_bytes().chunks(3) {
        let n = chunk
            .iter()
            .enumerate()
            .fold(0u32, |n, (i, b)| n | (*b as u32) << (16 - 8 * i));
        for i in 0..4 {
            out.push(if i <= chunk.len() {
                A[(n >> (18 - 6 * i) & 63) as usize] as char
            } else {
                '='
            });
        }
    }
    out
}

// Dangerous sites (docs/SHIELD.md section 12).

/// The line tools/dangerous.mjs writes for a link.
fn link_line(url: &str) -> String {
    format!("={:016x}", link_hash(&link_key(url).expect("a link")))
}

fn dangerous() -> ListInput {
    let text = format!(
        "# Phishing.Database, cleaned\nlogin-example.net\nPay.Scam.Example.\n{}\nnot a host\n=zz\n",
        link_line("https://sites.example.org/view/fake-bank?x=1")
    );
    list("phishing-domains", Category::Dangerous, &text)
}

#[test]
fn dangerous_host_and_every_host_under_it_get_the_page() {
    let s = shield(&[list("l", Category::Ads, "||ads.net^"), dangerous()], &[]);
    for url in [
        "https://login-example.net/",
        "http://www.login-example.net/account",
        "https://a.b.login-example.net/x?y",
        "https://pay.scam.example/",
    ] {
        let v = s.check_url(url, url, "document");
        assert!(v.block, "{url}");
        assert_eq!(v.category, Some(Category::Dangerous), "{url}");
        assert_eq!(v.list.as_deref(), Some("phishing-domains"), "{url}");
        assert!(!v.emergency);
    }
    let v = s.check_url(
        "https://www.login-example.net/",
        "https://www.login-example.net/",
        "document",
    );
    assert_eq!(v.rule.as_deref(), Some("login-example.net"));
    assert_eq!(s.stats().dangerous_hosts, 2);
    assert_eq!(s.stats().dangerous_links, 1);
}

#[test]
fn a_parent_or_look_alike_of_a_dangerous_host_loads() {
    let s = shield(&[list("l", Category::Ads, "||ads.net^"), dangerous()], &[]);
    for url in [
        "https://example.net/",
        "https://scam.example/",
        "https://notlogin-example.net/",
        "https://login-example.net.other.com/",
    ] {
        assert!(!s.check_url(url, url, "document").block, "{url}");
    }
}

#[test]
fn dangerous_link_matches_exactly_without_scheme_or_fragment() {
    let s = shield(&[list("l", Category::Ads, "||ads.net^"), dangerous()], &[]);
    for url in [
        "https://sites.example.org/view/fake-bank?x=1",
        "http://sites.example.org/view/fake-bank?x=1#top",
        "https://SITES.example.org/view/fake-bank?x=1",
    ] {
        let v = s.check_url(url, url, "document");
        assert!(v.block, "{url}");
        assert_eq!(v.rule.as_deref(), Some("link"));
    }
    for url in [
        "https://sites.example.org/",
        "https://sites.example.org/view/fake-bank",
        "https://sites.example.org/view/fake-bank?x=2",
        "https://sites.example.org/view/fake-bank/?x=1",
    ] {
        assert!(!s.check_url(url, url, "document").block, "{url}");
    }
}

#[test]
fn subresources_and_frames_from_a_dangerous_host_are_not_looked_up() {
    let s = shield(&[list("l", Category::Ads, "||ads.net^"), dangerous()], &[]);
    for kind in ["script", "image", "subdocument", "xmlhttprequest"] {
        let v = s.check_url(
            "https://login-example.net/a.js",
            "https://news.example.com/",
            kind,
        );
        assert!(!v.block, "{kind}");
    }
}

#[test]
fn dangerous_beats_a_filter_list_exception() {
    let s = shield(
        &[
            list("fixes", Category::Fixes, "@@||login-example.net^$document"),
            dangerous(),
        ],
        &[],
    );
    let v = s.check_url(
        "https://login-example.net/",
        "https://login-example.net/",
        "document",
    );
    assert!(v.block);
    assert_eq!(v.category, Some(Category::Dangerous));
}

#[test]
fn emergency_exception_undoes_a_dangerous_host() {
    for rule in ["@@||login-example.net^", "@@||login-example.net^$document"] {
        let s = shield(
            &[list("l", Category::Ads, "||ads.net^"), dangerous()],
            &[list("emergency", Category::Harmful, rule)],
        );
        let v = s.check_url(
            "https://login-example.net/",
            "https://login-example.net/",
            "document",
        );
        assert!(!v.block, "{rule}");
        assert!(v.emergency, "{rule}");
        let v = s.check_url(
            "https://pay.scam.example/",
            "https://pay.scam.example/",
            "document",
        );
        assert!(v.block, "{rule} undoes only its host");
    }
}

#[test]
fn emergency_dangerous_list_is_marked_emergency() {
    let s = shield(
        &[
            list("l", Category::Ads, "||ads.net^"),
            list(
                "emergency-dangerous",
                Category::Dangerous,
                "urgent-phish.example\n",
            ),
        ],
        &[],
    );
    let v = s.check_url(
        "https://urgent-phish.example/",
        "https://urgent-phish.example/",
        "document",
    );
    assert!(v.block);
    assert!(v.emergency);
    assert_eq!(v.category, Some(Category::Dangerous));
}

#[test]
fn dangerous_lists_stay_out_of_the_filter_engine() {
    // A host line is not a filter rule: a script from it is not blocked, and
    // the line is not counted as a network rule.
    let s = shield(&[dangerous(), list("l", Category::Ads, "||ads.net^")], &[]);
    assert_eq!(s.stats().indexed_rules, 1);
    let v = s.check_url("https://login-example.net/x.js", "https://a.com/", "script");
    assert!(!v.block);
}

#[test]
fn only_dangerous_lists_still_build() {
    init();
    let s = Shield::build(&[dangerous()], &[], None, false).expect("build");
    let v = s.check_url(
        "https://login-example.net/",
        "https://login-example.net/",
        "document",
    );
    assert!(v.block);
}

#[test]
fn link_keys_drop_scheme_fragment_user_port_and_a_bare_slash() {
    assert_eq!(link_key("https://A.Example/").as_deref(), Some("a.example"));
    assert_eq!(link_key("http://a.example").as_deref(), Some("a.example"));
    assert_eq!(
        link_key("https://u:p@a.example:8443/P?q=1#f").as_deref(),
        Some("a.example/P?q=1")
    );
    assert_eq!(
        link_key("https://a.example?q").as_deref(),
        Some("a.example/?q")
    );
    assert_eq!(link_key("ftp://a.example/x"), None);
    assert_eq!(link_key("https:///x"), None);
    assert_eq!(link_key("about:blank"), None);
}

#[test]
fn link_hash_is_the_first_8_bytes_of_sha256() {
    // `printf 'a.example/x' | sha256sum`; test/dangerous.test.mjs
    // checks the build tool writes the same.
    assert_eq!(
        format!("{:016x}", link_hash("a.example/x")),
        "787dfc968ff5bde6"
    );
}

/// The cases test/dangerous.test.mjs runs too, so the two
/// implementations cannot drift apart.
fn vectors() -> serde_json::Value {
    serde_json::from_str(include_str!(
        "../../../../../tests/shield/vectors/url-expressions.json"
    ))
    .expect("vectors")
}

fn strings(value: &serde_json::Value) -> Vec<String> {
    value
        .as_array()
        .expect("an array")
        .iter()
        .map(|s| s.as_str().expect("a string").to_owned())
        .collect()
}

#[test]
fn url_expressions_are_host_suffixes_by_path_prefixes() {
    let v = vectors();
    let cases = v["expressions"].as_array().expect("cases");
    assert!(cases.len() > 20);
    for case in cases {
        let url = case["url"].as_str().expect("url");
        let got = url_expressions(url);
        assert_eq!(got, strings(&case["expressions"]), "{url}");
        assert!(got.len() <= MAX_EXPRESSIONS, "{url}");
        let mut unique = got.clone();
        unique.sort();
        unique.dedup();
        assert_eq!(unique.len(), got.len(), "{url} has no repeats");
    }
    assert_eq!(MAX_EXPRESSIONS, 30);
    assert_eq!(
        link_key("http://a.b.c/1/2.html?param=1").as_deref(),
        Some("a.b.c/1/2.html?param=1")
    );
    for case in v["hashes"].as_array().expect("hashes") {
        let key = case["key"].as_str().expect("key");
        assert_eq!(
            format!("={:016x}", link_hash(key)),
            case["line"].as_str().expect("line"),
            "{key}"
        );
    }
}

#[test]
fn a_listed_link_or_directory_is_matched_under_other_queries_hosts_and_files() {
    let v = vectors();
    let lookup = &v["lookup"];
    let text = format!(
        "{}\n{}\n",
        strings(&lookup["hosts"]).join("\n"),
        strings(&lookup["lines"]).join("\n")
    );
    let set = DangerSet::build([("phish", text.as_str())]);
    for hit in lookup["hits"].as_array().expect("hits") {
        let (url, host) = (hit["url"].as_str().unwrap(), hit["host"].as_str().unwrap());
        let found = set
            .find(host, url)
            .unwrap_or_else(|| panic!("{url} should match"));
        assert_eq!(found.list, "phish", "{url}");
        assert_eq!(found.entry, hit["entry"].as_str().unwrap(), "{url}");
    }
    for miss in lookup["misses"].as_array().expect("misses") {
        let (url, host) = (
            miss["url"].as_str().unwrap(),
            miss["host"].as_str().unwrap(),
        );
        assert!(set.find(host, url).is_none(), "{url} should load");
    }
}

#[test]
fn a_listed_page_is_stopped_under_another_query_by_the_engine() {
    let text = format!("{}\n", link_line("https://drop.example/a/b/c.php"));
    let s = shield(&[list("p", Category::Dangerous, &text)], &[]);
    for url in [
        "https://drop.example/a/b/c.php",
        "https://drop.example/a/b/c.php?id=9",
        "http://www.drop.example/a/b/c.php?id=9#top",
    ] {
        let v = s.check_url(url, url, "document");
        assert!(v.block, "{url}");
        assert_eq!(v.rule.as_deref(), Some("link"));
        assert_eq!(v.category, Some(Category::Dangerous));
    }
    // A script or image from the listed page's host is still not looked up.
    let v = s.check_url(
        "https://drop.example/a/b/c.php",
        "https://news.example.com/",
        "script",
    );
    assert!(!v.block);
}
