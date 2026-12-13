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
## regional feature in it is off by default except Retype, which is on
## (owner, 2026-12-13) since it shows only for text typed in the wrong layout.

sadim-regional-header =
    .label = Regional
# Variables:
#   $today (String): today's date in the Hijri calendar, for example "Rajab 1, 1448 AH".
sadim-regional-hijri =
    .label = Show dates in the Hijri calendar (Umm al-Qura)
    .description = Today is { $today }. History, downloads and page details use it; the reader view shows both calendars.
sadim-regional-layout-fix =
    .label = Fix text typed with the wrong keyboard layout
    .description = When a text field holds text typed in the wrong layout, such as lvpfh for ⁨مرحبا⁩, right-click it to retype it in Arabic or English. The item shows only for such text, and the text is converted on this device.

## The page's context menu on a text field (SadimLayout.sys.mjs): the text
## typed with the wrong keyboard layout, rewritten as if the other layout had
## been on. Shown only when the field holds such text.

# Variables:
#   $text (String): the start of the text after the change, for example «مرحبا».
sadim-layout-retype-arabic =
    .label = Retype in Arabic: { $text }
    .accesskey = y
# Variables:
#   $text (String): the start of the text after the change, for example "hello".
sadim-layout-retype-english =
    .label = Retype in English: { $text }
    .accesskey = y

## Reader view: the article's publication date (SadimDates.sys.mjs)

# Variables:
#   $date (String): the date in the Gregorian calendar, for example "December 10, 2026".
sadim-reader-published = Published { $date }
# Variables:
#   $date (String): the date in the Gregorian calendar, for example "December 10, 2026".
#   $hijri (String): the same date in the Hijri calendar, for example "Rajab 1, 1448 AH".
sadim-reader-published-hijri = Published { $date }, { $hijri }

## Reader view: the reading time, in place of Firefox's range with an en dash
## (SadimDates.sys.mjs, patches/0091-sadim-reader.patch). Under two hours it
## is in minutes, otherwise in whole hours.
## Variables:
##   $fast (Number): the shorter estimate, for example 7
##   $slow (Number): the longer estimate, for example 9

sadim-reader-time-minutes =
    { $slow ->
        [one] { $fast } to { $slow } minute
       *[other] { $fast } to { $slow } minutes
    }
sadim-reader-time-minutes-about =
    { $slow ->
        [one] About { $slow } minute
       *[other] About { $slow } minutes
    }
sadim-reader-time-hours =
    { $slow ->
        [one] { $fast } to { $slow } hour
       *[other] { $fast } to { $slow } hours
    }
sadim-reader-time-hours-about =
    { $slow ->
        [one] About { $slow } hour
       *[other] About { $slow } hours
    }

## Address bar: the search button's menu, where the user picks an engine for
## one search or changes the default engine
## (patches/0164-sadim-urlbar-default-engine.patch).

# Shown after the name of the engine that searches by default.
sadim-default-engine-marker = Default
# Near the end of the menu, above the settings item; it turns the menu into a list of engines to pick the default from.
sadim-default-engine-change = Change default search engine
# The heading of that list.
sadim-default-engine-heading = Default search engine
