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

## Settings: Sadim's own section for SShield, and "Built into Sadim", the first
## card of General: one tile per feature Sadim adds, with its state now
## (features/sadim-overview.mjs, patches/0185-sadim-settings-pages.patch).

# The section in the Settings rail. SShield is the name of Sadim's blocker.
sadim-shield-pane-title = SShield
    .title = SShield
sadim-shield-pane-header =
    .heading = SShield
sadim-overview-group =
    .label = Built into { -brand-short-name }
    .description = What { -brand-short-name } adds, and how each is set now. Each opens in one click.
# Variables:
#   $state (String): "off", or SShield's level: "standard" or "strict".
sadim-overview-shield =
    .label = SShield
    .description =
        { $state ->
            [off] Off
            [strict] On, strict
           *[standard] On, standard
        }
# Variables:
#   $state (String): "on" or "off".
sadim-overview-vpn =
    .label = VPN
    .description =
        { $state ->
            [on] On
           *[off] Off. Uses your own WireGuard or proxy
        }
sadim-overview-tor =
    .label = Private window with Tor
    .description = A new window that reaches sites through Tor
sadim-overview-wasl =
    .label = Wasl
    .description = Open it in the sidebar (Ctrl+Alt+W)
# Variables:
#   $engine (String): the name of the default search engine, for example "Nour".
sadim-overview-search =
    .label = Search engine
    .description = { $engine }
# Variables:
#   $layout (String): "top" or "sidebar".
sadim-overview-tabs =
    .label = Tab layout
    .description =
        { $layout ->
            [sidebar] Tabs in the sidebar
           *[top] Tabs above the address bar
        }
# Variables:
#   $state (String): "both", "memory", "energy" or "off".
sadim-overview-savers =
    .label = Memory and energy savers
    .description =
        { $state ->
            [both] Both on
            [memory] Memory saver on
            [energy] Energy saver on
           *[off] Both off
        }
# Variables:
#   $on (Number): how many of Hijri dates, prayer times and Arabic-Indic digits are on.
sadim-overview-regional =
    .label = Regional
    .description =
        { $on ->
            [0] Hijri dates, prayer times, digits: all off
            [one] One of three on
           *[other] { $on } of three on
        }
sadim-overview-actions =
    .label = Quick actions
    .description = Press F2, or type > in the address bar
