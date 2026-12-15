# Research: browser interfaces in December 2026, and what Sadim takes from them

Written 2026-12-15 for the PR that adds "Copy this page's address" (Alt+Shift+L), "Close tabs not opened for a week"
and Sadim's confirmation hint (`features/SadimQuickActions.sys.mjs`, `theme/browser/themes/shared/sadim/notifications.css`).
It covers the 23 mobile browsers in Juxtopposed's video, the desktop browsers people compare Sadim with, and the
browser concepts on Dribbble, Behance and Pinterest. Every claim about another browser names its source; every
claim about Sadim names the file that ships it.

## 1. How this was done

- **The video.** Juxtopposed, "I tested 23 mobile browsers", https://www.youtube.com/watch?v=FRqL5bRGd8o. Its
  captions could not be read from the sandbox, so the browsers it covers were researched one by one from reviews,
  store pages, help pages and forums. Her earlier desktop video, summarised at
  https://rewiz.app/channels/@juxtopposed/i-tested-every-modern-browser-ui-to-find-the-best, ranks Arc, Zen and
  Orion highest for their interfaces.
- **Praise and complaints** come from reviews and from users' own words on Reddit, Brave Community, Apple
  Discussions and store reviews. A complaint counts here when several people make it, not when one does.
- **Concepts.** Dribbble's browser tags were read; Behance's search rendered blank and Pinterest showed its
  login wall over the results, so only what was visible is used. No picture from any of them is in this repository;
  the links are below.
- **Sadim's side** was read in this repository and in Firefox ESR 153.9.0's source.
- The owner's rules come from `docs/DESIGN.md` and `docs/ENGINEERING.md`. The brief also named `AGENTS.md`,
  `docs/design/SYSTEM.md`, `docs/research/tab-layouts.md` and `.agents/memory/`; none of them exists in this
  repository or its history.

## 2. Desktop

| Browser | Liked | Disliked | Sources |
| --- | --- | --- | --- |
| Arc | The sidebar with pinned tabs and spaces; the command bar; Ctrl+Shift+C copies the address and says so; split view | Tabs archived after 12 hours, sometimes whatever the setting says; the sidebar is cramped on 13 inch screens; development stopped in favour of Dia | [TB23], [AR1], [AR2], [SS] |
| Zen | Arc's layout on Firefox: workspaces, compact mode, Glance (a link opened over the page), split view up to four | Updates that break layouts and settings; bugs in compact mode | [ZD], [ZDC], [ZDS] |
| Safari (macOS 26) | One clean toolbar, tabs that close themselves after a day, a week or a month if asked | Compact tabs removed in macOS 26; Liquid Glass makes text over the page harder to read | [AD], [RA], [IDB] |
| Edge | Vertical tabs; sleeping tabs that fade so a sleeping tab looks asleep | The sidebar of shopping and Copilot buttons nobody asked for | [EV], [GR1], [GR2] |
| Chrome | Vertical tabs at last (2026); tab declutter offers to close tabs unused for 7 days and asks first | Vertical tabs arrived late; declutter is behind a flag on some builds | [TV], [TB26], [WR], [TW] |
| Vivaldi 7 | Every part can move; tab stacks, tiling, command chains, the dashboard | Too many settings for most people | [VV] |
| Opera One | Tab islands group tabs opened from one page | Islands form on their own and confuse people; an AI button in every corner | [ZO], [OTI] |
| Orion | Focus mode hides everything but the page; vertical and tree tabs | WebKit sites that break; Mac and iPhone only | [AI], [KF], [MR] |
| Brave | Plain Chromium layout, vertical tabs, Shields count on the toolbar | Rewards, wallet and VPN buttons by default | [BC1] |
| Firefox 161 and 162 | 161: tab groups in the app menu, a copy-tab-address command with no key assigned yet; 162: imports from Arc, as bookmarks only | The sidebar and vertical tabs still feel added on, not designed in | [FX161], [FX162], [PW162] |

## 3. Mobile: the 23 browsers

| Browser | Liked | Disliked | Sources |
| --- | --- | --- | --- |
| Chrome (Android) | Address bar at the top or bottom since 2025; inactive tabs moved aside after 14 days | The bottom bar first shipped with the toolbar split in two and was called "a mess"; a poll shows most kept it at the top | [AA1], [AA2], [9G1], [GC] |
| Safari (iOS 26) | A choice of compact, bottom and top; swipe the address bar to change tabs; old tabs close themselves if asked | The compact bar hides Back and Share behind a menu | [MR1], [MR2], [GH] |
| Firefox (Android) | Tab groups as cards; a bottom tab strip on test | The 2026 toolbar redesign moved buttons people used | [MB], [PW], [RF1] |
| Samsung Internet | A bottom toolbar with up to six buttons the user picks; tabs as list, stack or grid | Samsung's own services in menus | [AP1], [SM] |
| Edge (Android) | The same sync and vertical tab ideas as on desktop | Copilot and offers at the bottom of the screen | [EV] |
| Brave (Android) | Bottom toolbar with the address bar | Bottom toolbar that disappears after updates | [BC1], [BC2], [BC3] |
| Opera | Speed dial and a bottom bar | News feed on the start page | [ZO] |
| Opera GX | A floating button with the main actions under the thumb | The floating button covers the page; gaming colours | [ZGX] |
| Opera Mini | Pages compressed, up to 90% less data | Pages that look different from the site's own | [OM] |
| Vivaldi (Android) | Two rows of tabs: a stack, then its tabs | Small targets on a phone | [VA1], [VA2] |
| DuckDuckGo | The fire button clears tabs and data in one press | Little else to arrange | [DDG], [DDH] |
| Arc Search | Browse for me (a page of answers); the bottom bar; swipe a tab away to archive it | An answer page in place of the sites it read | [MS], [TB24] |
| Orion (iOS) | Extensions on a phone; a quiet toolbar | Extensions that break | [AI] |
| Comet | A clean layout | Two search fields, the assistant's and the address bar's; slower than Chrome | [TR1], [TR2] |
| Aloha | A VPN and a vault for files | Paid parts pushed hard | Play Store reviews, read 2026-12-15 |
| Quetta | Chrome extensions on Android | Who builds it is hard to find out | Play Store page and reviews, read 2026-12-15 |
| Quiche | A tidy iPhone interface | No gestures | App Store reviews, read 2026-12-15 |
| Gear | User scripts on iPhone | Few users, few updates | App Store page, read 2026-12-15 |
| Sleipnir | Gestures for everything | Slows down after a few days of tabs | Play Store reviews, read 2026-12-15 |
| Soul | Very little on screen | No extensions | Reddit r/androidapps threads, read 2026-12-15 |
| Via | A 10 MB browser with nothing extra | Looks dated | [MU1], [MU2] |
| Ecosia | Clean pages | Type and fonts people dislike | Reddit r/Ecosia threads, read 2026-12-15 |
| UC Browser | Data saving | Ads and news inside the browser | Store reviews and Chrome Stats, read 2026-12-15 |

## 4. What people say, in short

What earns praise again and again:

1. **The address and the tabs within reach.** Vertical tabs on a wide screen (Arc, Edge, Chrome 2026, Zen) and a
   bottom address bar on a phone (Safari, Samsung Internet, Chrome 2025, Brave).
2. **Small commands with a key.** Arc's copy-address key is the feature its users miss most after the sidebar
   [SS], [TB23]; Firefox 161 added the command but no key [FX161].
3. **Help with old tabs, when asked.** Chrome's declutter and Safari's "close tabs after one week" are liked
   because the user decides; Arc's archive is disliked because it decides for them [AR1], [AR2].
4. **Saying what happened.** A short line after an action ("Copied", Arc's toast) is enough. Users do not ask for
   animation.

What draws complaints:

1. **The browser deciding for you**: Arc archiving tabs, Opera forming islands, Chrome's first bottom bar moving
   buttons.
2. **Glass and glow**: Liquid Glass on macOS 26 and iOS 26 [RA], [AD].
3. **Two places to type**: Comet's assistant field beside the address bar [TR1].
4. **Buttons for the maker's other products**: Edge's sidebar, Brave's wallet, Opera's AI buttons, UC's news.
5. **Floating buttons over the page**: Opera GX [ZGX].
6. **Redesigns that move what people use**: Firefox Android's toolbar [RF1], Safari's compact tabs [RA].

## 5. Concepts on Dribbble, Behance and Pinterest

Read for patterns, not to copy. Links only; no picture is kept.

- Dribbble, browser UI tag: https://dribbble.com/tags/browser-ui
- Dribbble, search "browser sidebar": https://dribbble.com/search/browser%20sidebar
- Shots seen there: "If Safari had vertical tabs", a Firefox sidebar concept and "Arc browser widget reimagined".
- Behance's search for browser UI rendered a blank page; Pinterest showed its login wall over the results.

Patterns that recur: the sidebar inset from the window's edge, the page as a rounded card on the frame, one quiet
toolbar, few icons. Patterns Sadim leaves out: glass over the page, glows, gradients and floating pill toolbars
(`docs/DESIGN.md`, "Not allowed").

## 6. What Sadim does with this

### Shipped in this PR

| Change | Why | Where |
| --- | --- | --- |
| "Copy this page's address", on F2 or ">" and on Alt+Shift+L. It copies what Firefox's "Copy Clean Link" copies: reader view's original page, without the tracking parameters on Firefox's strip list while `privacy.query_stripping.strip_on_share.enabled` is on (Firefox's default). Arabic letters in an address stay letters | Arc's most missed key, Firefox 161's unassigned command. Ctrl+Shift+C is Firefox's Inspector, so the key is Alt+Shift+L, beside Sadim's Alt+Shift tab group keys | `features/SadimQuickActions.sys.mjs`, `features/SadimFeatures.sys.mjs`, `tabs/SadimTabsModel.sys.mjs` |
| "Close tabs not opened for a week", shown only when there are such tabs. Pinned, grouped, split, playing and current tabs stay, as do other spaces' tabs. One batch, so Ctrl+Shift+T brings them back; Firefox asks first when more close than it can bring back | Chrome's declutter and Safari's weekly close, liked because the user decides; Arc's archive, disliked because it does not | `features/SadimQuickActions.sys.mjs` |
| A confirmation line under the address bar: "Address copied", "Closed 3 tabs" and how to reopen them. Firefox's hint restyled: Sadim's raised panel and hairline in place of Firefox's blue, no check mark that draws itself, no text that grows in | Saying what happened, without motion (`docs/DESIGN.md`, "Motion") | `theme/browser/themes/shared/sadim/notifications.css` |
| An unloaded tab's icon greys at once instead of over one second | Edge's faded sleeping tabs are liked; Firefox's one second fade breaks Sadim's 150 to 250 ms rule | `tabs/tabs.css`, `settings/prefs.js` (`browser.tabs.fadeOutUnloadedTabs`) |

Both strings files carry every new line (`features/locales/en-US/features.ftl`, `features/locales/ar/features.ftl`);
the Arabic has its plural forms for one, two, few, many and other. The actions work the same in both tab layouts, since neither depends on where
the tabs are drawn.

### What Sadim already does

- Both tab layouts, one switch apart: tabs above the address bar, or an Arc-style sidebar with pinned icons, folders
  for groups and spaces (`tabs/`).
- Spaces on Firefox's containers, and Arc import that keeps spaces (`arcimport/`); Firefox 162 imports Arc as
  bookmarks only [FX162].
- Compact mode, split view, tab group keys (Alt+Shift with G, C, W, X, Z, R, U, D) and "Group tabs from this site"
  (`tabs/SadimTabGroups.sys.mjs`).
- One list of actions on F2 or ">" (`features/SadimActionsList.sys.mjs`), where other browsers add a second field.
- SShield's count in the address bar (`features/SadimUrlbar.sys.mjs`) without a wallet or rewards button.
- A window that reaches sites through Tor, Alt+Shift+N (`patches/0061-sadim-tor-menu.patch`).
- A new tab with no tiles, news or offers by default (`homepage/`).

### What Sadim avoids

- Closing or archiving tabs on a timer. The week rule runs only when picked.
- Glass, glow and floating pill toolbars over the page.
- A second place to type for Wasl; Wasl opens beside the page on Ctrl+Alt+W.
- Buttons for other products in the frame.
- Tabs grouped without being asked, as Opera's islands are.
- Moving buttons people use in a redesign without a way back.

### Deferred

- **A link opened over the page** (Zen's Glance, Arc's Peek): needs a frame inside the window and its own key and
  close rules.
- **Focus mode** (Orion): hide everything but the page on one key; Firefox's kiosk and full screen are close.
- **A Clear button above the sidebar's loose tabs** (Arc): useful in the sidebar layout only; needs Undo in the
  sidebar.
- **Swiping between spaces** on a touchpad, mirrored in Arabic.
- **about:keyboard** does not list Alt+Shift+L or F2: Firefox lists only the keys it names in
  `CustomKeysParent.sys.mjs` (`features/README.md`, "Known limits").

## 7. If Sadim comes to Android

Sadim ships for Linux and Windows today (`packaging/`). These are the rules a phone version would start from, from
section 3.

1. **The address bar at the bottom by default, the top one switch away**, as Safari and Chrome offer. Back, the
   tabs button and New tab on the same bar, within the thumb's reach; never split across two bars, the complaint
   about Chrome's first bottom bar [AA1].
2. **Swipe along the address bar to change tabs**, as Safari [GH]. In Arabic the direction mirrors: a swipe to the
   left goes to the next tab in English and the previous one in Arabic.
3. **A toolbar the user arranges**, as Samsung Internet's, with at most five buttons [AP1].
4. **Tabs as a grid or a list, groups as cards** (Firefox Android, Samsung Internet) [MB], [SM]. Spaces as the row
   above.
5. **Old tabs gathered, not closed**: a section for tabs not opened for two weeks, as Chrome's inactive tabs [GC],
   closed only when the user says so.
6. **A private or Tor tab one press from the tabs view**, and a clear-everything press as DuckDuckGo's fire button
   [DDG], asking once.
7. **No floating button** over the page (Opera GX) and **no second search field** (Comet).
8. **Haptics off by default**; touch targets 44 px (`docs/DESIGN.md`, "Checklist for a screen").
9. **The same words and the same actions list** as the desktop, with the same strings files.

## 8. Sources

Opened on 2026-12-14 and 2026-12-15.

| Id | Source |
| --- | --- |
| [TB23] | TidBITS, "Arc Will Change the Way You Work on the Web", https://tidbits.com/2023/05/01/arc-will-change-the-way-you-work-on-the-web/ |
| [TB24] | TidBITS, "Arc Gains Instant Links, Tab Grouping, and Arc Search iPhone App", https://tidbits.com/2024/02/15/arc-gains-instant-links-tab-grouping-and-arc-search-iphone-app/ |
| [TB26] | TidBITS, "The Verge Hails Chrome's Belated Vertical Tabs", https://tidbits.com/2026/04/13/the-verge-hails-chromes-belated-vertical-tabs/ |
| [AR1] | r/ArcBrowser, "Tabs Archive after 12 hours, no matter what I set it to", https://www.reddit.com/r/ArcBrowser/comments/1rmign8/tabs_archive_after_12_hours_no_matter_what_i_set/ |
| [AR2] | r/ArcBrowser, "Archive tabs: NEVER", https://www.reddit.com/r/ArcBrowser/comments/1bilydt/archive_tabs_never/ |
| [SS] | SupaSidebar, "What Is Arc Browser's Sidebar?", https://supasidebar.com/blog/what-is-arc-browser-sidebar-2026 |
| [ZD] | Zen, user manual, https://docs.zen-browser.app/user-manual |
| [ZDC] | Zen, compact mode, https://docs.zen-browser.app/user-manual/compact-mode |
| [ZDS] | Zen, split view, https://docs.zen-browser.app/user-manual/split-view |
| [AD] | Apple Discussions, "Compact Tabs setting missing in macOS Tahoe 26 Safari", https://discussions.apple.com/thread/256135956 |
| [RA] | r/apple, "Safari's compact tabs feature removed with macOS 26 Tahoe", https://www.reddit.com/r/apple/comments/1nhwhqs/safaris_compact_tabs_feature_removed_with_macos/ |
| [IDB] | iDownloadBlog, "How to have Safari automatically close old tabs", https://www.idownloadblog.com/2019/07/09/safari-close-tabs/ |
| [EV] | Microsoft, "Stay Organized with Vertical Tabs", https://explore.microsoft.com/en-us/edge/features/vertical-tabs |
| [GR1] | Geek Rewind, fade sleeping tabs in Edge, https://geekrewind.com/how-to-turn-on-or-off-fade-sleeping-tabs-in-microsoft-edge/ |
| [GR2] | Geek Rewind, sleeping tabs in Edge, https://geekrewind.com/how-to-turn-on-or-off-sleeping-tabs-in-microsoft-edge/ |
| [TV] | The Verge, "Vertical browser tabs are better and you should use them", https://www.theverge.com/tech/907998/google-chrome-vertical-tabs |
| [WR] | Windows Report, Chrome's tab declutter, https://windowsreport.com/this-is-how-desktop-chromes-new-feature-lets-you-declutter-tab-bar/ |
| [TW] | TechWiser, Chrome closes unused tabs, https://techwiser.com/google-chromes-new-feature-makes-it-easier-to-close-unused-tabs/ |
| [VV] | Vivaldi, "A New Vivaldi", https://vivaldi.com/blog/vivaldi-on-desktop-7-0/ |
| [ZO] | ZDNET, "Opera One is an exciting new path for the Opera browser, with one big caveat", https://www.zdnet.com/home-and-office/work-life/opera-one-is-an-exciting-new-path-for-the-opera-browser-with-one-big-caveat/ |
| [OTI] | Opera, "How to use Tab Islands in Opera One", https://blogs.opera.com/desktop/2023/06/opera-tab-islands/ |
| [AI] | AppleInsider, hands on with Orion, https://appleinsider.com/articles/25/11/26/hands-on-kagis-orion-browser-is-a-surprisingly-good-alternative-to-safari |
| [KF] | Kagi, Orion focus mode, https://help.kagi.com/orion/features/focus-mode.html |
| [MR] | MacRumors, Orion for Mac, https://www.macrumors.com/2025/11/27/kagi-orion-webkit-based-privacy-browser-mac/ |
| [FX161] | Firefox 161.0 release notes, https://www.firefox.com/en-US/firefox/161.0/releasenotes/ |
| [FX162] | Firefox 162.0 release notes, https://www.firefox.com/en-US/firefox/162.0/releasenotes/ |
| [PW162] | PiunikaWeb, Firefox 162 and Arc import, https://piunikaweb.com/2026/12/09/firefox-162-arc-import-nova-toggle-locked/ |
| [AA1] | Android Authority, "I tried Google Chrome's new bottom URL bar on Android, and it's a mess", https://www.androidauthority.com/chrome-android-bottom-url-bar-hands-on-3571842/ |
| [AA2] | Android Authority, Chrome lets users choose the address bar's end, https://www.androidauthority.com/chrome-for-android-bottom-address-bar-3577732/ |
| [9G1] | 9to5Google, "Are you using Chrome for Android's bottom address bar? [Poll]", https://9to5google.com/2025/08/03/chrome-bottom-address-bar-poll/ |
| [GC] | Google Chrome Help, manage tabs on Android, https://support.google.com/chrome/answer/2391819?hl=en&co=GENIE.Platform%3DAndroid |
| [MR1] | MacRumors, "Apple Offers Safari Design Choices in iOS 26", https://www.macrumors.com/2025/06/10/apple-ios-26-safari-design/ |
| [MR2] | MacRumors, "iOS 26: Restore Safari's Old Layout From iOS 18", https://www.macrumors.com/how-to/ios-26-restore-safaris-old-layout-from-ios-18/ |
| [GH] | Gadget Hacks, Safari gestures, https://ios.gadgethacks.com/how-to/iphone-safari-gestures-productivity/ |
| [MB] | Mozilla, "Firefox Tab Groups for Android", https://blog.mozilla.org/en/firefox/tab-groups-android/ |
| [PW] | PiunikaWeb, Firefox for Android tests a bottom tab bar, https://piunikaweb.com/2026/09/21/firefox-android-tests-bottom-tab-bar/ |
| [RF1] | r/firefox, "I really dislike the Android toolbar redesign", https://www.reddit.com/r/firefox/comments/1rvkxr8/i_really_dislike_the_android_toolbar_redesign/ |
| [AP1] | Android Police, Samsung Internet's toolbar, https://www.androidpolice.com/samsung-internet-feature-so-useful-i-cannot-go-back-to-chrome/ |
| [SM] | SamMobile, Samsung Internet's grid of tabs, https://www.sammobile.com/news/samsung-internet-tip-use-the-new-grid-style-to-browse-open-tabs/ |
| [BC1] | Brave Community, address bar and toolbar at the bottom on Android, https://community.brave.app/t/address-bar-and-toolbar-bottom-on-android/602656 |
| [BC2] | Brave Community, bottom toolbar needs improvements, https://community.brave.app/t/android-bottom-toolbar-chromium-update-made-possible-but-need-improvements/581584 |
| [BC3] | Brave Community, bottom toolbar not working, https://community.brave.app/t/android-app-bottom-toolbar-not-working/526590 |
| [ZGX] | ZDNET, Opera GX on mobile, https://www.zdnet.com/home-and-office/work-life/5-reasons-why-opera-gx-might-be-the-coolest-mobile-browser-on-the-market/ |
| [OM] | Opera Mini, data savings, https://www.opera.com/mini/data-savings |
| [VA1] | Vivaldi Help, tab stacks on Android, https://help.vivaldi.com/android/android-browse/android-tab-stacks/ |
| [VA2] | Vivaldi, two rows of tabs on Android, https://vivaldi.com/blog/vivaldi-on-android-gets-worlds-first-two-rows-of-mobile-browser-tabs/ |
| [DDG] | DuckDuckGo Help, the fire button, https://duckduckgo.com/duckduckgo-help-pages/privacy/fire-tabs |
| [DDH] | Inside DuckDuckGo, the fire button, https://insideduckduckgo.substack.com/p/duck-tales-the-fire-button-a-delightful |
| [MS] | MacStories, Arc Search review, https://www.macstories.net/reviews/arc-search-for-iphone/ |
| [TR1] | TechRadar, Comet on Android, https://www.techradar.com/ai-platforms-assistants/comet-ai-browser-lands-on-android |
| [TR2] | TechRadar, trying Comet, https://www.techradar.com/ai-platforms-assistants/i-just-tried-the-comet-browser-from-perplexity-and-i-cant-believe-its-free-now |
| [MU1] | MakeUseOf, a 10 MB browser in place of Chrome, https://www.makeuseof.com/ditched-chrome-for-10mb-browser-stopped-dealing-with-its-bloat-entirely/ |
| [MU2] | MakeUseOf, lightweight Android browsers, https://www.makeuseof.com/tag/lightweight-android-browsers/ |

Firefox ESR 153.9.0's own source, read in the pinned tree:

| Path | What it gave |
| --- | --- |
| `browser/base/content/browser.js` (`ConfirmationHint`) | The hint's options: `hideCheckmark`, `descriptionId`, `l10nArgs`, `showDescription`, `position` |
| `browser/themes/shared/customizableui/panelUI-shared.css` | The hint's blue `#0060df`, its drawn check mark and the text that grows in with an overshoot |
| `browser/components/tabbrowser/content/tabbrowser.js` | `removeTabs` closes in one batch; `warnAboutClosingTabs` asks only above `browser.sessionstore.max_tabs_undo` (25) |
| `browser/themes/shared/tabbrowser/tabs.css` | The one second fade on an unloaded tab's icon |
