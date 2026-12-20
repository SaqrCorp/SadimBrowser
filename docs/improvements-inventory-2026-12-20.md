> **Provenance.** Recovered from the agent message of 20 December 2026; the contents are verbatim and the
> original file no longer exists. Frozen: it records what was decided at the time, including the parts since
> changed. A correction belongs in a new document that cites this one, not in an edit to it.

Exhaustive inventory, 89 lines, one finding each, statuses from your four. Sources: the two published comparison
Files and improvements.md. Withdrawn items are included at 71-73. Full text also at /downloads/sadim-audit/improvements-inventory.md.

# Inventory of every finding, one line each

Sources: the published source half and runtime half (source-compare.md, runtime-findings.md) and improvements.md.
Pinned: sadim bb4803e (2026-12-19), main checked live 2026-12-20. Statuses limited to the four asked for.

1. Space switching is a single hide-and-show pass with no animation — tabs/SadimSpaces.sys.mjs apply() — buildable now (chrome/JS change, tests possible).
2. No move-tab-to-space action and no drag between spaces — tabs/SadimSpaces.sys.mjs, tabs/SadimTabs.sys.mjs addContextMenuItem() line 190 — buildable now (chrome/JS change, tests possible; 4-5 h, needs the container re-open path).
3. Zen's space switch animates 250 ms — src/zen/spaces, prefs/zen/workspaces.yaml — deferred for a reason (Zen code, not ours; our equivalent is item 1).
4. Zen spaces carry swipe gestures, edge actions, wrap-around, per-space essentials and idle lock — src/zen/spaces, ZenSpacesSwipe, nsZenSwipeOverrides.cpp — deferred for a reason (1-2 weeks, gestures need a design pass).
5. Floorp workspaces are container-backed and synced — browser-features/modules/modules/workspaces (WorkspaceContainerBindings, FloorpWorkspacesSync) — deferred for a reason (2+ weeks, needs sync infrastructure).
6. Our tab context menu carries one Sadim item (vertical tabs) — tabs/SadimTabs.sys.mjs:190-230 — already exists in main.
7. Zen's tab menu carries change label/icon, share, split view and move-to-container — src/zen/tabs — deferred for a reason (each is a separate feature; move-to-space tracked as item 2).
8. Renaming or relabelling a single tab with an icon — no equivalent in our tree (tab groups have an editor for rename and recolour; single tabs do not); Zen has ZenTabRenamer.mjs — buildable now (chrome/JS change, tests possible; 3 h).
9. Zen folders and live folders — src/zen/folders, live-folders — deferred for a reason (1-2 weeks; our tab groups cover part of it).
10. Split view picker page — patches/0096-sadim-splitview-picker.patch (opentabs.css, opentabs-splitview.css) — already exists in main.
11. Split view in one step, or with draggable panes — browser/components/tabbrowser/content/tabbrowser-tabs.js and the split view code — needs an engine patch (what breaks: tab menu and tab lifecycle; a regression lands in a launch build).
12. Spring motion for the side panels — tabs/SadimPanels.sys.mjs, patches/0195-sadim-sidebar-motion.patch, springs in tabs/SadimTabsModel.sys.mjs — already exists in main.
13. Focus mode with reveal on the window's line and edge — tabs/SadimFocus.sys.mjs, prefs sadim.focus.* — already exists in main.
14. Focus mode is off in a fresh profile — settings/prefs.js sadim.focus.enabled — deferred for a reason (owner's product decision, not code).
15. Focus mode's one-time hint — tabs/SadimFocus.sys.mjs (sadim.focus.hintShown) — already exists in main.
16. Sidebar pages restyled to match the browser — patches/0178-sadim-sidebar-pages.patch, theme/browser/themes/shared/sadim/sidebar.css — already exists in main.
17. Keyboard-resizable splitters for the panels — patches/0170-sadim-sidebar-splitter.patch — already exists in main.
18. Settings as 14 XUL sections inside Firefox's preferences — patches/0045, 0185, 0188 — already exists in main.
19. Settings search focus behaviour — patches/0185, 0188 — already exists in main.
20. Floorp's settings as a React application — pages-settings — deferred for a reason (weeks, and nobody has asked for it).
21. Network speculative connections: network.http.speculative-parallel-limit 0 — settings/prefs.js — buildable now (chrome/JS change, tests possible; patch 0001 ready).
22. Link prefetch off: network.prefetch-next false — settings/prefs.js — buildable now (patch 0001 ready).
23. DNS prefetch off: network.dns.disablePrefetch true — settings/prefs.js — buildable now (patch 0001 ready).
24. DNS prefetch from HTTPS off: network.dns.disablePrefetchFromHTTPS true — settings/prefs.js — buildable now (patch 0001 ready).
25. Early Hints preconnect capped: network.early-hints.preconnect.max_connections 0 — settings/prefs.js — buildable now (patch 0001 ready).
26. Punycode addresses: network.IDN_show_punycode true — settings/prefs.js — buildable now (patch 0001 ready).
27. TLS session tickets not persisted: network.ssl_tokens_cache_persistence false — settings/prefs.js — buildable now (patch 0001 ready).
28. TLS 0-RTT off: security.tls.enable_0rtt_data false — settings/prefs.js — buildable now (patch 0001 ready).
29. HTTP/3 0-RTT off: network.http.http3.enable_0rtt false — settings/prefs.js — buildable now (patch 0001 ready).
30. Deprecated TLS versions off: security.tls.version.enable-deprecated false — settings/prefs.js — buildable now (patch 0001 ready).
31. Enterprise roots off: security.enterprise_roots.enabled false — settings/prefs.js — buildable now (patch 0001 ready).
32. MITM root auto-enable off: security.certerrors.mitm.auto_enable_enterprise_roots false — settings/prefs.js — buildable now (patch 0001 ready).
33. Referer trimmed across origins: network.http.referer.XOriginTrimmingPolicy 2 — settings/prefs.js — buildable now (cost: some hotlink-protected images stop loading).
34. WebGPU off: dom.webgpu.enabled false — settings/prefs.js — buildable now (cost: WebGPU pages fall back or fail).
35. WebSerial off and gated: dom.webserial.enabled false, dom.webserial.gated true — settings/prefs.js — buildable now (cost: none known for a consumer browser).
36. PDF scripting off: pdfjs.enableScripting false — settings/prefs.js — buildable now (cost: scripted PDF forms stop working).
37. Autoplay blocked: media.autoplay.default 5 — settings/prefs.js — buildable now (cost: videos need a click, which is the intent).
38. CRLite and OCSP policy change — settings/prefs.js, security.pki.crlite_mode 2 — deferred for a reason (needs the owner's decision on strictness).
39. Certificate pinning level 2 — settings/prefs.js security.cert_pinning.enforcement_level — deferred for a reason (breaks under TLS-intercepting antivirus and corporate proxies).
40. Safe negotiation required — settings/prefs.js security.ssl.require_safe_negotiation — deferred for a reason (old servers fail to connect).
41. RFP as a global default — settings/prefs.js privacy.resistFingerprinting — deferred for a reason (changes time zone, language and user agent; kills the Arabic-first argument).
42. EME off — settings/prefs.js media.eme.enabled — deferred for a reason (Netflix, Spotify web and Prime Video stop playing).
43. Geolocation providers off — settings/prefs.js geo.provider.* — deferred for a reason (the new tab's local weather dies).
44. Localhost HTTPS upgrade — settings/prefs.js dom.security.https_only_mode.upgrade_local — deferred for a reason (breaks local development).
45. Fingerprinting protection on in a fresh profile — settings/prefs.js sadim.shield.fingerprinting — buildable now (chrome/JS change, tests possible; patch 0002 ready).
46. SShield engine with signed bundles, lookalike matching and a deceptive-site page — shield/, components/sadimshield — already exists in main.
47. Arabic l10n larger than English (49 files vs 46) — l10n/ar — already exists in main.
48. Arabic digits, Franco-Arabic, fonts, Hijri dates, RTL accesskey details — patches 0092, 0130-0138, 0193, 0194 — already exists in main.
49. Zen's own Arabic at about 81% of its string lines — src/zen/locales/ar — deferred for a reason (competitor's gap; nothing to apply on our side).
50. Our bench harness and a stated method — tests/bench/bench.py, docs/PERFORMANCE.md — already exists in main.
51. New tab first paint at 229 ms against Brave's 120 ms — newtab/, components/sadimshield/SadimShieldBundle.sys.mjs, components/sadimperformance — buildable now (chrome/JS change; 4-6 h, gain uncertain, needs bench before and after).
52. Memory saver on by default after 120 minutes — components/sadimperformance/SadimMemorySaver.sys.mjs, settings/prefs.js sadim.memorysaver.* — already exists in main.
53. Energy saver on low battery — components/sadimperformance/SadimEnergySaver.sys.mjs, sadim.energysaver.* — already exists in main.
54. Data saver, off by default — components/sadimperformance/SadimDataSaver.sys.mjs, sadim.datasaver.enabled false — already exists in main.
55. Floorp's idle-memory-reclaim and tab-auto-unload pair — browser-features modules — already exists in main (our memory saver is the equivalent).
56. Zen's smooth-scroll and physics pref tuning — prefs/fastfox/smoothscroll.yaml — buildable now (prefs only, low risk, no visual claim without a capture).
57. Zen's mods system with a backend and a store — src/zen/mods (ZenModsBackend, ZenStyleSheetCache, marketplace actors) — deferred for a reason (4-8 weeks).
58. Floorp's three shipped skins — skins lepton, fluerial, noraneko — deferred for a reason (design work, not code).
59. Our theme, 291 files, a designed look rather than a mod API — theme/ — already exists in main.
60. Own update host, MAR certificates and an update log — patches 0030-0032 — already exists in main.
61. Crash reporter consent, summary only — patches 0035-0037 — already exists in main.
62. First-run screens with a locale question and an import step — settings/firstrun.json, patches 0020-0027 — already exists in main.
63. Arc importer turning Arc spaces into Sadim spaces — arcimport/, patches 0140-0146 — already exists in main.
64. Ctrl+B opens a bookmarks tree in Floorp and LibreWolf, not a tool panel — their chrome — deferred for a reason (competitor behaviour; our tab menu carries the vertical-tabs switch).
65. Zen's mods store works with search and sorts — zen-browser.app/mods — deferred for a reason (competitor's site).
66. LibreWolf and Floorp raise an unprompted translate prompt on Arabic pages — their chrome — deferred for a reason (competitor behaviour; our language offer is patch 0138).
67. Floorp shows a DRM banner in the Linux tarball — missing Widevine, not a pref — deferred for a reason (competitor packaging; we keep EME).
68. Zen opens at 1200x720 inside a 1440x900 display — harness observation — deferred for a reason (measurement caveat, not a product finding).
69. Reusing a profile after the harness kills a browser gives a restore screen — harness observation — deferred for a reason (measurement caveat).
70. Bench figures are warm-cache and two rounds only — bench-notes.md — already exists in main (caveats recorded beside every number).
71. A status bar for link targets — Firefox's own status panel — already exists in main; my earlier "missing" claim was withdrawn after filming shots/sadim-32-link.png.
72. A key for the actions list — features/SadimQuickActions.sys.mjs (">" and F2, via SadimFeatures.sys.mjs) — already exists in main; withdrawn.
73. A one-time hint for focus mode — tabs/SadimFocus.sys.mjs — already exists in main; withdrawn.
74. Mouse gestures — no module in our tree; Floorp has mouse-gesture — deferred for a reason (about a week, needs a design pass).
75. QR code generator — no module in our tree; Floorp has qr-code-generator — buildable now (chrome/JS change, tests possible; 2-3 h).
76. Notes — no module in our tree; Floorp has notes — deferred for a reason (weeks; a new surface, not a patch).
77. Browser share mode — no module in our tree; Floorp has browser-share-mode — deferred for a reason (weeks; new surface).
78. Profile manager — no module in our tree; Floorp has profile-manager — deferred for a reason (1-2 weeks).
79. PWA install and app windows — no module in our tree; Floorp has pwa — deferred for a reason (2-3 weeks).
80. Per-tab colour — no module in our tree (tab groups take a colour; single tabs do not); Floorp has browser-tab-color — buildable now (chrome/JS change, tests possible; 3 h).
81. Custom keybindings — no module in our tree; Zen has kbs — deferred for a reason (1 week).
82. Per-site CSS boosts — no module in our tree; Zen has boosts — deferred for a reason (1-2 weeks).
83. Link previews (glance) — no module in our tree; Zen has glance — deferred for a reason (1-2 weeks).
84. Media controls in the toolbar — no module in our tree; Zen has media — deferred for a reason (1 week).
85. A share surface of our own — no module in our tree; Zen has share — deferred for a reason (1 week).
86. Window drag on the page — no module in our tree; Zen has window-drag — deferred for a reason (small but engine-adjacent; verify before promising).
87. Watermark on the new tab — no module in our tree; Zen has watermark — deferred for a reason (cosmetic, design work).
88. Picture-in-picture — Firefox's own, retained in our tree (patches/0041 references it) — already exists in main.
89. Downloads, library, urlbar, migration, sync, welcome screens — Firefox's own, restyled by us — already exists in main.
