# First-run welcome: research for Sadim's redesign

Every source below was opened on 2026-12-12 unless marked otherwise. Reddit refused every request (403), so Reddit
items are search-result snippets only and are labelled that way. Vendor source code describes what is in the
repository today, not always what a downloaded build shows. The design that came out of this is round 3 of
`docs/design/REDESIGN.md`.

## 1. What other browsers show on first run

| Browser | What it shows | Good | Bad | Sources |
| --- | --- | --- | --- | --- |
| Firefox (trunk and ESR 140) | Full-page `about:welcome`. Screens appear only when they apply: Easy Setup (pin, set default, and on ESR 140 import, all three `defaultValue: true` behind "Save and continue"), language mismatch, import (embedded migration wizard), add-ons, a closing "Start browsing". Tab layout strings exist but are not in the default list. | Steps hide when not needed; "Skip this step" on each; progress bar; admins can turn it off | Pin, default and import pre-ticked and bundled behind one button; pinning silently did nothing on Microsoft Store installs | [first-run docs](https://firefox-source-docs.mozilla.org/browser/components/asrouter/docs/first-run.html), [AboutWelcomeDefaults main](https://raw.githubusercontent.com/mozilla-firefox/firefox/main/browser/components/aboutwelcome/modules/AboutWelcomeDefaults.sys.mjs), [AboutWelcomeDefaults esr140](https://raw.githubusercontent.com/mozilla-firefox/firefox/esr140/browser/components/aboutwelcome/modules/AboutWelcomeDefaults.sys.mjs), [onboarding.ftl](https://raw.githubusercontent.com/mozilla-l10n/firefox-l10n-source/main/browser/browser/newtab/onboarding.ftl), [bug 1949263](https://bugzilla.mozilla.org/show_bug.cgi?id=1949263) |
| Brave | brave-core master: welcome and default ("Maybe later" beside "Set as default"), import ("Start from scratch" or pick a browser and data types), appearance (horizontal or vertical tabs, theme), toolbar (Leo, Wallet, Rewards, VPN), metrics with P3A and crash reports ticked. Ends on "Start browsing". | Decline beside every ask; data types chosen; steps hide | Analytics ticked for the user; Wallet and Rewards promoted; a 2021 bug kept analytics on after the user turned it off | [issue 26378](https://github.com/brave/brave-browser/issues/26378), [welcome strings](https://raw.githubusercontent.com/brave/brave-core/master/components/resources/brave_welcome_page_strings.grdp), [step list](https://raw.githubusercontent.com/brave/brave-core/master/browser/resources/brave_welcome_page/components/use_step_list.ts), [metrics step](https://raw.githubusercontent.com/brave/brave-core/master/browser/resources/brave_welcome_page/components/metrics_step.tsx), [issue 14160](https://github.com/brave/brave-browser/issues/14160) |
| Arc | Recorded 2022 flow of about 28 screens: account sign-up first, import, colour, favourites, integrations, ad blocker, default, guide. New accounts closed on 2026-10-22; Arc stops working on 2026-12-22. | Import early; reviewers called it delightful | An account before any use | [Page Flows](https://pageflows.com/post/mac-os/onboarding/arc/), [arc.net](https://arc.net/), [The Verge](https://www.theverge.com/23462235/arc-web-browser-review), [BGR](https://www.bgr.com/tech/i-want-to-try-the-trendy-arc-browser-but-not-if-they-force-me-to-register-an-account/) |
| Vivaldi | 8.0 offers six layout presets in onboarding, changeable later; blocking level chosen in onboarding; a 2026 snapshot tested an accessibility step | Layout as one choice; blocking is a real choice | Scattered keyboard focus; re-running onboarding overwrote settings (4.0) | [8.0](https://vivaldi.com/blog/vivaldi-on-desktop-8-0/), [blocking help](https://help.vivaldi.com/desktop/privacy/tracking-and-ad-blocking/), [snapshot 3969.3](https://vivaldi.com/blog/desktop/easier-onboarding-for-all-users-vivaldi-browser-snapshot-3969-3/), [4.0](https://vivaldi.com/blog/vivaldi-4-0/) |
| Opera | 2023: theme, wallpaper, ad blocker on or off, sidebar apps, import; afterwards an Easy Setup panel keeps them | Every step changeable later | Only a 2023 full step list found | [Dave's Computer Tips](https://davescomputertips.com/opera-update-screws-up-browser-yet-again/), [Opera help](https://help.opera.com/en/get-started/), [PiunikaWeb](https://piunikaweb.com/2026/10/27/opera-one-developer-update-one-rebranding-customization-widget/) |
| Edge | About five screens: Microsoft account first, bundled personalisation consent, import, theme, new tab layout; a compact version in testing since November 2026 | A decline on each ask | Sign-in first; consent bundled; admins widely turn it off | [informaticar](https://www.informaticar.net/how-to-configure-and-debloat-microsoft-edge/), [woshub](https://woshub.com/hide-first-run-experience-edge/), [WindowsForum](https://windowsforum.com/news/microsoft-edge-tests-compact-first-run-setup-on-windows-11-with-google-data-import.453874/) |
| Chrome | Sign-in pitch with "Stay signed out", the EEA search choice screen, a default-browser screen with "No thanks"; Canary tests default and pin together | Decline always offered; neutral EU screen | Sign-in pitch first; the EU screen blocks until a choice | [profiles strings](https://raw.githubusercontent.com/chromium/chromium/main/chrome/app/profiles_strings.grdp), [Chrome help](https://support.google.com/chrome/answer/15290248?hl=en), [choice screen](https://www.google.com/chrome/choicescreen/), [Windows Report](https://windowsreport.com/chrome-now-asks-to-become-the-default-browser-on-windows-during-first-launch/) |
| Zen (Firefox based) | One card at a time with Back and "Skip for now": import ("NO, start fresh" selected), workspace colours, search engine, block ads, essentials, default ("NO, still exploring my options" selected). Detects Arc and offers its import. | Safe "No" defaults; honest wording; short | Blocking on by installing an extension | [ZenWelcome.mjs](https://raw.githubusercontent.com/zen-browser/desktop/dev/src/zen/welcome/ZenWelcome.mjs), [zen-welcome.ftl](https://raw.githubusercontent.com/zen-browser/desktop/dev/locales/en-US/browser/browser/zen-welcome.ftl), [toolfolio](https://toolfolio.com/articles/how-to-migrate-from-arc-to-zen-browser-spaces-pinned-tabs-and-folders) |
| Safari (Mac) | No wizard; imports from the old default browser, then Keep, Remove or Decide later | No screens, reversible | Imports before asking | [Apple support](https://support.apple.com/guide/safari/import-bookmarks-and-passwords-ibrw1015/mac) |

## 2. What people say

Praise:

- Arc: "the onboarding process is actually thoroughly delightful" ([The Verge](https://www.theverge.com/23462235/arc-web-browser-review)).
- Zen: "There's no barrage of pop-ups asking you to sign into a dozen different cloud services." ([LinuxNest](https://www.linuxnest.com/zen-browser-in-depth-review-the-best-of-firefox-meets-modern-design/)); "every card can be changed later in Settings, so you cannot get it wrong." ([ComputingForGeeks](https://computingforgeeks.com/install-zen-browser-ubuntu/)).
- Choice screens raised satisfaction with "the extent to which I felt in control" by 12% ([Mozilla](https://blog.mozilla.org/en/mozilla/browser-choice-screen-study/)).

Complaints:

- Forced accounts (Arc): "Requiring to create a user account in order to use the browser is unacceptable." ([HN 40212611](https://news.ycombinator.com/item?id=40212611)); "I uninstalled it as soon as I launched it to a sign in screen." ([HN 36862546](https://news.ycombinator.com/item?id=36862546)).
- Edge: "Most users find the initial setup wizard for Microsoft Edge annoying and prefer to skip it." ([woshub](https://woshub.com/hide-first-run-experience-edge/)); Edge "blocks the doorway, and asks you to sit through a multi-page orientation slideshow" ([WindowsForum](https://windowsforum.com/news/microsoft-edge-tests-compact-first-run-setup-on-windows-11-with-google-data-import.453874/)).
- Default nags (Firefox): "anyone who deselected that check-box isn't going to think - 'ok now Firefox will only sporadically check'" ([HN 26873740](https://news.ycombinator.com/item?id=26873740)).
- Upsell (Brave): "a wallet that popped up in the toolbar you seemingly can't uninstall" ([HN 35736236](https://news.ycombinator.com/item?id=35736236)).
- Imports that drop data: "It's still missing extensions though." ([How-To Geek](https://www.howtogeek.com/switched-from-chrome-to-brave-for-privacy-features/)); Firefox pin: "Actual: Nothing happens. No prompt, no pinning." ([bug 1949263](https://bugzilla.mozilla.org/show_bug.cgi?id=1949263)).
- Keyboard (Vivaldi): "keyboard input focus is all over the place" ([Vivaldi forum](https://forum.vivaldi.net/topic/116259/easier-onboarding-for-all-users-vivaldi-browser-snapshot-3969.3)); re-running overwrote settings ([Vivaldi forum](https://forum.vivaldi.net/topic/62322/vivaldi-4-0-onboarding-should-not-change-my-existing-settings)).
- Reddit, snippets only (not opened, 403): "a pop-up forces me to chose my preferred search engine" ([r/chrome](https://www.reddit.com/r/chrome/comments/1d8n0ua/when_i_open_chrome_a_popup_forces_me_to_chose_my/)); "Please don't pin things in my Start Menu" ([r/firefox](https://www.reddit.com/r/firefox/comments/yafogu/please_dont_pin_things_in_my_start_menu_please/)).

## 3. Best practice

| Principle | Source |
| --- | --- |
| Skip onboarding when you can; avoid feature promotion at first launch; customisation, if asked, is brief with Skip and progress | [NN/g, mobile onboarding](https://www.nngroup.com/articles/mobile-app-onboarding/), [NN/g, skip it](https://www.nngroup.com/videos/onboarding-skip-it-when-possible/) |
| Prefer help in context to tutorials, which are quickly forgotten | [NN/g, tutorials](https://www.nngroup.com/articles/onboarding-tutorials/) |
| One thing per page: one decision, one question; justify every question | [GOV.UK form structure](https://www.gov.uk/service-manual/design/form-structure), [GDS blog](https://designnotes.blog.gov.uk/2015/07/03/one-thing-per-page/) |
| Preselection is a deceptive pattern | [deceptive.design](https://deceptive.design/types/preselection/), [NN/g, deceptive patterns](https://www.nngroup.com/articles/deceptive-patterns/) |
| Pre-ticked boxes are not consent | [GDPR Recital 32](https://gdpr-info.eu/recitals/no-32/), [Planet49, C-673/17](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:62017CJ0673) |
| Interfaces must not deceive or manipulate (an analogy for a browser, binding on platforms) | [DSA Article 25](https://dsa-library.com/article/25/) |
| Choice screens work best during setup | [Mozilla study](https://research.mozilla.org/browser-competition/choicescreen/) |
| Forced accounts cost users (checkout data, used as an analogy) | [Baymard](https://baymard.com/research-articles/make-guest-checkout-prominent) |
| Visible focus, focus not hidden, 24 px targets, no repeated entry | WCAG 2.2: [2.4.7](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html), [2.4.11](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html), [2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [3.3.7](https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html) |

## 4. What Sadim takes from this

| Finding | Sadim's welcome |
| --- | --- |
| Pre-ticked pin, default, import and telemetry (Firefox, Brave) | No checkbox anywhere. The two single choices start on the setting a fresh profile already has (tabs at the top, SShield Standard), so Continue changes nothing |
| Several asks behind one button | One decision per screen: language, import, tab layout, SShield level, default browser |
| Default asked before use and again later | Asked once, only when Sadim is not already default, with an equal "Not now" and the line "Sadim will not ask again" |
| Forced accounts and promos | No account, no sign-in, no upsell. The last screen names four things Sadim has, each with the key or place that opens it |
| No way out | Every screen has Skip (next step) and Skip setup (straight to the new tab) |
| Arc closing on 2026-12-22 | The import screen lists Arc beside other browsers (Sadim's own importer, `arcimport/`) and brings spaces, pinned tabs and tab groups |
| Imports that drop data silently | Firefox's wizard shows what came over, by type and count |
| Steps that do nothing | Default hides when Sadim is default; SShield hides when SShield is off; import hides without the embedded wizard |
| Keyboard focus | Firefox's page keeps focus order; targets are at least 24 px; motion is 150 to 250 ms and none under reduced motion |
| Tab layout as onboarding (NN/g says visual choices do not belong) | Kept, because tab placement changes how the browser works, not how it looks; Vivaldi and Brave ask it too |

## 5. Every source opened on 2026-12-12

Browsers: the Firefox, Brave, Chromium, Zen, Vivaldi, Opera, Edge, Arc and Apple links in section 1, plus
[Brave issue 51707](https://github.com/brave/brave-browser/issues/51707),
[43883](https://github.com/brave/brave-browser/issues/43883),
[40157](https://github.com/brave/brave-browser/issues/40157),
[use_available_metrics.ts](https://raw.githubusercontent.com/brave/brave-core/master/browser/resources/brave_welcome_page/components/use_available_metrics.ts),
[welcome_step.tsx](https://raw.githubusercontent.com/brave/brave-core/master/browser/resources/brave_welcome_page/components/welcome_step.tsx),
[appearance_step.tsx](https://raw.githubusercontent.com/brave/brave-core/master/browser/resources/brave_welcome_page/components/appearance_step.tsx),
[welcome_page_features.cc](https://raw.githubusercontent.com/brave/brave-core/master/browser/ui/webui/brave_welcome_page/welcome_page_features.cc),
[generated_resources.grd](https://raw.githubusercontent.com/chromium/chromium/main/chrome/app/generated_resources.grd),
[Zen workspaces](https://docs.zen-browser.app/user-manual/workspaces),
[Vivaldi 8.3](https://vivaldi.com/blog/vivaldi-on-desktop-8-3/),
[how to switch to Vivaldi](https://vivaldi.com/blog/how-to-switch-to-vivaldi/),
[Edge privacy](https://learn.microsoft.com/en-us/legal/microsoft-edge/privacy),
[Windows Central](https://www.windowscentral.com/software-apps/microsoft-edge-google-login-support-in-july),
[XDA](https://www.xda-developers.com/i-switched-from-chrome-to-this-open-source-browser/).

Feedback: the Hacker News, Vivaldi forum, How-To Geek and LinuxNest links in section 2, plus
[HN 35207830](https://news.ycombinator.com/item?id=35207830),
[HN 29243092](https://news.ycombinator.com/item?id=29243092),
[The Register](https://www.theregister.com/software/2025/06/03/microsoft-will-stop-pestering-windows-users-about-edge-in-eu/372853),
[The Verge, DMA](https://www.theverge.com/news/678350/microsoft-dma-windows-10-11-bing-edge).

Practice, law and accessibility: the links in section 3, plus
[Smashing Magazine 2016](https://www.smashingmagazine.com/2016/06/complete-roadmap-building-delightful-onboarding-experience-mobile-app-users/),
[WCAG 3.2.6](https://www.w3.org/WAI/WCAG22/Understanding/consistent-help.html),
[WCAG 3.3.8](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html),
[Mozilla blog](https://blog.mozilla.org/en/mozilla/browser-choice-screen-study/).

Could not open, not used as evidence: Brave's Quickstart help (403), Arc's sunset article (403), every reddit.com
address (403), the Firefox esr115 copy of AboutWelcomeDefaults (404).
