# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's first-run screens on about:welcome (settings/firstrun.json),
# loaded by patches/0025-firstrun-strings.patch. One decision per screen;
# every screen can be skipped, and "Skip setup" at the top ends the setup
# (internal redesign notes, round 3). Arabic: ../../../../ar/browser/browser/sadim/firstrun.ftl.

## On every screen

sadim-firstrun-continue = Continue
sadim-firstrun-skip = Skip
# The button at the top of each screen that ends the setup and opens a new tab
sadim-firstrun-skip-setup = Skip setup
# Read by screen readers for the row of steps under the buttons.
# Variables:
#   $current (Number) - The step on screen
#   $total (Number) - How many steps there are
sadim-firstrun-steps =
    .aria-label = Step { $current } of { $total }

## Language

sadim-firstrun-welcome-title = Welcome to { -brand-short-name }
sadim-firstrun-welcome-subtitle = Choose the language for menus and pages. You can change it later in Settings.

## Import from another browser (Firefox's import wizard, with Sadim's Arc importer)

sadim-firstrun-import-title = Bring your bookmarks and passwords
sadim-firstrun-import-subtitle = Choose a browser and what to bring from it. From Arc, your spaces and pinned tabs come too.

## Tabs

sadim-firstrun-tabs-title = Where should your tabs go?
sadim-firstrun-tabs-subtitle = You can switch at any time from the tab menu or Settings.
sadim-firstrun-tabs-top = At the top
sadim-firstrun-tabs-side = In a sidebar, with spaces

## SShield, the built-in blocker

sadim-firstrun-shield-title = { -brand-short-name } blocks ads and trackers with SShield
sadim-firstrun-shield-subtitle = SShield is built in and already on. It also warns you before a dangerous site opens. Choose how much it blocks.
sadim-firstrun-shield-standard = Standard
sadim-firstrun-shield-standard-body = Ads, trackers and harmful sites. Recommended.
sadim-firstrun-shield-strict = Strict
sadim-firstrun-shield-strict-body = Also cookie notices and pop-ups. Some sites may break.

## Default browser: asked here once, never again

sadim-firstrun-default-title = Make { -brand-short-name } your default browser?
sadim-firstrun-default-subtitle = Links you open in other apps will open in { -brand-short-name }. { -brand-short-name } will not ask again.
sadim-firstrun-default-button = Make default
sadim-firstrun-not-now = Not now

## Saqr ID: Sadim signs in once for the whole browser (features/SadimSaqrId.sys.mjs).
## Saqr ID is written in Latin letters in every language.

sadim-firstrun-saqrid-title = Sign in to { -brand-short-name } with your Saqr ID
sadim-firstrun-saqrid-subtitle = The Wasl panel and Saqr Tech's sites will use it. A tab opens on the Saqr ID site, and you can also sign in later from Settings.
sadim-firstrun-saqrid-button = Sign in with Saqr ID

## Ready: what to try first, each with the way to reach it

sadim-firstrun-ready-title = { -brand-short-name } is ready
sadim-firstrun-ready-subtitle = { -brand-short-name } sends no usage data. Four things to try:
sadim-firstrun-ready-wasl = Wasl, the assistant, in the sidebar
sadim-firstrun-ready-wasl-how =
    { PLATFORM() ->
        [macos] Press Cmd+Option+W. It reads a page only when you allow it.
       *[other] Press Ctrl+Alt+W. It reads a page only when you allow it.
    }
sadim-firstrun-ready-nour = Search with Nour
sadim-firstrun-ready-nour-how = Type in the address bar. Nour is the default search engine.
sadim-firstrun-ready-tor = Private window with Tor
sadim-firstrun-ready-tor-how =
    { PLATFORM() ->
        [macos] Press Cmd+Option+N, or open it from the menu.
       *[other] Press Alt+Shift+N, or open it from the menu.
    }
sadim-firstrun-ready-actions = Actions
sadim-firstrun-ready-actions-how = Press F2 to search tabs, settings and tools.
sadim-firstrun-start = Start browsing
sadim-firstrun-open-wasl = Open Wasl
