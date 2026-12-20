# Research: side panels, the new tab button and new tab cards in Zen and Brave, and what Sadim takes from them

Written 2026-12-18 for the pull request that rebuilds the Wasl panel, restyles the sidebar's other pages, keeps the
new tab's cards off the shortcuts and leaves one new tab button. The owner's words that day: "wasl needs some ui
improvements its messy the side panel has broken layout", "the shortcuts are being overlapped with the cards", "the
other side panels are not looking that satisfying or their UIs are not matching the browser ui", "why making new tab
button is not clear? why there is two '+' buttons?" and "please do real research on the web and record and use
browsers like zen and brave".

Zen 1.27b (Gecko 162.0.1) and Brave 1.101.66 (Chromium 159) were installed on Linux and used with fresh profiles at
1366 by 768, in English and Arabic, light and dark, on 2026-12-18. Those sessions were captured and recorded. The
captures and recordings show other companies' products and their reuse rights are UNVERIFIED, so they are private
research and stay out of this public repository; this note says in words what each one showed. Ideas are taken,
never copied, and Sadim's interface names no other browser.

## 1. How this was done

- Each session was recorded with ffmpeg from its own display, then cut to the moments around each action, with a
  timeline per recording. Zen's website was recorded with Playwright and slowed to half speed so the scrolling can be
  read.
- Some Zen steps ran through its remote protocol instead of the pointer, because a click with no time between press
  and release did not register on its toolbar buttons: the New Tab command, the split, the compact mode options, the
  chatbot preference, loading a test add-on and the language pack. The recordings' timelines name each one.
- Brave was driven with the keyboard and the pointer, and measured over its debugging port. It ignores `--lang=ar`
  on Linux; Arabic needed `LANGUAGE=ar`.
- The add-on panel test used a tiny sidebar page with no CSS, so whatever the browser draws round it shows.
- Sadim's side was checked on a 153.9.0.1b3 build repacked with this pull request's files, in English and Arabic,
  light and dark, at 1366 by 768 and 1920 by 1080. The new tab was also checked at 80% zoom in a 1364 by 722 window,
  in a 1353 by 670 window with the sidebar collapsed, and with the sidebar open in windows 640 to 1366 px wide, a page
  of 378 to 1104 px, in both languages.

## 2. Recordings

Twelve recordings, each with a timeline, kept private (see the top of this note):

| Recording | What it shows |
| --- | --- |
| Zen: new tab and spaces | New Tab, the bottom + menu, creating a space, the switcher, the space menu, Library |
| Zen: side panels | Bookmarks and History, Library beside Bookmarks, the AI chatbot, an add-on panel |
| Zen: layouts and modes | The three layouts, compact mode, split view, Glance |
| Zen: dark | Dark from start-up: the + menu, the panels, an add-on panel, Glance |
| Zen: Arabic | The language switch and right to left after a restart |
| Zen: first run | All eight first-run steps |
| Zen's website, light and dark (two recordings) | Home with its four feature tabs, release notes, download and mods pages |
| Brave: new tab | The new tab at every window size, Customize |
| Brave: vertical tabs | Turning them on, expanded, collapsed and on hover |
| Brave: side panels | The assistant, Bookmarks, Reading List |
| Brave: Arabic and dark | The mirrored new tab, the assistant in Arabic, the dark frame |

## 3. The new tab button and spaces

Four captures, kept private:

- **Zen, one space:** the sidebar shows three pinned site tiles, the space's name "Space" as a small heading, a folder
  with one tab, a hairline, then a "+ New Tab" row and the next tab. At the bottom sit an icon at one end and a bare +
  at the other, with no switcher between them.
- **Zen, the + menu:** the bottom + has turned into an x and opened a menu above it: Create Space, Create Folder, a
  separator, New Split (Ctrl+Shift+*) and New Tab (Ctrl+T), each with an icon.
- **Zen, two spaces:** the new space "Work" holds only its "+ New Tab" row, and two dots, one per space, now sit
  between the bottom bar's icon and its +.
- **Brave, vertical tabs:** the tab list ends in a written "+ New Tab" row with "Ctrl" and "T" as two small keys at
  its end, right under an open tab that also reads "New Tab".

- **Zen writes "New Tab" in words.** The tab list has a row with a + and "New Tab" (170 by 36 px) between the pinned
  area and the tabs. A second, bare + sits at the bottom of the sidebar; its tooltip is "Create New". So two + show at
  once, told apart by place, words and what they do: the bottom one opens a menu (Create Space, Create Folder, New
  Split, New Tab), each item with an icon and words, and turns into an x while the menu is open.
- **Zen shows no space switcher with one space.** The space's name is a small heading over the tabs. Create Space
  slides a form into the sidebar (name, icon, profile, theme; "Create Space" stays off until there is a name); after
  it, two dots appear in the bottom bar. People asked where the button was while they had one space [Z5], [Z10].
- **Zen's New Tab does not open a tab** but a floating address bar over the page, which confused people [Z3]. Its
  settings have two switches for the button's place, and people asked for it not to scroll away [Z4], [Z9], [Z11].
- **In Zen's collapsed layout both become bare + icons**, one under the tabs and one at the bottom of the rail,
  told apart only by place and tooltip (the layouts recording).
- **Brave puts one written row, "+ New Tab" with "Ctrl T", right after the last tab** (since 1.75 [B12]). One user
  answered that it "looks now like there was additional tab on the list". Collapsed, it is a bare + with the
  favicons. The only other + is a small grey one at the far edge of its panel strip. Brave has no spaces.
- No public complaint about two + buttons side by side was found.

What Sadim does now. The sidebar's new tab is one written row at the end of the list, Firefox's own "+ New Tab", in
the secondary text colour so it reads as an action and not as one more tab (the complaint in [B12]); its tooltip gives
the shortcut, and Firefox already keeps it in view when the list overflows (`#vertical-tabs-newtab-button`). The
toolbar's + is hidden while the sidebar shows, so the window has one new tab button. Making a space has no + of its
own: "New space" is in the menu a right-click below the tabs opens, after New Tab, and in the switcher's menu; the
switcher shows from the second space on. A new space opens Firefox's container dialog inside the window to name it;
the space is made at once and the dialog only names it, so Cancel leaves the space under its default name (changed 2026-12-21: the dialog's open drew no frame in the build under audit, so making the container depend on it left New space doing nothing). Not taken: a + that opens a menu (one
more step for the commonest action), and a written shortcut on the row (Firefox shows it in the tooltip).

## 4. The assistant panel

Three captures, kept private:

- **Brave's assistant:** one title row (its name, then expand and close), its introduction starting right under it,
  and the field to write in, with an attach button and a model menu, pinned to the panel's bottom.
- **Zen with Firefox's chatbot:** three rows of titles: Firefox's "AI Chatbot" header with close, a provider row with
  its own menu, then the provider's site with its own heading, covered by a sign-in prompt; a button to summarise the
  page sits at the bottom.
- **Zen, dark, an add-on's page and the chatbot:** a test add-on's page with no CSS stays white beside the near-black
  frame, its text in default fonts against the panel's edge and its own heading repeating the panel's name; beside
  it, the chatbot's header over an empty dark box with a light outline while it loads.

- **Brave's panel has one title row**: its name at the start, expand and close at the end. The content starts right
  under it, not centred in the height, and the field to write in is pinned to the bottom. It opens 417 px wide, the
  same as Bookmarks and Reading List. In Arabic everything mirrors. A dark panel could not be shown: the frame went
  dark, the panel stayed white.
- **Firefox's chatbot in Zen stacks three rows**: Firefox's "AI Chatbot" header, a provider row and the site's own
  header. A first-run chooser says the same sentence twice.
- **No browser restyles an add-on's page.** Zen darkens its header round an add-on's panel, but a page with no CSS
  stays white beside the near-black frame, with default fonts against the edge, and its own heading repeats the
  title above it. The page has to paint the sidebar's tone and follow light and dark itself.

What Sadim does now. Firefox's panel header is the only title: the Wasl page dropped its own row with the mark, so the
signed-in page shows only new chat and the account, and the row is gone when it has nothing to show. The frame round
an add-on's panel was the system's dialog grey, a third tone between the sidebar and the page; it is transparent now,
and the page paints the sidebar's tone, so the header and the page are one surface. Everything starts at the top,
16 px from each edge, as Firefox's header does; signed out is one card at the top. The Shapes rule in
`docs/DESIGN.md` replaces the pills: the signed-out view, the page chip and a proposed action are cards at 24 px, the
account menu and a notice are a menu and a notification bar at 12 px, and buttons, fields, the composer and the user's
message keep Firefox's 8 px, inside a card too, because 24 px would make a one-line message a pill. Steel fills the
one primary button and draws focus; gold stays on Wasl's own marks (the mark, send, the account, the browse switch
when on). Light and dark follow the system.

## 5. The sidebar's other pages

Two captures, kept private:

- **Zen's Library beside Firefox's Bookmarks:** the Library (a rail of sections, then History with a search field, a
  filter button and two-line rows under "Today") sits on the sidebar's tint; next to it Firefox's Bookmarks panel is a
  white card with its own header, a search field with an outline and Firefox's tree.
- **Brave's Bookmarks:** one title row with open and close at the end, a full-width search field, "All Bookmarks"
  with sort and view buttons, a "New folder" row, the tree, and "Add current tab" as a pill at the bottom.

- **Brave's panels are one family**: one header height (about 56 px) with the title at the start and actions at
  the end, one width, one header tone and one body tone, a full-width search field and empty states near the top.
  Its main action is a pill at the bottom; Sadim keeps no pills.
- **Zen has two styles at once.** Its own Library sits on the sidebar's tint with its own search, filters and
  two-line rows; Firefox's Bookmarks and History stay a white card (dark grey in dark) with Firefox's controls and
  24 px rows, and Ctrl+H puts both on screen side by side. The mix is what the owner saw in Sadim.
- Firefox's sidebar pages lose their colours under some themes [F20].

What Sadim does now. History, Bookmarks, Tabs from other devices, Customize sidebar and the frame round an add-on's
panel take one look from one sheet (`theme/browser/themes/shared/sadim/sidebar.css`, loaded by `patches/0178`): the
sidebar's tone shows through, cards and fields sit one step lighter with no outline, cards at 24 px with their rows at
Firefox's 8 px, the only lines are hairlines between the rows of one list, rows take the tab strip's hover tint and
the selected tab's violet tint (Bookmarks' tree used the system's selection colour), focus is the 2 px steel line, and
headings, fields and lists start 16 px from the edge under the panel's name. Customize sidebar took the system's menu
font; it now uses Sadim's faces, and its group names take the heading weight. In Arabic its rows take less padding for
the taller Arabic line, so they are no taller than in English and the panel fits a 1366 by 768 window without
scrolling. An add-on's panel name sat higher than History's; it lines up now. In Arabic, Bookmarks' search icon sat at
the field's left under the clear button, because its page is the one without a `dir` and Firefox mirrors the icon with
`:dir(rtl)`; it now sits at the right, as on History. A theme with its own sidebar colours, and high contrast, keep
Firefox's.

## 6. New tab cards and the shortcuts

One capture, kept private: **Brave's new tab in a short window** shows the tiles, the search box and the photo
credit, then the stats and rewards cards cut by the window's bottom edge, with a scroll bar; no card covers a tile.

- **Brave's cards never cover its top sites.** They sit at the bottom in the page's flow, and the page keeps a
  minimum height of about 570 px: in a shorter window the page scrolls and the cards are cut at the bottom edge until
  scrolled to; narrow, they stack. At 1366 by 768 the gap between the tiles and the cards was 391 px, at 1920 by
  1080 703 px, and the smallest seen in any window was 150 px. The photo credit sits just above the cards and
  collided with nothing.
- People want every block optional [B18] and a free grid of shortcuts [F19]. No complaint about cards covering
  shortcuts was found.
- Zen has no new tab page by default.

What Sadim does now. The row of cards stays at the window's bottom only while it clears the middle by 24 px, and the
middle now counts the shortcuts: Firefox's newer new tab wraps them in a box with `display: contents`, which has no
size, so they were missed and the row covered them at 1366 by 768. When the row does not fit, the middle moves up
first, never closer than 48 px to the top; if that is not enough, the row follows the shortcuts and the page scrolls,
as Brave's does. The picture's credit follows the row: above it when the row reaches the credit's corner, on its own
line after it while the row follows the page. The shortcuts' white names sit on the card tint again: on Firefox's
newer new tab the tint went on that same box with no size, so it drew nothing; it now goes on the row of shortcuts,
as wide as the row and centred. Firefox's newer new tab also keeps an empty 150 px column on each side at every width,
so a page under about 700 px scrolled sideways (559 px of page was 679 px wide, on main too); Sadim puts nothing in
those columns, so there they take no room, and the shortcuts go three a row where six and their tint do not fit.
None of the windows in section 1, at 80% zoom included, shows a card over a shortcut or a sideways scroll.

## 7. Zen's modes and website

- **Layouts** (Zen's own settings window): Single toolbar, the default, with the address bar in the sidebar; Multiple
  toolbars, with a top toolbar; Collapsed sidebar, a 60 px rail.
- **Compact mode** hides the sidebar, the toolbar or both; pushing the pointer to an edge floats it in as a card with
  a shadow. Its options confuse people [Z8].
- **Split view** gives each pane its own small toolbar; the two tabs merge into one row in the sidebar.
- **Glance** is off in a fresh 1.27b profile; turned on at start-up, Shift+click opens a link as a floating card
  over the dimmed page with close, expand and split buttons.
- **Dark** applied only from start-up; switching while running changed nothing.
- **Arabic** ships with Zen: after a restart the window is right to left with the sidebar on the right. "Library"
  stays in English, and «إنشاء مِلف» reads as "create file" where "create folder" is meant.
- **First run** is a fixed 1200 by 720 window of eight steps: welcome, import, a theme picker, a search engine, an
  offer to install an ad blocker, nine app shortcuts, the default browser and "Dive in!".
- **The website** follows the system's colour scheme (a warm off-white, `#f2f0e3`, or `#1f1f1f`), with one feature
  shown at a time under tabs on the home page.

## 8. Not verified

- A dark assistant panel in Brave, Brave's History panel and its row hover styles, and Brave News (off by default).
- Zen's own new tab page with the floating address bar turned off, and its Customize Sidebar page (Zen leaves
  Firefox's revamped sidebar off).
- Whether the videos on Zen's home page play in Playwright's Chromium.
- Several sources below are search snippets, because Reddit and Brave's help centre refused the fetch; they are
  marked.

## 9. Sources

All read on 2026-12-18. "Snippet" means only the search result's text was read.

- [Z1] Zen docs, Workspaces, https://docs.zen-browser.app/user-manual/workspaces. Still describes an older flow.
- [Z2] Zen docs, Compact Mode, https://docs.zen-browser.app/user-manual/compact-mode: "In Single Toolbar mode,
  activating Compact Mode will hide the tab sidebar."
- [Z3] zen-browser/desktop#5188, "Why doesn't a "new tab" open when I click on the "new tab" button?" (Feb 2025,
  closed not planned), https://github.com/zen-browser/desktop/issues/5188.
- [Z4] zen-browser/desktop discussion #806, "New tab button should not be part of the scrolling tabs on sidebar",
  https://github.com/zen-browser/desktop/discussions/806: "Currently the New Tab button can be hidden if a lot of tabs
  are open and you scroll up."
- [Z5] zen-browser/desktop#5441, "Workspace button doesn't appear?", https://github.com/zen-browser/desktop/issues/5441.
- [Z6] zen-browser/desktop#13356, a shortcut to create a workspace (snippet),
  https://github.com/zen-browser/desktop/issues/13356.
- [Z7] zen-browser/desktop#1246, new tab position differs between layouts (snippet),
  https://github.com/zen-browser/desktop/issues/1246.
- [Z8] zen-browser/desktop#17197, compact mode menu wording (snippet), https://github.com/zen-browser/desktop/issues/17197.
- [Z9] r/zen_browser, moving the + to the bottom (snippet), https://www.reddit.com/r/zen_browser/comments/1f8byft/.
- [Z10] r/zen_browser, workspaces missing (snippet), https://www.reddit.com/r/zen_browser/comments/1gz6433/:
  "Workspace icons don't exist until you have two or more workspaces."
- [Z11] r/zen_browser, the + at the bottom (snippet), https://www.reddit.com/r/zen_browser/comments/1ftbo6m/.
- [B12] brave/brave-browser#42533, "Move New Tab button position in vertical tabs" (Nov 2024, shipped in 1.75),
  https://github.com/brave/brave-browser/issues/42533.
- [B13] brave/brave-browser#27038, the new tab button grouped with tabs (snippet),
  https://github.com/brave/brave-browser/issues/27038.
- [B14] brave/brave-browser#34873, "Leo sidebar default width should be 400px",
  https://github.com/brave/brave-browser/issues/34873. 1.101.66 opens it at 417 px, as its other panels.
- [B15] Brave Help Center, How do I use Brave Leo? (snippet; the page answered 403),
  https://support.brave.app/hc/en-us/articles/20958609786637-How-do-I-use-Brave-Leo.
- [B16] Brave Help Center, How do I use Brave Sidebar? (snippet),
  https://support.brave.app/hc/en-us/articles/5181998802061-How-do-I-use-Brave-Sidebar.
- [B17] Brave blog, vertical tabs (snippet), https://brave.com/blog/vertical-tabs/. 1.101.66's menu says "Show tabs
  vertically".
- [B18] brave/brave-browser#20290, "Widgets from New Tab Page cannot be removed" (snippet),
  https://github.com/brave/brave-browser/issues/20290.
- [F19] r/firefox, new widgets on the new tab (snippet), https://www.reddit.com/r/firefox/comments/1u0c5cj/: "The only
  "widget" I want on the home page is a completely configurable grid, that can span the whole page".
- [F20] Mozilla Support, sidebar with Firefox 146 (snippet), https://support.mozilla.org/en-US/questions/1553611.
