> **Provenance.** Recovered from the agent message of 20 December 2026; the contents are verbatim and the
> original file no longer exists. Frozen: it records what was decided at the time, including the parts since
> changed. A correction belongs in a new document that cites this one, not in an edit to it.

Proposed dev2 scope, from the inventory, nothing started. Every pref in Tier 1 was checked against
settings/prefs.js just now: none of the ten is set in our tree today, so none is a duplicate.
Full text also at /downloads/sadim-audit/dev2-proposal.md.

# Proposed dev2 list

Everything in the inventory marked buildable now that dev1 did not take, plus the deferred items whose real
reason is "not tonight" rather than weeks, plus the two dev1 exclusions with a recommendation each.
Sizes are working hours including a test and a capture. Risk says what kind of change it is.

## Tier 1: pref-only, no user-visible behaviour to regress (about 6 h together)

1. Referer trimmed across origins. settings/prefs.js, network.http.referer.XOriginTrimmingPolicy 2. 0.5 h.
   Risk: pref only. Cost: hotlink-protected images may stop loading; worth one round of browsing the sites we
   care about before it ships.
2. WebGPU off. settings/prefs.js, dom.webgpu.enabled false. 0.25 h. Risk: pref only. Cost: WebGPU pages fall
   back to Canvas/WebGL or fail.
3. WebSerial off and gated. settings/prefs.js, dom.webserial.enabled false, dom.webserial.gated true. 0.25 h.
   Risk: pref only. No consumer cost.
4. PDF scripting off. settings/prefs.js, pdfjs.enableScripting false. 0.25 h. Risk: pref only. Cost: scripted
   PDF forms stop working.
5. Autoplay blocked. settings/prefs.js, media.autoplay.default 5. 0.25 h. Risk: pref only. Cost: videos need a
   click, which is the intent.
6. Smooth-scroll and physics tuning. settings/prefs.js, the values Zen carries in prefs/fastfox/smoothscroll.yaml.
   2 h. Risk: pref only, but it changes a feel, so it needs a capture before and after and the claim stays
   "different", not "better".
7. CRLite and OCSP policy. settings/prefs.js, security.pki.crlite_mode 2 with the OCSP pair. 0.5 h. Risk: pref
   only, but it is a strictness decision: it removes a class of OCSP errors and stops hard-failing. Needs his word.
8. Certificate pinning level 2. settings/prefs.js, security.cert_pinning.enforcement_level 2. 0.25 h. Risk: pref
   only, and a real cost: breaks under TLS-intercepting antivirus and corporate proxies. Needs his word.
9. Safe negotiation required. settings/prefs.js, security.ssl.require_safe_negotiation true. 0.25 h. Risk: pref
   only. Cost: old servers fail to connect.

## Tier 2: chrome/JS, tests possible (about 14 h together)

10. Per-tab colour. tabs/SadimTabs.sys.mjs plus theme/browser/themes/shared/sadim/. 3 h. Risk: chrome JS and CSS,
    no engine patch. Tab groups already take a colour; this is the single-tab case.
11. Rename or relabel a single tab, with an icon. tabs/SadimTabs.sys.mjs, strings in tabs/locales (en-US and ar).
    3 h. Risk: chrome JS. The tab group editor already does this for groups, so the pattern exists.
12. QR code generator. A new module beside features/, entry in the toolbar menu or the actions list. 2-3 h. Risk:
    chrome JS plus one dependency-free encoder; the only risk is a third-party library we would rather not add.
13. Window watermark on the new tab. newtab/ and theme. 3 h. Risk: chrome and CSS only, but it is a design call
    and needs a look from him before it ships.
14. Tab menu: share the page, move the tab to a container. tabs/SadimTabs.sys.mjs addContextMenuItem(). 3 h. Risk:
    chrome JS, menu only. Move-to-space is already dev1; this is the container and share pair beside it.

## Tier 3: the two dev1 exclusions, with my honest read

15. One-step split view. browser/components/tabbrowser/content/tabbrowser-tabs.js and the split view code. 4 h plus
    regression time. Risk: engine patch. Recommendation: not in dev2. The picker works, the gain is one click, and
    an engine patch in the tab menu is the exact change that turns a launch week into a bug hunt. Put it in the
    first build after the release, where a regression costs a patch instead of the launch.
16. New tab first paint. newtab/, components/sadimshield/SadimShieldBundle.sys.mjs, components/sadimperformance/.
    4-6 h. Risk: chrome JS, but it changes when protection decisions are ready. Recommendation: take it into dev2
    only as a measurement first. Run tests/bench/bench.py before, make the deferral, run it after; ship it if the
    new-tab number moves and the shield still blocks the same things on the first page. If the number does not
    move, drop it and say so, rather than carry an unmeasured change into a release.

## Not in dev2, and why

Boosts (per-site CSS), link previews, media controls, a share surface, custom keybindings, folders: each is about
a week, and each is a new surface rather than a fix. Notes, a share mode, a profile manager, PWA install: weeks
each. Mods system: 4-8 weeks. Spaces parity with Zen (gestures, essentials, lock): 1-2 weeks. Workspace sync:
2+ weeks. None of them belongs in a build whose purpose is "every remaining error is fixed".

## What I would put in front of him as the shape of dev2

Tier 1 and Tier 2 are 20 hours of work, mostly small, and every one of them is a defect or a gap a reviewer can
name. Tier 3 is where the risk is, and my read is that neither belongs in this build: one is an engine patch, the
other is a change we cannot yet prove helps.
