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
# Tabs of this space nobody opened for seven days; pinned tabs, grouped tabs,
# the current tab and tabs playing sound stay.
sadim-quickactions-unused = Close tabs not opened for a week
sadim-quickactions-cmd-unused = unused tabs, old tabs, close old tabs, inactive tabs, declutter, clean up tabs
sadim-quickactions-copy-address = Copy this page’s address
sadim-quickactions-cmd-copy-address = copy, copy address, copy link, copy url, link, address, share
sadim-quickactions-sidebar-tabs = Move tabs to the sidebar
sadim-quickactions-cmd-sidebar-tabs = vertical tabs, sidebar tabs, side tabs
sadim-quickactions-top-tabs = Move tabs above the address bar
sadim-quickactions-cmd-top-tabs = horizontal tabs, top tabs, vertical tabs
sadim-quickactions-focus-on = Turn on focus mode
sadim-quickactions-cmd-focus-on = focus, focus mode, hide tabs, hide toolbar, full page
sadim-quickactions-focus-off = Leave focus mode
sadim-quickactions-cmd-focus-off = focus, focus mode, show tabs, show toolbar, leave focus
sadim-quickactions-split = Open split view
sadim-quickactions-cmd-split = split, split view, side by side
sadim-quickactions-unsplit = End split view
sadim-quickactions-cmd-unsplit = unsplit, end split view, split view
sadim-quickactions-reader = Open or close reader view
sadim-quickactions-cmd-reader = reader, reader view, reading
# Read later (SadimReadLater.sys.mjs): the page's article, kept on this device
# and listed in the "Read later" folder of the Bookmarks menu.
sadim-quickactions-read-later = Save this page to read later
sadim-quickactions-cmd-read-later = read later, save for later, reading list, save page, offline, later
sadim-quickactions-read-later-remove = Remove this page from Read later
sadim-quickactions-cmd-read-later-remove = remove, read later, reading list, remove from reading list
sadim-quickactions-read-later-list = Open the Read later list
sadim-quickactions-cmd-read-later-list = read later, reading list, saved pages, offline pages, later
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

## What an action did, shown for a few seconds under the address bar
## (SadimQuickActions.sys.mjs, Firefox's confirmation hint).

# After "Copy this page’s address" or Alt+Shift+L.
sadim-confirmation-hint-address-copied = Address copied
# After "Close tabs not opened for a week".
# Variables:
#   $tabCount (Number): how many tabs closed, at least 1.
sadim-confirmation-hint-unused-closed =
    { $tabCount ->
        [one] Closed 1 tab
       *[other] Closed { $tabCount } tabs
    }
# Under the line above. Ctrl+Shift+T is Firefox's "Reopen closed tabs".
sadim-confirmation-hint-unused-closed-undo = Press Ctrl+Shift+T to reopen them.
# After "Save this page to read later".
sadim-confirmation-hint-read-later-saved = Saved to Read later
# Under the line above.
sadim-confirmation-hint-read-later-saved-where = Find it in the Bookmarks menu. The text opens offline too.
sadim-confirmation-hint-read-later-removed = Removed from Read later
sadim-confirmation-hint-read-later-private = Pages are not saved from a private window
# Reader view finds no article on the page (a home page, a search, an app).
sadim-confirmation-hint-read-later-none = This page has no article to save
sadim-confirmation-hint-read-later-too-long = This page is too long to save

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

## Settings, Languages: the Region group (sadim-regional.mjs). Automatic
## follows the system's regional format; a country picked here wins.

sadim-region-header =
    .label = Region
sadim-region-choice =
    .label = Country or region
    .description = Automatic follows the region in your system settings.
# Variables:
#   $region (String): the country the system's settings name, for example "Canada".
sadim-region-automatic =
    .label = Automatic ({ $region })
sadim-region-automatic-none =
    .label = Automatic

## Settings, Languages: the Regional group (sadim-regional.mjs), shown only
## in MENA (SadimRegion.sys.mjs). The Hijri dates start on there, and Retype
## is on (owner, 2026-12-13) since it shows only for text typed in the wrong
## layout.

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

## Read later (SadimReadLater.sys.mjs): the item after "Save page as" in the
## page's context menu, and the name of the folder in the Bookmarks menu that
## lists the saved pages. The folder keeps the name it was made with.

sadim-read-later-context =
    .label = Save page to read later
    .accesskey = L
sadim-read-later-context-unknown =
    .label = Read later: the saved list has not loaded
    .accesskey = L
sadim-read-later-folder = Read later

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
## Settings: Sadim's own section for SShield, and "Built into Sadim", at the top
## of General: one tile per feature Sadim adds, with its state now in a few
## words. A tile's words never name keys: the keys show at the end of its state's
## line while it is hovered or has keyboard focus, and screen readers read its
## "-keys" message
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
           *[off] Off
        }
sadim-overview-tor =
    .label = Private window with Tor
    .description = Opens in its own window
# Read by screen readers on the tile; the keys alone show on it, after its state.
# Variables:
#   $shortcut (String): the keys that open a Private window with Tor, as the
#   menus write them, for example "Shift+Alt+N"; "none" when it has none.
sadim-overview-tor-keys =
    { $shortcut ->
        [none] { "" }
       *[other] Shortcut: { $shortcut }
    }
sadim-overview-wasl =
    .label = Wasl
    .description = In the sidebar
# Read by screen readers on the tile; the keys alone show on it, after its state.
# Variables:
#   $shortcut (String): the keys that open the Wasl panel, as the menus write
#   them, for example "Ctrl+Alt+W"; "none" when it has none.
sadim-overview-wasl-keys =
    { $shortcut ->
        [none] { "" }
       *[other] Shortcut: { $shortcut }
    }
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
sadim-overview-actions =
    .label = Quick actions
    .description = In the address bar
# Read by screen readers on the tile; the key alone shows on it, after its state.
# Variables:
#   $shortcut (String): the key that lists the address bar's actions, as the
#   menus write it, for example "F2"; "none" when it has none. Typing ">" in
#   the address bar lists them too.
sadim-overview-actions-keys =
    { $shortcut ->
        [none] Type > in the address bar
       *[other] Shortcut: { $shortcut }, or type > in the address bar
    }

## Settings, General: Saqr ID, the one account for the browser, where Firefox
## shows its own account (features/sadim-saqrid.mjs). Saqr ID is always
## written in Latin letters (SaqrCorp/Wasl docs/SAQR_ID.md); Wasl is the
## assistant's name, never the account's.

sadim-saqrid-group =
    .label = Saqr ID
    .description = Sign in once: the Wasl panel uses your Saqr ID, and Saqr Tech's sites that use Saqr ID sign you in when you open them in { -brand-short-name }. Private and Tor windows never sign in on their own.
# Variables:
#   $name (String): the name on the Saqr ID
#   $email (String): its email address
sadim-saqrid-account =
    .label = Signed in as { $name }
    .description = { $email }
# A Saqr ID with an email address and no name.
# Variables:
#   $email (String): its email address
sadim-saqrid-account-email =
    .label = { $email }
    .description = Signed in to Saqr ID
sadim-saqrid-signed-out =
    .label = Not signed in
    .description = { -brand-short-name } is not signed in to a Saqr ID yet.
# The shared Saqr ID button. It opens a tab on the Saqr ID site.
sadim-saqrid-sign-in =
    .label = Sign in with Saqr ID
    .description = Opens a tab on the Saqr ID site. If you are already signed in there, it takes one click at most.
# The same button, off, in Settings opened from a private window.
sadim-saqrid-sign-in-private =
    .label = Sign in with Saqr ID
    .description = Open Settings in a normal window to sign in. { -brand-short-name } never signs in from a private window.
sadim-saqrid-sign-out =
    .label = Sign out of Saqr ID
    .description = { -brand-short-name } and the Wasl panel sign out. Saqr Tech's sites stay signed in until you also sign out on the Saqr ID site.
# Shown after signing out, until it is used or the browser signs in again.
sadim-saqrid-web-sign-out =
    .label = Also sign out on the Saqr ID site
    .description = { -brand-short-name } is signed out. This ends your Saqr ID session on the web too, so Saqr Tech's sites no longer sign you in on their own.

## The shortcuts card, General's group after Built into Sadim (features/sadim-shortcuts.mjs): two rows,
## each opening the page that holds the thing.
sadim-shortcuts-group =
    .label = Shortcuts
    .description = The pages you use most, one click from here.
sadim-shortcuts-sitedata =
    .label = Cookies and cache
    .description = See what each site keeps, and clear it.
sadim-shortcuts-passwords =
    .label = Passwords
    .description = The sites you have saved a password for.

## The sync card, General's last group (features/sadim-sync.mjs): what sync gives this account. The
## entitlement row names no number until the grant is known; "not known" is its own state.
sadim-sync-group =
    .label = Sync
    .description = Your bookmarks, history, tabs and passwords on every device you sign in on.
sadim-sync-no-account =
    .label = Not signed in
    .description = Sign in with Saqr ID above to sync.
sadim-sync-account =
    .label = Signed in as { $name }
    .description = { $email }
sadim-sync-account-email =
    .label = { $email }
    .description = Signed in with Saqr ID
sadim-sync-entitlement-no-account =
    .label = What sync includes
    .description = Sign in to see what your account includes.
sadim-sync-entitlement-unknown =
    .label = What sync includes is not known yet
    .description = Sync cannot read what this account includes until it signs a device in. Nothing here is a limit you have been given.
# Variables:
#   $gigabytes (String): the account's storage in gigabytes, one decimal, in the interface's digits
#   $records (String): the records the account may hold, in the interface's digits
#   $devices (String): the devices a sync chain may hold, in the interface's digits
sadim-sync-entitlement-granted =
    .label = { $gigabytes } GB, { $records } items, { $devices } devices
    .description = What Saqr ID says this account includes. The free tier is the floor; the paid tier raises it.

## Sadim's settings, with a door of their own (SadimSettingsDoor.sys.mjs): one button in the sidebar's
## bottom row, beside Firefox's own customiser gear, which opens Settings at Sadim's own section.
sadim-settings-door =
    .tooltiptext = Sadim settings

## A QR code for the page's address (SadimQrButton.sys.mjs, SadimQr.sys.mjs): the button beside SShield's in the
## address bar, and the panel it opens.
sadim-qr-button =
    .tooltiptext = Show a QR code for this page
sadim-qr-panel-title = QR code for this page
sadim-qr-panel-hint = Point your phone's camera at the code to open this page there.

## Settings, About: the same state the About window shows, when the build's channel has nothing to check against
## (patches/0199-sadim-update-state.patch).
settings-update-not-checked = Not checked: this build does not receive updates.

## Wasl's docked panel (features/SadimWaslPanel.sys.mjs; owner, 2026-12-21). The add-on's own name, which it carries in
## its own locales, is "Wasl"; the box names it here because the page inside it draws no title row.
sadim-wasl-panel-title = Wasl
sadim-wasl-panel-close =
    .aria-label = Close Wasl
sadim-wasl-splitter =
    .aria-label = Resize Wasl

sadim-shortcuts-group =
    .label = Shortcuts
    .description = The browser's own pages, one click from here.
sadim-shortcuts-sitedata =
    .label = Cache and site data
    .description = What sites stored on this device, and what to clear.
sadim-shortcuts-passwords =
    .label = Passwords
    .description = The logins saved on this device.

sadim-updates-header =
    .label = Updates
sadim-updates-whatsnew =
    .label = What's new after an update
    .description = A page once after each update, saying what changed in the version you are on. It never opens again for the same version.
