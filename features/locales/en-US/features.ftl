# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Address bar actions (SadimQuickActions.sys.mjs). Type ">" or press F2 to
## list them all. Each label is a button in the address bar's list. Each -cmd-
## message is a comma separated list of words and phrases that find the
## action; a word matches as the user types it, from its first letters.

sadim-quickactions-privacy = Open privacy settings
sadim-quickactions-cmd-privacy = privacy, privacy settings, tracking, cookies, permissions, security
sadim-quickactions-search-settings = Open search settings
sadim-quickactions-cmd-search-settings = search settings, search engine, default search
sadim-quickactions-languages = Open language settings
sadim-quickactions-cmd-languages = languages, language settings, arabic, english
sadim-quickactions-home = Open home and new tab settings
sadim-quickactions-cmd-home = home, homepage, new tab settings, start page
sadim-quickactions-dates = Open Hijri date settings
sadim-quickactions-cmd-dates = hijri, hijri dates, calendar, dates, umm al-qura
sadim-quickactions-tabs = Search open tabs
sadim-quickactions-cmd-tabs = tabs, search tabs, find tab, open tabs, switch tab
sadim-quickactions-duplicates = Close duplicate tabs
sadim-quickactions-cmd-duplicates = duplicates, duplicate tabs, close duplicates
sadim-quickactions-sidebar-tabs = Move tabs to the sidebar
sadim-quickactions-cmd-sidebar-tabs = vertical tabs, sidebar tabs, side tabs
sadim-quickactions-top-tabs = Move tabs above the address bar
sadim-quickactions-cmd-top-tabs = horizontal tabs, top tabs, vertical tabs
sadim-quickactions-split = Open split view
sadim-quickactions-cmd-split = split, split view, side by side
sadim-quickactions-unsplit = End split view
sadim-quickactions-cmd-unsplit = unsplit, end split view, split view
sadim-quickactions-reader = Open or close reader view
sadim-quickactions-cmd-reader = reader, reader view, reading
sadim-quickactions-translate-page = Translate this page
sadim-quickactions-cmd-translate-page = translate, translate page, translation
sadim-quickactions-tor = Open a new Tor window
sadim-quickactions-cmd-tor = tor, tor window, onion
sadim-quickactions-wasl-summarise = Summarise this page with Wasl
sadim-quickactions-cmd-wasl-summarise = summarise, summarize, summary, wasl
sadim-quickactions-wasl-translate-selection = Translate the selection with Wasl
sadim-quickactions-cmd-wasl-translate-selection = translate, translate selection, wasl
sadim-quickactions-wasl-explain = Explain the selection with Wasl
sadim-quickactions-cmd-wasl-explain = explain, explain selection, wasl
sadim-quickactions-wasl-ask = Ask Wasl about this page
sadim-quickactions-cmd-wasl-ask = ask, ask wasl, wasl

## Headings over the groups in the address bar's list of actions
## (SadimActionsList.sys.mjs). Shown as the label of a group's first row.

sadim-actions-group-tabs =
    .label = Tabs
sadim-actions-group-page =
    .label = Page
sadim-actions-group-sadim =
    .label = Sadim
sadim-actions-group-settings =
    .label = Settings

## Settings, Languages: the Regional group (sadim-regional.mjs). Every
## regional feature in it is off by default.

sadim-regional-header =
    .label = Regional
# Variables:
#   $today (String): today's date in the Hijri calendar, for example "Rajab 1, 1448 AH".
sadim-regional-hijri =
    .label = Show dates in the Hijri calendar (Umm al-Qura)
    .description = Today is { $today }. History, downloads and page details use it; the reader view shows both calendars.

## Reader view: the article's publication date (SadimDates.sys.mjs)

# Variables:
#   $date (String): the date in the Gregorian calendar, for example "December 10, 2026".
sadim-reader-published = Published { $date }
# Variables:
#   $date (String): the date in the Gregorian calendar, for example "December 10, 2026".
#   $hijri (String): the same date in the Hijri calendar, for example "Rajab 1, 1448 AH".
sadim-reader-published-hijri = Published { $date }, { $hijri }

## Address bar: the search button's menu, where the user picks an engine for
## one search or changes the default engine
## (patches/0164-sadim-urlbar-default-engine.patch).

# Shown after the name of the engine that searches by default.
sadim-default-engine-marker = Default
# Near the end of the menu, above the settings item; it turns the menu into a list of engines to pick the default from.
sadim-default-engine-change = Change default search engine
# The heading of that list.
sadim-default-engine-heading = Default search engine

## Address bar: SShield's button at the end of the field, and the line under
## the list that says what Enter does (SadimUrlbar.sys.mjs). The term
## -sshield-brand is in browser/sadim/shield.ftl.

# The SShield button's tooltip and its name for screen readers.
# Variables:
#   $count (Number): how many requests SShield stopped on this page.
sadim-urlbar-shield =
    .tooltiptext =
        { $count ->
            [0] { -sshield-brand } is on. Nothing stopped on this page yet
            [one] { -sshield-brand } stopped { $count } request on this page
           *[other] { -sshield-brand } stopped { $count } requests on this page
        }
    .aria-label =
        { $count ->
            [0] { -sshield-brand } is on. Nothing stopped on this page yet
            [one] { -sshield-brand } stopped { $count } request on this page
           *[other] { -sshield-brand } stopped { $count } requests on this page
        }
# The same button when SShield is turned off on this site.
sadim-urlbar-shield-site-off =
    .tooltiptext = { -sshield-brand } is off on this site
    .aria-label = { -sshield-brand } is off on this site
# The same button when SShield is turned off everywhere, or has no lists yet.
sadim-urlbar-shield-off =
    .tooltiptext = { -sshield-brand } is off
    .aria-label = { -sshield-brand } is off
# The word beside the shield while SShield is off. Keep it short.
sadim-urlbar-shield-off-label =
    .value = Off
# The button's right-click menu. A checkbox: hides or shows the number beside the shield.
sadim-urlbar-shield-show-count =
    .label = Show the count
sadim-urlbar-shield-settings =
    .label = { -sshield-brand } settings

## The line under the address bar's list. Keys keep their Latin names.

sadim-urlbar-key-enter = Enter
sadim-urlbar-key-alt-enter = Alt+Enter
# Variables:
#   $engine (String): the search engine's name, for example "Nour".
sadim-urlbar-enter-search = Search with { $engine }
# The chosen row picks an engine for the next search instead of searching now.
# Variables:
#   $engine (String): the search engine's name.
sadim-urlbar-enter-search-mode = Search only with { $engine }
# Variables:
#   $host (String): the site the row opens, for example "example.com".
sadim-urlbar-enter-visit = Open { $host }
sadim-urlbar-enter-open = Open the page
sadim-urlbar-enter-switch = Go to the open tab
sadim-urlbar-enter-action = Run the action
# After Alt+Enter: Enter with Alt opens the row in a new tab.
sadim-urlbar-enter-newtab = New tab
# After the ">" and F2 keys: both open the list of actions.
sadim-urlbar-enter-actions = Actions

## Address bar list: the button at the end of a past search or a visited page
## (patches/0166-sadim-urlbar-remove-button.patch). Its tooltip and its name
## for screen readers.

# On a past search: removes the search from search history.
sadim-urlbar-remove-search =
    .title = Remove from search history
    .aria-label = Remove from search history
# On a visited page: removes the page from browsing history.
sadim-urlbar-remove-page =
    .title = Remove from history
    .aria-label = Remove from history
