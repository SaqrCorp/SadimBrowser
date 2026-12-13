# Settings and built-in pages: research (2026-12-12)

This note collects what other browsers and operating systems do with their Settings pages and built-in pages, what users praise and complain about, and what design guidance says. It is input for redesigning Sadim's Settings (about:preferences) and its built-in about: pages. Sadim is a Firefox ESR fork by Saqr Tech, in Arabic and English, with right-to-left support. Every claim below cites a numbered source. Rows marked "snippet" were read only as a search result snippet (the page blocked fetching or was not opened); treat those as weaker evidence. No images are copied here; open the links to see them.

## Sources

| # | Source | What it shows or says | URL | Opened |
| --- | --- | --- | --- | --- |
| 1 | Firefox Nightly News, "Settings Are Getting a New Look!" (May 20, 2026) | Firefox's Settings redesign on by default in Nightly. Research found crowded areas, hard to find controls, inconsistent terms. Changes: more pages with less on each, clearer grouping, better labels and helper text, one design system. Search bar kept. Planned for Firefox 152. | https://blog.nightly.mozilla.org/2026/05/20/settings-are-getting-a-new-look/ | 2026-12-12 |
| 2 | Firefox blog, "Firefox is easier than ever to customize" (June 16, 2026) | Release post. The old "General" page is retired; its options move to Appearance, Accessibility, Languages, Tabs and browsing. Based on interviews, usability tests, card sorting and usage data. Existing preferences unchanged; search helps find moved items. | https://blog.mozilla.org/en/firefox/firefox-settings/ | 2026-12-12 |
| 3 | Mozilla Connect, "The redesign of Settings is now enabled by default in Nightly" | Mozilla: "Over time, Settings had become harder to navigate". A user: "it already feels less overwhelming than before." | https://connect.mozilla.org/t5/discussions/the-redesign-of-settings-is-now-enabled-by-default-in-nightly/td-p/125382 | 2026-12-12 (snippet) |
| 4 | Mozilla Connect, "Firefox Settings Design: Share Your Input!" | Mozilla asks for input early in the redesign. A user: "A lot of people leave firefox just because of this." | https://connect.mozilla.org/t5/discussions/firefox-settings-design-share-your-input/m-p/66254 | 2026-12-12 (snippet) |
| 5 | Reddit r/firefox, "Firefox 152.0!" | A user: "I really don't like the new settings page design. It got quite similar with other chrome based browsers." | https://www.reddit.com/r/firefox/comments/1u7cqt8/firefox_1520/ | 2026-12-12 (snippet) |
| 6 | Reddit r/firefox, "New Settings Redesign: Please bring back the ability to remove Additional search engines" | A Nightly tester likes the redesign but lost a control (removing extra search engines). | https://www.reddit.com/r/firefox/comments/1t4ajl3/new_settings_redesign_please_bring_back_the/ | 2026-12-12 (snippet) |
| 7 | GitHub brave/brave-browser #955, "Redesign brave://settings" (2018 to 2019) | First Brave settings redesign: left sidebar with Brave icons, orange highlight. QA asks "Should hover over settings sidebar have visual feedback". A user: "I have got used to the current layout, wish this update doesn't come soon". The Extensions page lost the sidebar, so a user could not reach keyboard shortcuts. | https://github.com/brave/brave-browser/issues/955 | 2026-12-12 |
| 8 | GitHub brave/brave-browser #37507, "Update design for browser Settings to use new design style" (2024, closed 2025) | Brave moves Settings to its Nala design system (before and after mockups). A user says the top bar color clashes with the indigo buttons. | https://github.com/brave/brave-browser/issues/37507 | 2026-12-12 |
| 9 | GitHub brave/brave-browser #42917, "Update History / Bookmarks / Downloads settings pages to new design tokens" | Brave brings History, Bookmarks and Downloads pages to the same design as the new Settings. | https://github.com/brave/brave-browser/issues/42917 | 2026-12-12 (snippet) |
| 10 | Brave Help Center, "How do I configure global and site-specific Shields settings?" | Shields can "sometimes cause sites to break"; users can change every Shields setting for the current site from the panel. | https://support.brave.app/hc/en-us/articles/360023646212-How-do-I-configure-global-and-site-specific-Shields-settings | 2026-12-12 (snippet) |
| 11 | Brave blog, "Brave 1.38 brings privacy enhancements" (2022) | Refreshed Shields panel. Protections on by default, "no settings to configure". Redesign makes it easier to adjust Shields when a page breaks. | https://brave.com/blog/1.38-release/ | 2026-12-12 |
| 12 | gHacks, "Brave 1.38 launches with improved Shields panel" | "The redesigned Shields panel lacks an option to display the advanced controls automatically". | https://www.ghacks.net/2022/04/28/brave-1-38-launches-with-improved-shields-panel-and-de-amp-privacy-feature/ | 2026-12-12 (snippet) |
| 13 | Reddit r/brave_browser, "Where Did All The Settings Go?" | The settings menu on the left "disappears when the view width hits a set width and doesn't add a hamburger menu". | https://www.reddit.com/r/brave_browser/comments/v7j149/where_did_all_the_settings_go/ | 2026-12-12 (snippet) |
| 14 | Reddit r/browsers, "Brave is a hot mess." | A user lists nine extras: "Brave VPN, Leo AI, Brave Talk, Brave Wallet, Brave Rewards, Brave News, Reading List...". | https://www.reddit.com/r/browsers/comments/1mje7fz/brave_is_a_hot_mess/ | 2026-12-12 (snippet) |
| 15 | Brave Help Center, "What is a Private Window with Tor Connectivity?" | Explains Tor windows: traffic goes through a chain of three volunteer computers before the site. | https://support.brave.app/hc/en-us/articles/360018121491-What-is-a-Private-Window-with-Tor-Connectivity | 2026-12-12 (snippet) |
| 16 | gHacks, "You can now enable Google Chrome's new design" (Chrome Refresh 2023) | "The Settings menu is now slightly larger, and displays an icon next to each option." | https://www.ghacks.net/2023/08/29/how-to-enable-google-chromes-2023-refresh-new-design/ | 2026-12-12 (snippet) |
| 17 | Windows Central, "Microsoft wants to debloat Edge's Settings page" | Edge groups its left nav like Chrome, adds a quick access panel of common settings on the landing page and search suggestions. The writer calls Edge's page "cluttered" next to Chrome's. | https://www.windowscentral.com/software-apps/browsing/microsoft-edge-to-declutter-its-settings | 2026-12-12 |
| 18 | Vivaldi Help, "Settings" | Search field above the section list; "Display All" shows every setting on one page; settings needing a restart are marked; reset per category; colored, grouped category icons with a monochrome option; open Settings in a tab or a window. | https://help.vivaldi.com/desktop/appearance-customization/settings/ | 2026-12-12 |
| 19 | Opera Help, FAQ | "Start with the Easy setup menu in the top-right of your browser. For more advanced customization options, go to Settings." | https://help.opera.com/en/faq/ | 2026-12-12 (snippet) |
| 20 | Arc Help Center, "Site Search" | Settings are reached through the Command Bar: "Hitting Command-T and typing 'Site Search'" or arc://settings/searchEngines. | https://resources.arc.net/hc/en-us/articles/20855018192791-Site-Search-Directly-Search-any-Website | 2026-12-12 (snippet) |
| 21 | SupaSidebar, "Zen Browser Features Guide (2026)" | Zen puts Mods in about:preferences#zen, each with a toggle, a Settings button when configurable, and Uninstall. | https://supasidebar.com/blog/zen-browser-features-guide-2026 | 2026-12-12 (snippet) |
| 22 | Macworld, Jason Snell, "One of macOS Ventura's key new features already needs a massive overhaul" (2022) | System Settings: 30 top-level items, lists inside lists, hidden hierarchy, sidebar does not show the section after a search, fixed narrow window, odd placement (default browser inside Desktop and Dock), inconsistent capitalization. | https://www.macworld.com/article/836295/macos-ventura-system-settings-preferences-problems.html | 2026-12-12 |
| 23 | Hacker News, "macOS Ventura System Settings is bad" (2022) | Switches replacing checkboxes go against Apple's own HIG; a permission lives under Privacy, not under the Accessibility icon users click first. | https://news.ycombinator.com/item?id=31669950 | 2026-12-12 |
| 24 | Hacker News, "System Settings and its last mile problem" (Dec 2026) | 71 comments. Users must search for everything, arbitrary groups, unreliable search, no resizing. Praise for JetBrains settings search that filters the tree and outlines the matching control, and for KDE. | https://news.ycombinator.com/item?id=50729107 | 2026-12-12 |
| 25 | Unsung (Marcin Wichary), "System Settings and its last mile problem" (Nov 11, 2026) | Search result opens a pane already scrolled, so users miss the section name and related options above. Nav and content get out of sync. Suggests pointing at the found item. | https://unsung.aresluna.org/system-settings-and-its-last-mile-problem/ | 2026-12-12 |
| 26 | Jeff Geerling, "Can we improve macOS System Settings?" (Dec 9, 2026) | "The lazy way to do it is to put everything in a list, with more lists hiding behind those lists." Duplicates (Wi-Fi also in Network), jargon ("Networking services, whatever that means"), search that misses top-level panes. | https://www.jeffgeerling.com/blog/2026/can-we-improve-macos-system-settings/ | 2026-12-12 |
| 27 | Hacker News, "Can we improve macOS System Settings?" (Dec 2026) | "I used to know where everything was in the settings. I almost never searched. Now I have to search for almost everything". | https://news.ycombinator.com/item?id=50834905 | 2026-12-12 |
| 28 | Reddit r/Windows11, "Microsoft explains why it still can't fully kill Control Panel" | A sound setting is 2 clicks in Control Panel; "In settings its 4 clicks away to discover". | https://www.reddit.com/r/Windows11/comments/1sf3j6a/microsoft_explains_why_it_still_cant_fully_kill/ | 2026-12-12 (snippet) |
| 29 | Microsoft Learn, "Guidelines for app settings" (updated 2026-06-25) | Toggle for binary, radio buttons up to 5 options, smart defaults, few settings, apply at once without a confirm button, max width about 1000 to 1100 px, single column, section headers, SettingsCard and SettingsExpander, expanders no deeper than one level, explain disabled items, short labels ("Accounts", not "Account settings"). | https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings | 2026-12-12 |
| 30 | Microsoft Learn, "SettingsCard" (Windows Community Toolkit) | Card with Header, Description, HeaderIcon and a control on the trailing side; whole card can be clickable with an action icon; content wraps below the label on narrow widths. | https://learn.microsoft.com/en-us/dotnet/communitytoolkit/windows/settingscontrols/settingscard | 2026-12-12 |
| 31 | How-To Geek, "Here's What Windows 11's Settings App Looks Like" | Windows 11 Settings "keeps track of where you are at all times with breadcrumbs at the top of the Window". | https://www.howtogeek.com/738486/heres-what-windows-11s-settings-app-looks-like/ | 2026-12-12 (snippet) |
| 32 | NN/g, "Toggle-Switch Guidelines" (2018) | Toggles take effect at once, never mixed into forms with a Save button; short, keyword-first labels that make sense with "on/off" added; high-contrast state; consistent use. | https://www.nngroup.com/articles/toggle-switch-guidelines/ | 2026-12-12 |
| 33 | NN/g, "The Power of Defaults" (2005) | Users stick with defaults and rarely customize, so the default experience matters most; pick helpful defaults, not the first item in a list. | https://www.nngroup.com/articles/the-power-of-defaults/ | 2026-12-12 |
| 34 | Apple HIG, "Settings" | Defaults that suit most people; minimize the number of settings; do not duplicate system-wide settings; put task options where the task happens; stable nav that shows the active pane; restore the last pane viewed. | https://developer.apple.com/design/human-interface-guidelines/settings | 2026-12-12 |
| 35 | W3C, "Understanding Success Criterion 3.2.3: Consistent Navigation" (WCAG 2.2) | Repeated navigation must appear in the same relative order each time. | https://www.w3.org/WAI/WCAG22/Understanding/consistent-navigation.html | 2026-12-12 (snippet) |
| 36 | 9to5Google, "Google Chrome officially removing the download bar for a new tray UI" (2023) | Chrome's reasons for the change, the tray's 24 hour list, safety warnings, chrome://downloads kept. Top comment: the change adds steps for heavy users who drag files. | https://9to5google.com/2023/08/02/chrome-download-tray-bar/ | 2026-12-12 |
| 37 | Malwarebytes, "Google changes wording for Incognito browsing in Chrome" (2024) | Old and new Incognito page text; new text says it "won't change how data is collected by websites you visit and the services they use, including Google." | https://www.malwarebytes.com/blog/news/2024/01/google-changes-wording-for-incognito-browsing-in-chrome | 2026-12-12 |
| 38 | Firefox, "Protections Dashboard" | about:protections, reached from the shield icon or the address bar. | https://www.firefox.com/en-US/features/protections-dashboard/ | 2026-12-12 (snippet) |
| 39 | Google blog, "5 new features to easily manage your passwords in Chrome" | Password Manager reached from the Chrome menu or from "Manage passwords" at the autofill prompt. | https://blog.google/products-and-platforms/products/chrome/google-chrome-password-manager-new-features/ | 2026-12-12 (snippet) |
| 40 | No Internet Game, "History of the Chrome Dinosaur Game" (fan site, not official) | "In 2014 the Chrome UX team redesigned the error pages and gave the offline one a pixel-art T-Rex". | https://nointernetgame.com/dinosaur-game/history | 2026-12-12 (snippet) |

User feedback sources: [3], [4], [5], [6], [13], [14], [23], [24], [27], [28] (10 rows), plus issue comments in [7] and [8].

## What users praise

- A redesign that splits crowded pages into smaller, clearly grouped pages feels "less overwhelming" [1][3].
- Search inside Settings, when it works. Chrome's search with suggestions is the reason a reviewer calls its page easier than Edge's [17]. Vivaldi puts search above the section list [18].
- Search that teaches the map: JetBrains filters the nav tree to the matching branch and outlines the matching control, so users learn where things live [24]. Jeff Geerling likes search that shrinks the visible grid, because "each search trains me to do better next time" [26].
- Seeing everything at once. Vivaldi offers "Display All" [18]; the old macOS grid showed every pane without scrolling [24].
- A quick panel for the few common settings before full Settings: Opera's Easy Setup [19], Edge's planned quick access panel [17], Brave's Shields panel for per-site control [10][11].
- Protections that work with no setup ("no settings to configure") and a panel that helps fix a broken site [11].
- Clear status cues: Vivaldi marks settings that need a restart [18]; Windows 11 shows breadcrumbs [31].
- Reset per section rather than one global reset [18].
- KDE Plasma settings, for having everything in one place with good search [24].
- Honest wording on private browsing pages after Chrome's lawsuit [37].

## What users hate

- Having to search for everything because the structure is not memorable [27][24].
- Search that fails: missing top-level panes, results without context, results in a changing order [26][24].
- Search that jumps into a pre-scrolled pane, hiding the section title and related options above the match [25].
- Lists hidden inside lists (macOS General, Accessibility) [22][26]; settings that take more clicks than before [28].
- Arbitrary grouping and odd placement: default browser under Desktop and Dock [22]; Battery next to Wi-Fi [24]; a permission found under Privacy, not under the Accessibility icon people click [23].
- Duplicated settings in two places (Wi-Fi and Network) [26].
- Jargon labels ("Networking services, whatever that means") [26].
- Nav that does not show where you are, or that shows the wrong section [22][25].
- Nav that disappears at narrow widths with no menu button [13]; a page that drops the sidebar and strands users [7].
- Fixed narrow windows that waste wide screens [22][24].
- Losing a control in a redesign [6]; disliking a redesign that looks like everyone else's [5]; losing muscle memory after a layout change [7][27].
- Too many extra products competing for space in the browser [14].
- Advanced controls that cannot be kept open [12].
- Switches used where a checkbox fits, against platform guidance [23].
- Heavy users losing a fast path (drag from the old download bar) [36].

## Mistakes to avoid

1. Do not let search drop users into a scrolled pane with no marker. Scroll so the group heading stays in view, and highlight the matching row for a few seconds [25][24].
2. Do not show search results without their location. Show each result with its page and group ("Privacy and security, Cookies"), and match page names, old names and synonyms in both Arabic and English [26][24].
3. Do not hide a second hierarchy behind a row. Keep at most two levels (page, then group), and use one level of expanders at most [22][26][29].
4. Do not let the left nav and the content disagree. The active nav item must always match the page shown, including after search and deep links, and the page heading must name the page [25][22][34].
5. Do not remove the nav on narrow windows without a replacement. Collapse it into a menu button or a list screen with Back [13][7].
6. Do not mix instant toggles with Save buttons, and do not use a switch for minor details. Toggles apply at once; labels are short, keyword first, and read correctly with "on" or "off" after them [32][29][23].
7. Do not put a setting in two places. Give each setting one home and link to it from elsewhere [26][34].
8. Do not move or drop settings silently. Keep old about:preferences anchors working (redirect #general and others to their new page), keep every control that existed, and publish a "where did it go" list [2][6][28].
9. Do not use engineering words as labels. Write plain labels with one line of helper text, and keep terms the same across pages [1][26][22].
10. Do not cap the content at a narrow column inside a huge window, or stretch rows to full width. Use a readable max width (about 1000 to 1100 px) and a single column [29][22].
11. Do not grow the top-level list without limit. Keep the left nav short (roughly 10 to 12 items) and stable in order on every page [22][35][34].
12. Do not fill Settings with promotions for other products. Put Saqr Tech services in one clearly named page, off by default where possible [14][33].
13. Do not bury advanced options with no way to keep them open. Let an expander remember its state [12][29].
14. Do not let a disabled control sit unexplained. Say why it is off (for example, managed by policy) [29].
15. Do not rely on color alone for on and off states; use high contrast and position [32].
16. For right to left (our own rule, not from a source above): mirror the nav side, chevrons and the switch direction in Arabic; keep URLs, paths and code in left to right isolation inside Arabic rows.

## Patterns by product

| Product | Nav | Search | Grouping | Row style | Notable |
| --- | --- | --- | --- | --- | --- |
| Brave | Left rail of sections with icons [7] | Top search box (from Chromium) | Rounded cards per section, Nala design since 2025 [8] | Rows with toggles or chevrons to subpages | Shields panel for per-site control [10][11]; History, Bookmarks, Downloads moved to the same design [9] |
| Chrome | Left nav with icons since Refresh 2023 [16] | Search with suggestions [17] | Cards per section | Rows with chevrons and toggles | Download tray plus chrome://downloads [36]; Password Manager as its own page [39] |
| Edge | Left nav, regrouped into sections like Chrome [17] | Centered search with suggestions [17] | Collapsible groups, quick access panel on the landing page [17] | Cards | Reviewers called the old page cluttered [17] |
| Vivaldi | Colored, grouped category list [18] | Search above the list [18] | Very many settings; "Display All" [18] | Plain rows, restart markers | Reset per category; Settings in a tab or window [18] |
| Opera | Settings page plus Easy Setup panel [19] | Not checked | Easy Setup holds the popular options [19] | Not checked | Two tiers: quick panel, then full Settings [19] |
| Arc | Minimal settings window | Command Bar opens settings by name [20] | Few settings | Not checked | Settings reached by typing, not browsing [20] |
| Zen | Firefox preferences with a Zen page [21] | Firefox search | Mods listed in about:preferences#zen [21] | Each mod: toggle, Settings button, Uninstall [21] | Mods managed inside Settings, not a separate store page |
| Firefox (152+) | Left nav, more pages with less on each [1] | Search bar kept [1][2] | General page retired; new Appearance, Languages, Tabs and browsing pages [2] | Design system components throughout [1] | Built on research: interviews, card sorting, usage data [2] |
| macOS System Settings | Sidebar list of about 30 items [22] | Search, widely criticized [24][26] | Inset grouped lists, lists inside lists [22] | iOS style rows and switches [23] | Fixed narrow window [22]; nav and content can disagree [25] |
| Windows 11 | Left nav with icons [31] | Search box in the nav pane | Section headers, SettingsCard and SettingsExpander [29][30] | Card: icon, title, description, control on the trailing side [30] | Breadcrumbs at the top [31]; changes apply at once [29] |

## Built-in pages

- Downloads: Chrome moved downloads to a toolbar tray that lists the last 24 hours across windows, shows progress, and is where safety warnings appear; chrome://downloads stays for the full list [36]. Heavy users disliked losing a quick drag path [36]. Brave restyled its Downloads, History and Bookmarks pages to match the new Settings, so built-in pages look like one product [9].
- History and bookmarks: same lesson as [9]: one design system across Settings and every built-in page. Keep the Settings sidebar visible on pages that are part of Settings, or users get stranded [7].
- Password manager: Chrome gives passwords their own page, reached from the menu and from the autofill prompt ("Manage passwords") [39]. For Sadim: open about:logins from the save and fill prompts, not only from Settings.
- Error pages: Chrome redesigned its error pages in 2014 and made the offline page memorable with the T-Rex [40] (fan source, unverified). For Sadim: a calm, plain error page in both languages with one main action (Try again) and the technical code folded below.
- Private window page: Chrome had to rewrite its Incognito page to say what it does not hide, including from Google, after a lawsuit [37]. Brave explains its Tor windows in plain terms on its help center [15]. For Sadim: the private window page must say plainly what stays hidden (history on this device) and what does not (the sites, the network, your employer).
- Shields and protections panel: Brave's panel shows what was blocked and lets users fix a broken site in place [11][10]; reviewers wanted advanced controls to stay open [12]. Firefox keeps a dashboard at about:protections reached from the shield icon [38]. For Sadim: one panel for "this site", a link to the dashboard for "all sites", and the same words in both.
