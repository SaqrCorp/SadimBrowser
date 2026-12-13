# Tab groups: how other browsers do it, and what users say

This note collects verified facts about tab grouping in Brave, Chrome, Edge, Vivaldi, Arc, Zen, Opera and Firefox, plus what users praise and complain about, so that Sadim (a Firefox ESR 153 fork) can finish tab grouping with Brave's behaviour (not Brave's look). It ends with concrete design rules for Sadim and an empty section for the implementer.

## Sources

Method. Every claim below comes from a page fetched on 2026-12-12. Each citation gives the page, its own published or updated date when it shows one, and the fetch date. Where a site blocks plain HTML fetches, I used the site's public API for the same content and cite the human URL:

- Brave Help Center articles: HTML is behind a Cloudflare challenge (HTTP 403), so the article text was read from the Zendesk API (`support.brave.app/api/v2/help_center/en-us/articles/<id>.json`). The dates quoted are the article's `updated_at` / `edited_at`.
- GitHub issues: read through the GitHub REST API. Source code: read from `raw.githubusercontent.com` (Brave, Chromium mirror) and `chromium.googlesource.com` (`?format=TEXT`).
- Brave Community and Opera forums (Discourse, NodeBB): read through their JSON APIs. Hacker News: Algolia API. Super User: Stack Exchange API. Bugzilla: REST API.

Could NOT be fetched (so nothing below relies on them):

- Reddit (all subreddits, HTML and `.json`): HTTP 403. Reddit threads found by search are listed at the end of "What users say" as unverified leads only.
- Mozilla Connect (connect.mozilla.org): HTTP 403.
- support.mozilla.org (Firefox help): JavaScript challenge page, also in the Wayback Machine copies.
- Google Chrome Community threads: content is rendered by JavaScript; the fetched HTML had no posts.
- AlternativeTo news: HTTP 403.
- Arc help articles about Folders and Split View now return 404 (Arc is being shut down, see Arc section); Arc's release notes and a few other pages were still available.

Note on terms: "Chromium" means the shared open source code that Chrome, Brave, Edge, Vivaldi and Opera build on. When Brave behaviour comes from Chromium code, that is said explicitly.

## Brave

What it is. Brave uses Chromium's tab groups and adds extra commands. Its tab group editor strings and menu items come from Chromium.

Create and edit.

- Context menu on a tab: "Add tab to group" with New group or an existing group. Group header menu (the editor bubble) labels in Chromium's string table: name field placeholder "Name this group", "New tab in group", "Ungroup", "Close group", "Delete group", "Move group to new window", "Share group", "Copy links", plus "Pin group to bookmarks bar" / "Unpin group from bookmarks bar" and "Open group in new window" on saved group buttons ([Chromium generated_resources.grd, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/app/generated_resources.grd)). Brave command IDs include `IDC_MOVE_GROUP_TO_NEW_WINDOW`, `IDC_GROUP_TABS_ON_CURRENT_ORIGIN` and `IDC_WINDOW_ADD_ALL_TABS_TO_NEW_GROUP` ([brave_command_ids.h, fetched 2026-12-12](https://raw.githubusercontent.com/brave/brave-core/master/app/brave_command_ids.h)).
- Colours: Chromium defines nine group colours: grey, blue, red, yellow, green, pink, purple, cyan, orange ([Chromium tab_group_color.cc, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/tab_groups/tab_group_color.cc)).
- Brave hides Chromium's editor footer that says groups auto save: its patch sets `kFooterDisplayLimit = 0` (Chromium default 5) ([Brave patch for tab_group_editor_bubble_view.cc, fetched 2026-12-12](https://raw.githubusercontent.com/brave/brave-core/master/patches/chrome-browser-ui-views-tabs-groups-tab_group_editor_bubble_view.cc.patch)). The Chromium footer text is "Your tab groups now automatically save." or, with sync, "Your tab groups automatically save and update across all your signed-in devices." ([Chromium generated_resources.grd, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/app/generated_resources.grd)).

Keyboard shortcuts (the owner's report is confirmed, with detail).

- Default group shortcuts on Windows and Linux come from Chromium's `kTabGroupAcceleratorMap` ([Chromium accelerator_table.cc, fetched 2026-12-12](https://raw.githubusercontent.com/chromium/chromium/main/chrome/browser/ui/accelerator_table.cc)):
  - Shift+Alt+C: `IDC_ADD_NEW_TAB_TO_GROUP` (new tab in the current group)
  - Shift+Alt+P: `IDC_CREATE_NEW_TAB_GROUP` (new group)
  - Shift+Alt+X: `IDC_FOCUS_NEXT_TAB_GROUP`
  - Shift+Alt+Z: `IDC_FOCUS_PREV_TAB_GROUP`
  - Shift+Alt+W: `IDC_CLOSE_TAB_GROUP` (close group)
  - The table is compiled only when not macOS, not ChromeOS and not Android. The source comment says this is to "Prevent conflicts with global_keyboard_shortcuts_mac.mm and chromeos accelerators."
- macOS: Chromium registers the same five commands with Command+Control+C, P, W, X, Z (the struct fields are command, shift, control, option) ([Chromium global_keyboard_shortcuts_mac.mm, fetched 2026-12-12](https://raw.githubusercontent.com/chromium/chromium/main/chrome/browser/global_keyboard_shortcuts_mac.mm)). Brave's Mac shortcut system adds Chromium's "global" shortcuts to its defaults ([Brave default_accelerators_views.cc, fetched 2026-12-12](https://raw.githubusercontent.com/brave/brave-core/master/browser/ui/views/commands/default_accelerators_views.cc)); I did not run Brave on a Mac to confirm.
- Brave inherits them: Brave's own `GetAcceleratorList()` starts from Chromium's list, removes only Chromium's Shift+Alt+N split shortcut on Windows/Linux (it clashes with Brave's Tor window shortcut), and adds Ctrl+Alt+T (Cmd+Alt+T on Mac) for new split view ([Brave chromium_src accelerator_table.cc, fetched 2026-12-12](https://raw.githubusercontent.com/brave/brave-core/master/chromium_src/chrome/browser/ui/accelerator_table.cc)). Brave's default shortcuts are built from that list ([Brave default_accelerators_views.cc, fetched 2026-12-12](https://raw.githubusercontent.com/brave/brave-core/master/browser/ui/views/commands/default_accelerators_views.cc)), and the five Chromium group commands are in Brave's list of commands exposed in its shortcut settings ([Brave generate_command_metadata.py, fetched 2026-12-12](https://raw.githubusercontent.com/brave/brave-core/master/app/generate_command_metadata.py)).
- What the commands do in Chromium code ([Chromium browser_commands.cc, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/browser/ui/browser_commands.cc)):
  - Add new tab to group: if the active tab is in a group, open a new foreground tab in that group; otherwise do nothing.
  - Create new tab group: open a new tab, then run "add to new group" on it.
  - Close tab group: close all tabs in the active tab's group (does nothing if the active tab is not grouped).
  - Focus next/previous group: activate the first tab of the next/previous group, wrapping around.
  - All five are always enabled ([Chromium browser_command_controller.cc, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/browser/ui/browser_command_controller.cc)).
- Brave's own extra group commands (no default keys, user can bind them in brave://settings/system/shortcuts or run them from the command palette): Group ungrouped tabs, Ungroup current group, Remove tab from group, Ungroup all tabs, Name current group, New tab in group, Toggle group expanded, Close ungrouped tabs, Close group, Bring tabs from other windows. Added in Brave 1.65 (issue opened 2024-03-07). In QA the tester assigned their own keys (for example Ctrl+Alt+T, Alt+Shift+G), which are not defaults ([brave-browser #36600, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/36600)).
- Brave's help page on shortcuts says they "can be customized in Settings > System > Shortcuts" and lists no tab group shortcut at all (article edited 2025-05-15) ([Brave help "What keyboard shortcuts can I use in Brave?", fetched 2026-12-12](https://support.brave.app/hc/en-us/articles/360032272171-What-keyboard-shortcuts-can-I-use-in-Brave)).

Collapse. Click the group label. In Chromium, collapsing the group that holds the active tab moves focus to the next expanded tab; if there is none, Chromium opens a new ungrouped tab instead of collapsing ([Chromium browser_tab_strip_controller.cc, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/browser/ui/views/tabs/browser_tab_strip_controller.cc)). A Brave user reports collapsed groups "all come back on as expended" after quitting Brave ([Brave Community "More Group shortcuts for Brave", post 2024-02-09, fetched 2026-12-12](https://community.brave.app/t/more-group-shortcuts-for-brave/488187)).

Save and reopen.

- Since "Tab Groups Save and Sync V2" (Brave 1.75, issue filed 2025-02-14) every group is saved automatically and appears on the bookmarks bar. A Brave staff member: "They are saved automatically. You can right click to Unpin the tabs to remove them from the Bookmarks bar. It will still make the Group available via the Tab Groups menu button." ([brave-browser #44010, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/44010)).
- Earlier Brave (1.68) had a "Save Group" toggle that added the group to the bookmarks bar and showed the bar ([brave-browser #40582, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/40582)).
- Brave calls this "the Saved Tab Groups feature for the bookmarks bar", which lets you "view tab groups and open in a new window"; clicking a saved group reopens it in the same window ([brave-browser #40517, comments 2025-08-08 and 2025-08-11, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/40517)).
- Open request (2026-10-10) to rename "Close group" because it "doesn't indicate that the group is saved and can be reopened later"; proposal "Save & close group" ([brave-browser #59837, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/59837)).
- Chromium bookmarks bar details: a "Tab groups" (everything) button, saved group buttons, and an overflow chevron "Hidden saved tab groups" shown when more than 4 groups are saved ([Chromium generated_resources.grd, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/app/generated_resources.grd)).

Split view inside groups.

- Brave help: right-click a tab, "New Split View"; the two tabs "are automatically grouped together and can be dragged along the tab strip as you would any other tab"; unsplit or swap from the divider menu or the tab context menu ("Unsplit tabs", "Swap Tab Positions") (article edited 2025-03-19) ([Brave help "How do I use Split-view in Brave?", fetched 2026-12-12](https://support.brave.app/hc/en-us/articles/35087087593997-How-do-I-use-Split-view-in-Brave)).
- In the tab bar "both pages remain grouped under one split tab entry"; Brave added a stacked (top/bottom) layout via the split view icon next to the address bar ([PiunikaWeb, 2026-10-12, fetched 2026-12-12](https://piunikaweb.com/2026/10/12/brave-browser-stack-split-screen-tabs/)).
- Chromium's "new split tab" adds the new tab into the same tab group as the active tab, so a split started inside a group stays in it ([Chromium browser_commands.cc, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/browser/ui/browser_commands.cc)).
- Bugs show the intended behaviour: split view tabs must be draggable into a group and back after detaching (fixed in 1.88, verified 2026-03-04) ([brave-browser #53158, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/53158)); a crash when a split that was added to a group is dragged out of the window ([brave-browser #49561, opened 2025-09-23, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/49561)).

Multiselect. Chromium behaviour: Ctrl+click to pick tabs, Shift+click for a range, then right-click for "Add tabs to group", move, pin, mute or close as one; keyboard users press F6 twice then Ctrl+Shift+H ([Chrome help "Manage tabs in Chrome", fetched 2026-12-12](https://support.google.com/chrome/answer/2391819?hl=en&co=GENIE.Platform%3DDesktop)). Brave did not document multiselect separately in the pages I could fetch.

## Chrome

Create and edit. Right-click a tab, "Add tab to group", New group or an existing group. Right-click the coloured circle or name to rename, recolour, add tabs, remove the group. Drag a tab into a group to add it. Click the name or circle to collapse or expand ([Chrome help "Manage tabs in Chrome", fetched 2026-12-12](https://support.google.com/chrome/answer/2391819?hl=en&co=GENIE.Platform%3DDesktop)). With the keyboard, focus the group header and press Space or Enter to collapse; "When a tab group is collapsed, you can only select the group. You can't select individual tabs inside the group." ([Chrome help "Chrome keyboard shortcuts", fetched 2026-12-12](https://support.google.com/chrome/answer/157179?hl=en&co=GENIE.Platform%3DDesktop)).

Saved groups.

- "A closed group isn't deleted and is saved in the bookmarks bar or in the menu." Reopen from the bookmarks bar (grid icon, group name) or "More > Tab groups". Settings > Appearance: "Show tab groups in bookmarks bar" and "Automatically pin new tab groups to the bookmarks bar" (the second also pins groups created on other devices) ([Chrome help "Manage tabs in Chrome", fetched 2026-12-12](https://support.google.com/chrome/answer/2391819?hl=en&co=GENIE.Platform%3DDesktop)).
- App menu title "Tab groups"; unnamed saved groups appear as "N tabs" in the everything menu ([Chromium generated_resources.grd, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/app/generated_resources.grd)).

Sync. "When browsing history and tabs are synced with your Google Account, changes to tab groups are automatically saved and synced across all of your devices." Deleting a group "will be removed on your device and other devices that use the same Google Account". Ungrouping "will leave the tabs open on your device. However, it'll also delete the group on your device and other devices" ([Chrome help "Manage tabs in Chrome", fetched 2026-12-12](https://support.google.com/chrome/answer/2391819?hl=en&co=GENIE.Platform%3DDesktop)). Google announced save and sync of groups across desktop and mobile on 2024-09-10 ([Google blog, 2024-09-10, fetched 2026-12-12](https://blog.google/products-and-platforms/products/chrome/google-chrome-update-september-2024/)).

Shared tab groups. Chromium strings: "Share group", "Recent activity", "Manage sharing"; "Anyone with the link can edit all tabs, so share wisely. Link expires in 48 hours."; "To share or join tab groups, you need to sign in and turn on sync"; when the owner deletes, "Everyone will immediately lose access ... and it will be deleted from all devices"; leaving deletes it "from all your devices" ([Chromium generated_resources.grd, fetched 2026-12-12](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/chrome/app/generated_resources.grd)). Android Authority described the Android sharing flow: invite by email, shared indicator with member avatars, menu with manage sharing, recent activity, close, delete ([Android Authority, 2024-09-02, fetched 2026-12-12](https://www.androidauthority.com/chrome-tab-group-sharing-preview-3477341/)). I did not find a Google help page for desktop group sharing.

Keyboard shortcuts. Chrome has the same Chromium defaults as Brave (Shift+Alt+C, P, X, Z, W on Windows/Linux; Cmd+Ctrl+letter on Mac), see the Brave section ([Chromium accelerator_table.cc, fetched 2026-12-12](https://raw.githubusercontent.com/chromium/chromium/main/chrome/browser/ui/accelerator_table.cc)). Chrome's own shortcut help page does not list them; it only describes reaching the group menu with F6, Tab and the Menu key ([Chrome help "Chrome keyboard shortcuts", fetched 2026-12-12](https://support.google.com/chrome/answer/157179?hl=en&co=GENIE.Platform%3DDesktop)). I could not verify which Chrome version first shipped them.

Auto grouping (Tab organizer). Announced 2024-01-23: "Chrome will automatically suggest and create tab groups based on your open tabs"; right-click a tab and choose "Organize Similar Tabs" or use the drop-down left of the tabs; Chrome suggests names and emoji ([Google blog, 2024-01-23, fetched 2026-12-12](https://blog.google/products-and-platforms/products/chrome/google-chrome-generative-ai-features-january-2024/)).

Split view. Right-click a tab, "Add tab to new split view" or "New split view with current tab", or drag a tab to a window edge; shortcut Shift+Alt+N (Windows/Linux), Cmd+Option+N (Mac); right-click a split tab for "Separate split view", close one side, swap, change orientation; restore from History > Split view ([Chrome help "Use split view for multitasking in Chrome", fetched 2026-12-12](https://support.google.com/chrome/answer/16971124?hl=en&co=GENIE.Platform%3DDesktop)).

## Edge

- Create: right-click a tab, "Add tab to a group" (or "Add tab to a new group"), give a name; rename by right-click or hover then "Edit"; change colour; groups work in classic and vertical tabs ([Edge "Tab groups" feature page, fetched 2026-12-12](https://explore.microsoft.com/en-us/edge/features/tab-groups)).
- AI "Organize tabs": open the "Search tabs" menu next to the tabs and pick "Organize tabs" to "let Microsoft Edge group your tabs by relevance and assign them a name and a color" ([Edge "Tab groups" feature page, fetched 2026-12-12](https://explore.microsoft.com/en-us/edge/features/tab-groups)).
- "Group similar tabs" appeared in Canary in 2023 via the tab actions button, grouping by page title ([Winaero, 2023-03-31, fetched 2026-12-12](https://winaero.com/microsoft-edge-allows-grouping-similar-tabs-with-two-clicks/)).
- Drag to group: Edge creates a group when you drop a tab too close to another. A Microsoft Q&A answer (2026-02-05) says "The 'Drag to group tabs' option under Settings / Appearance / Tabs can be disabled" ([Microsoft Q&A, fetched 2026-12-12](https://learn.microsoft.com/en-us/answers/questions/5525147/how-to-prevent-accidental-tab-grouping-when-draggi)).
- Vertical tabs: toggle from the "Search tabs" menu or Ctrl+Shift+, (comma); group from the tab context menu ([Edge "Vertical tabs" feature page, fetched 2026-12-12](https://explore.microsoft.com/en-us/edge/features/vertical-tabs)).
- Workspaces: named sets of tabs you reopen from the workspaces menu at the top left; synced across devices; "Sharing, collaboration, and joining workspaces are not supported" ([Microsoft Support "Getting started with Microsoft Edge Workspaces", fetched 2026-12-12](https://support.microsoft.com/en-us/edge/getting-started-with-microsoft-edge-workspaces)).
- I did not find an Edge page describing saved (closed and reopenable) tab groups or Edge-specific group shortcuts.

## Vivaldi

Tab Stacks ([Vivaldi Help "Tab Stacks", modified 2026-05-08, fetched 2026-12-12](https://help.vivaldi.com/desktop/tabs/tab-stacks/)):

- Create: drag a tab over another until it highlights, then drop (Settings has "Stacking Drop Delay", described as useful "if you often accidentally create Tab Stacks when dragging", and "Allow Stacking by Drag and Drop"); or select tabs with Shift or Ctrl/Cmd, right-click, "Stack # Selected Tabs"; or Quick Commands "Stack Tabs", "or Create a Keyboard Shortcut or a Mouse Gesture for the action"; or "Stack (# Tabs by Host)"; or set New Tab Position to "As Tab Stack with Related Tab".
- Display styles: Compact (stack takes one tab's width, switch via indicators or thumbnails), Two-Level (stack's tabs on a second row, shown when a stacked tab is active, lockable with a padlock), Accordion (expands in place when one of its tabs is active, collapses otherwise).
- Name and colour the stack; pin the stack; context menu: bookmark all, "Copy all links", save as a Session, "Tile all tabs in the stack for side-by-side view", hibernate, move to a new window or another Workspace.
- Accordion Tabs arrived in Vivaldi 4.1 ([Vivaldi blog, 2021-08-10, fetched 2026-12-12](https://vivaldi.com/blog/are-you-a-tab-hoarder-try-accordion-tabs-in-vivaldi/)); style chosen in Settings > Tabs > Tab Features > Tab Stacking ([Vivaldi Tip #313, 2023-07-05, fetched 2026-12-12](https://vivaldi.com/blog/tips/tip-313/)).
- Shortcuts: the help page tells users to create their own shortcut for "Stack Tabs". I could not verify any default stack shortcut such as Ctrl+G. Shortcuts are edited in Settings > Keyboard; Ctrl+F1 shows a cheat sheet ([Vivaldi Help "Keyboard Shortcuts", fetched 2026-12-12](https://help.vivaldi.com/desktop/shortcuts/keyboard-shortcuts/)).

## Arc

- Arc is being shut down: "Arc is being sunset on December 22, 2026", after which Arc stops working. "Many of Arc's best ideas already live in Dia, including Spaces (as Profiles ...), folders, pinned tabs and the Tab Switcher" (created 2026-10-21, edited 2026-12-03) ([Arc help "Arc Sunset: Key Dates", fetched 2026-12-12](https://resources.arc.net/hc/en-us/articles/44412972248471-Arc-Sunset-Key-Dates-and-What-to-Expect)).
- Folders live in the sidebar's pinned area; shift-click tabs in a folder then right-click to create a nested folder; folders can have icons; Spaces, Folders and Split Views can be shared by link ([Arc for macOS 2023 release notes, fetched 2026-12-12](https://resources.arc.net/hc/en-us/articles/20498377604887-Arc-for-macOS-2023-Release-Notes)).
- Split View: "Split Views become new tabs you can come back to later"; create by dragging a tab from the sidebar into the middle of the window or Cmd+T then "Add Split View" ([Arc "Master your multitasking", fetched 2026-12-12](https://start.arc.net/master-multitasking)). Option+click a Split View tab in the sidebar separates it into two tabs; orientation can be flipped ([Arc for macOS 2023 release notes, fetched 2026-12-12](https://resources.arc.net/hc/en-us/articles/20498377604887-Arc-for-macOS-2023-Release-Notes)).
- The dedicated Arc help articles on Folders and Split View returned 404 on 2026-12-12.

## Zen

- Folders arrived in Zen 1.15b (2025-08-27): "Create a folder from the sidebar with the plus (+) button, give it a name, then drag and drop tabs inside. Right-click a folder to rename or delete it"; "Folders have been one of the most requested features since Zen's launch" ([Zen 1.15b release, fetched 2026-12-12](https://github.com/zen-browser/desktop/releases/tag/1.15b)).
- Later release notes mention sub-folders, a "Move to folder..." tab context item, Live Folders (for example GitHub pull requests), syncing Spaces and Folders through a Mozilla account, and sharing Spaces, folders and split views by link ([Zen release notes, fetched 2026-12-12](https://zen-browser.app/release-notes/)).
- Workspaces (called Spaces in newer notes): "a focused area where you can group related tabs and quickly switch between sets"; each can have a default container ([Zen docs "Workspaces", fetched 2026-12-12](https://docs.zen-browser.app/user-manual/workspaces)).
- Split View: up to 4 tabs; drag a tab next to another and drop on the indicator, or right-click a link; a drag handle moves a pane; "Unsplit Tab" button; shortcuts to arrange horizontal, vertical or grid, all editable ([Zen docs "Split View", fetched 2026-12-12](https://docs.zen-browser.app/user-manual/split-view)). The split context menu was renamed "Join tabs" ([Zen release notes, fetched 2026-12-12](https://zen-browser.app/release-notes/)).

## Opera

- Tab Islands form automatically: "When opening new tabs from a webpage, those tabs are automatically grouped together"; manual islands by Ctrl/Cmd-selecting tabs and choosing create island from the context menu; collapse by clicking the island's handle; hover the handle to see and close its tabs ([Opera blog, 2023-06-20, fetched 2026-12-12](https://blogs.opera.com/news/2023/06/opera-tab-islands/)).
- Current feature page: islands can be renamed and recoloured by hovering the handle; "Tab Islands is enabled by default"; "Automatically create tab islands" toggle in Settings; move tabs between islands by drag or context menu ([Opera "Tab Islands", fetched 2026-12-12](https://www.opera.com/features/tab-islands)).
- An Opera staff post (2023-04-24) lists how auto islands are triggered: "open in new tab", Ctrl+click, middle click ([Opera forums "Tab Islands tips and tricks", fetched 2026-12-12](https://forums.opera.com/topic/61834/tab-islands-tips-and-tricks-creation-handpick-islands-expand-collapse-shortcuts)). Drag one tab onto another for about a second also creates an island ([Opera forums "Creating an Island manually is to complicated for me", fetched 2026-12-12](https://forums.opera.com/topic/63828/creating-an-island-manually-is-to-complicated-for-me)).
- User reaction: see "What users say".

## Firefox

History.

- Firefox 137 (2025-04-01): tab groups "begin rolling out"; drag a tab onto another, pause, drop; "Groups can be named, color-coded, and are always saved. You can close a group and reopen it later." ([Firefox 137 release notes, fetched 2026-12-12](https://www.firefox.com/en-US/firefox/137.0/releasenotes/)).
- Firefox 138 (2025-04-29): available to all users; groups can be moved by dragging ([Firefox 138 release notes, fetched 2026-12-12](https://www.firefox.com/en-US/firefox/138.0/releasenotes/)). Mozilla: tab groups were "the most requested idea on Mozilla Connect"; "What happens when 4,500 people ask for the same feature?"; users also asked for nested groups ([Mozilla blog, 2025-04-29, fetched 2026-12-12](https://blog.mozilla.org/en/firefox/tab-groups-community/)).
- Firefox 141 (2025-07-22): local AI "identifies similar tabs, automatically organizes them into groups, and even suggests group names" ([Firefox 141 release notes, fetched 2026-12-12](https://www.firefox.com/en-US/firefox/141.0/releasenotes/)). Mozilla's technical post says the two features are suggesting a title when the user creates a group and suggesting tabs from the window to add; "The feature is opt-in" and runs on device ([Firefox blog, 2025-11-05, fetched 2026-12-12](https://www.firefox.com/en-US/blog/ai-tab-groups/)).
- Firefox 142 (2025-08-19): the active tab stays visible in a collapsed group ([Firefox 142 release notes, fetched 2026-12-12](https://www.firefox.com/en-US/firefox/142.0/releasenotes/)). Firefox 143: drag a tab into a collapsed group; Firefox 145: hover preview of a group's tabs; "over 18 million people have used the feature"; Mozilla asks for feedback on saved groups versus bookmarks and on workspaces ([Mozilla blog, 2025-11-17, fetched 2026-12-12](https://blog.mozilla.org/en/firefox/tab-groups-updates/), [Firefox 145 release notes, fetched 2026-12-12](https://www.firefox.com/en-US/firefox/145.0/releasenotes/)).
- Firefox 149 (2026-03-24): Split View; "select one or two tabs and choose Add to Split View or Open in Split View" ([Firefox 149 release notes, fetched 2026-12-12](https://www.firefox.com/en-US/firefox/149.0/releasenotes/), [Mozilla blog, 2026-03-23, fetched 2026-12-12](https://blog.mozilla.org/en/firefox/split-view/)).

Shortcuts. A Super User answer (2026-03-31): "There are no direct shortcuts to interact with tab groups"; the workaround is to focus the tab strip with the keyboard and use the context menu ([Super User "Shortcuts for Firefox tab groups", fetched 2026-12-12](https://superuser.com/questions/1927092/shortcuts-for-firefox-tab-groups)). A third-party extension, Groupies, exists only to add them (Alt+Shift+N create, Alt+Shift+M move, Alt+Shift+R remove, Alt+Shift+Up/Down collapse/expand, Alt+Shift+U ungroup, Alt+Shift+W close) ([Groupies README, fetched 2026-12-12](https://github.com/simddev/Groupies)). I searched Bugzilla (REST quicksearch and summary filters) and did not find a desktop bug requesting tab group shortcuts; the only hit was Android bug 2060354 ([Bugzilla search, fetched 2026-12-12](https://bugzilla.mozilla.org/show_bug.cgi?id=2060354)). The Mozilla Connect idea "Keyboard shortcut to open a new adjacent tab within group" exists but returned 403, so its content is unverified.

Groups lost (Bugzilla, all fetched 2026-12-12):

- [Bug 2063477](https://bugzilla.mozilla.org/show_bug.cgi?id=2063477) (2026-08-14, reporter on Firefox 153, ASSIGNED): "All saved tab groups lost on startup"; "'Saved' should mean my saved tab groups are actually saved".
- [Bug 2056948](https://bugzilla.mozilla.org/show_bug.cgi?id=2056948) (2026-07-22): groups and tabs gone after a Windows Update restart reopened Firefox.
- [Bug 2091632](https://bugzilla.mozilla.org/show_bug.cgi?id=2091632) (2026-11-11): reopening a closed window from History sometimes restores tabs without their groups.

## What users say

### Love

- Hiding context for later: "I can group all of those into a tab group, collapse it, and then they're out of sight, out of mind until I return to that task" ([HN, dkarl, 2025-04-29, fetched 2026-12-12](https://news.ycombinator.com/item?id=43834746)). Another uses collapsed groups to stash videos that "only take up a single favicon-sized space when collapsed" ([HN, breput, 2025-04-29, fetched 2026-12-12](https://news.ycombinator.com/item?id=43834500)).
- Demand: tab groups were Mozilla Connect's top idea ([Mozilla blog, 2025-04-29](https://blog.mozilla.org/en/firefox/tab-groups-community/)); Zen called folders one of its most requested features ([Zen 1.15b](https://github.com/zen-browser/desktop/releases/tag/1.15b)).
- Automatic opener grouping has fans: one HN user loved IE's colour-coding of tabs opened from another tab, "completely automatic, which is super useful" ([HN, frosted-flakes, 2020-05-14, fetched 2026-12-12](https://news.ycombinator.com/item?id=23175812)); an Opera user rated islands "10/10" ([Opera forums feedback topic, 2023-07-04, fetched 2026-12-12](https://forums.opera.com/topic/63831/general-opera-one-tabs-tab-islands-and-workspaces-feedback-topic)).
- Vivaldi: "I love the new two-level tab stacks" ([Vivaldi Forum, 2021-03-10, fetched 2026-12-12](https://forum.vivaldi.net/topic/57945/shortcut-key-for-new-tab-in-current-tab-stack)).

### Hate: groups lost on restart, update or crash

- Brave: "Since latest update, 90% of tabs that were in one of my groups just disappeared" (68 posts) ([Brave Community, 2025-02-07, fetched 2026-12-12](https://community.brave.app/t/new-update-broke-my-tab-groups/597163)); saved groups "keep disappearing whenever I'm launching Brave" ([Brave Community, 2024-08-07, fetched 2026-12-12](https://community.brave.app/t/saved-group-tabs-keep-disappearing/561933)); "I lost hundreds of groups, tabs" after an update ([Brave Community, 2025-11-30, fetched 2026-12-12](https://community.brave.app/t/tab-groups-deleted-after-recent-update/646264)). Brave QA reproduced group loss on upgrade 2 out of 4 times ([brave-browser #44013, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/44013)).
- Firefox: Bugzilla 2063477, 2056948, 2091632 above.
- Opera: 12 workspaces of islands, "these islands disappeared. Only 1 island survived" ([Opera forums, 2023-07-27, fetched 2026-12-12](https://forums.opera.com/topic/64665/tab-islands-disappeared)).

### Hate: saving and sync surprises

- Brave auto-saves every group to the bookmarks bar: "Group is only saved to bookmarks when Save Group toggle is on" was the expected result; later comments complain of thousands of leftover groups with no bulk delete ([brave-browser #44010, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/44010)). On Android, closing a group silently keeps it saved; users call this a privacy problem ([brave-browser #45676, fetched 2026-12-12](https://github.com/brave/brave-browser/issues/45676)).
- Chrome: deleting or ungrouping deletes on every signed-in device (official help, above). A writer found sync "replicated the windows on my laptop" on her phone, with "no way to delete them at once" ([Android Police, 2025-09-22, fetched 2026-12-12](https://www.androidpolice.com/wipe-chrome-tab-groups/)).

### Hate: no keyboard shortcuts, too many clicks

- Brave users asked from 2021 for "a shortcut for the 'Add tab to this group' function"; "This is so basic feature to have" ([Brave Community, 2021-12-01 to 2023-10-26, fetched 2026-12-12](https://community.brave.app/t/shortcut-for-add-tab-to-this-group/308106)). On macOS a proposed Ctrl+Alt+C clashes with Stage Manager ([Brave Community, 2024-02-09, fetched 2026-12-12](https://community.brave.app/t/more-group-shortcuts-for-brave/488187)).
- Chrome groups "requires more mouse clicking and doesn't support keyboard shortcuts" ([HN, behnamoh, 2020-05-14, fetched 2026-12-12](https://news.ycombinator.com/item?id=23176072)).
- Vivaldi users asked for "next/previous stack" keys, "When working I do not enjoy using a mouse" ([Vivaldi Forum, 2019 to 2021, fetched 2026-12-12](https://forum.vivaldi.net/topic/34679/move-to-next-tab-stack-with-keyboard)).
- Firefox: no shortcuts (Super User) and an extension built to add them (Groupies), above.

### Hate: automatic grouping

- Edge drag-to-group: "it's very easy to accidentally group two tabs together"; "dumbest feature ever, im constantly having to reopen work because i accidentally 'merged' tabs" ([Microsoft Q&A, 2025-08 to 2026-03, fetched 2026-12-12](https://learn.microsoft.com/en-us/answers/questions/5525147/how-to-prevent-accidental-tab-grouping-when-draggi)); "every time I realign my tabs I get some kinda weird 'groups for tabs'" ([Microsoft Q&A, 2023, fetched 2026-12-12](https://learn.microsoft.com/en-us/answers/questions/2384206/disabling-groups-in-edge)).
- Opera islands: "A very poor implementation of something many others have done correctly ... I have it turned off" ([Opera forums feedback topic, 2023-07-03, fetched 2026-12-12](https://forums.opera.com/topic/63831/general-opera-one-tabs-tab-islands-and-workspaces-feedback-topic)); a user asking how to get "classic single tabs" back was pointed to the auto-island toggle ([Opera forums, 2025-07, fetched 2026-12-12](https://forums.opera.com/topic/84759/how-do-you-disabled-the-awful-new-tab-system)). Manual creation by multiselect plus context menu was called too complicated ("Sorry, but no, no and no") ([Opera forums, 2023-04-27, fetched 2026-12-12](https://forums.opera.com/topic/63828/creating-an-island-manually-is-to-complicated-for-me)).

### Hate: collapse and visibility problems

- Chromium switches away from the active tab when you collapse its group (source above); Firefox changed course in 142 to keep it visible because users asked ([Mozilla blog, 2025-11-17](https://blog.mozilla.org/en/firefox/tab-groups-updates/)).
- Opera: islands "collapse to a featureless bar without any indication of its content"; it is "very confusing to tell which tab is active" among island and non-island tabs ([Opera forums feedback topic, 2023, fetched 2026-12-12](https://forums.opera.com/topic/63831/general-opera-one-tabs-tab-islands-and-workspaces-feedback-topic)).
- Brave: collapsed state is lost on restart (Brave Community post above).

### Hate: colours and names

- Opera users asked for their own colours and names: "it is very easy to lose track" without names ([Opera forums "Tab Islands customization", 2023-07, fetched 2026-12-12](https://forums.opera.com/topic/63946/tab-islands-customization)).
- I found no fetchable source complaining that Chromium's nine colours are too few or unreadable; that claim is unverified.

### Unverified leads (search snippets only, pages returned 403)

Not used as evidence: r/chrome "Accidentally Deleted Tab Groups" (deleted on computer, also gone from phone), r/chrome "Google Chrome will get keyboard shortcuts for interacting with tab groups" (snippet names Shift+Alt+D for create, which differs from the current source's Shift+Alt+P), r/brave_browser "Update to 1.68.137 on MacOS deleted all saved tab groups", r/firefox "Will Mozilla Ever Fix Disappearing Tab Groups After Browser Restart?", r/operabrowser "opera one is trash" (islands turned off), r/edge "Is there any way to remove auto grouping?". No r/zen_browser or r/vivaldibrowser thread could be read.

## Lessons for Sadim

1. Saved groups must survive restart, update, crash and OS-forced restart. Write group state with the session and keep a separate durable copy of saved groups, and test upgrade and crash paths. Every browser here has public reports of lost groups (Brave #44013, Firefox bugs 2063477 and 2056948, Opera forums).
2. Match Brave's default shortcuts exactly, since Brave takes them from Chromium: Shift+Alt+C new tab in the current group, Shift+Alt+W close the current group, Shift+Alt+P new group, Shift+Alt+X next group, Shift+Alt+Z previous group on Windows and Linux; Cmd+Ctrl+C, W, P, X, Z on macOS. Check each against Firefox's existing keys before shipping.
3. Show the shortcut next to each item in the group editor panel and the context menus. Brave hides its shortcuts in a settings page and its help page lists none; users keep asking for shortcuts that already exist.
4. Shortcuts act on the active tab's group and do nothing silently when the active tab is not grouped (Chromium behaviour). Close via Shift+Alt+W should use the same path as "Save and close group" so the group can be reopened.
5. Never auto-group. Offer suggestions only, opt-in, the way Firefox's local AI suggests names and tabs. Edge drag-to-group and Opera auto islands produce the most hostile feedback.
6. Drag-onto-tab grouping needs a visible pause and highlight before it groups (Firefox already pauses; Vivaldi exposes the delay as a setting).
7. "Close" must say "save": keep Firefox's "Save and close group" wording. Brave users file bugs because "Close group" hides that it saves.
8. Do not save every group behind the user's back, and if groups are kept, give a way to delete many saved groups at once. Brave's silent auto-save created thousands of leftover groups.
9. One place to reopen saved groups. Keep the all-tabs menu list as the source of truth; the optional "Tab groups" toolbar button must open the same list, not a second store. Chrome and Brave split it between the bookmarks bar, an overflow chevron and the app menu.
10. No cross-device surprises. Delete and ungroup act on this device only unless the user turned on a sync that says otherwise in the confirmation text.
11. Collapsing the group that holds the active tab must not leave the user on a hidden tab. Keep Firefox 142's behaviour (active tab stays visible) rather than Chromium's switch-away, and never open a new tab as a side effect of collapsing.
12. Remember collapsed or expanded state per group across restart.
13. A collapsed group must still show its name and colour, and offer a hover preview of its tabs (Firefox 145). Opera's nameless collapsed bars were criticised.
14. A split view pair is one item: it moves, drags, groups, ungroups, saves and restores as a unit. A new split started from a grouped tab joins that group. Dragging a split into or out of a group, or out of the window, must not break or crash (Brave #53158, #49561).
15. Multiselect works with every group action: Ctrl+click and Shift+click selections can be added to a new or existing group, moved, or removed from a group in one step, and a split pair counts as one selection.
16. Keep the nine colours, but always show the group name in tooltips, menus and the saved list so colour is never the only cue.

## What Sadim does

Sadim is Firefox ESR 153, which already has most of what Brave has. Sadim keeps Firefox's groups, editor, saved groups
and split view, and adds only what is missing. Each item below was tried on a Sadim build, in English and Arabic,
light and dark, in both tab layouts.

### Already in Firefox 153, kept as is

| Brave | Firefox 153 in Sadim |
| --- | --- |
| Tab menu "Add tab to group": New group first, then each group with its colour | "Add Tab to Group": New Group, each open group with its colour, then saved groups |
| Editor: name, nine colours, new tab in group, move to new window, close, ungroup, delete | The same, plus "Copy N links"; "Save and close group" says that closing keeps the group (rule 7) |
| A group folds to its chip | Clicking the name folds it; the current tab stays in view beside it (rule 11) |
| Ctrl and Shift select several tabs, which group together | The same, and "Open in Split View" for two selected tabs |
| A split pair is one capsule, also inside a group, and stays together when the group folds | The same: `tab-split-view-wrapper` moves into, out of and with a group whole, and a split started from a grouped tab joins that group (rule 14) |
| The other pane shows its site | `split-view-footer`: the other pane's site and a menu (separate, swap, close both) |
| Saved groups on the bookmarks bar | Saved groups outlive the window and a restart, in the tab menu and in the Tab groups list |

### Added by Sadim

| What | Why |
| --- | --- |
| Keys, Alt+Shift and a letter (table below), shown beside their items in the tab menu and the group editor | Firefox has none (Super User, Groupies above); rules 2 to 4 |
| The Tab groups button on the toolbar, once per profile, before downloads (`browser.tabs.groups.alternateMenu`) | One place to reopen a saved group in both layouts, not the bookmarks bar (rule 9) |
| "Group N tabs from this site" in the tab menu, when three tabs or more share a site | Grouping a site's tabs takes one click and nothing groups by itself; the editor opens to rename or cancel (rule 5) |
| A close button on the chosen pane of a split view, where the other pane shows its site | Brave has it; Firefox's pane menu closes both panes, and one pane closes only from the tab strip |
| Tabs picked by Ctrl or Shift take a steel tint as well as Firefox's line | Firefox's 1 px line alone is hard to see; text keeps 12:1 or more on the tint |
| A split view in the horizontal strip may grow to two tabs' width | Firefox lets the pair grow only to one tab, so each title shows a few letters |
| English and Arabic strings: counts in the menu ("Add 3 Tabs to Group"), "Saved Groups", dash-free tooltips | Mozilla's Arabic calls saved groups «التبويبات المغلقة» (closed tabs) and opens a group "in a new tab group" instead of a new window |

### Keys

All act on the current tab's group and do nothing when it is in none (rule 4). C, W, X and Z are Brave's and
Chromium's. Brave's new group key, Alt+Shift+P, opens Firefox's Profiles menu even while the menu bar is hidden, as
F, E, V, S, B, T and H open the other menus, so Sadim uses none of them.

| Key | Does |
| --- | --- |
| Alt+Shift+G | A new group from the selected tabs, then the editor to name it |
| Alt+Shift+C | A new tab at the end of the current group |
| Alt+Shift+W | Save and close the current group; in a private window, close it |
| Alt+Shift+X | The next group's last used tab |
| Alt+Shift+Z | The previous group's last used tab |
| Alt+Shift+R | The group editor (rename, recolour) |
| Alt+Shift+U | Fold or unfold the current group |
| Alt+Shift+D | Split the two selected tabs, pick a second tab for the current one, or separate a split |

### Not done, and why

- Saved groups on the bookmarks bar: two lists of saved groups is what Chrome and Brave users complain about (rule 9).
- Saving every group automatically: Brave's auto-save left users thousands of groups (rule 8).
- Suggested groups from Firefox's local model: it downloads from Mozilla's model hub, which Sadim turns off.
