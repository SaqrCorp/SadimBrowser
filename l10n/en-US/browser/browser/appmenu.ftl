# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/appmenu.ftl. The menu button shows three lines and says what it does, where
# Firefox names the browser: SadimBrowser #130's answer to the owner's report of 2026-12-18, "why sadim menu is just
# sadim logo?". The update rows at the top of the menu, which show as soon as an update is ready
# (settings/prefs.js, app.update.badgeWaitTime), say what to do without Firefox's dash.

appmenuitem-banner-update-available =
    .label = Download the { -brand-short-name } update
appmenuitem-banner-update-manual =
    .label = Download the { -brand-short-name } update
appmenuitem-banner-update-unsupported =
    .label = Can’t update: this system is not supported
appmenuitem-banner-update-restart =
    .label = Restart to update { -brand-short-name }

# The main menu opens on four tiles (Rooms, Karim, 2026-12-19), each a short name: New Tab, New Window, Private
# Window, Tor Window (components/tor/locales).
appmenuitem-new-private-window =
    .label = Private Window

appmenu-menu-button-closed2 =
    .tooltiptext = Open menu
    .label = Menu
appmenu-menu-button-opened2 =
    .tooltiptext = Close menu
    .label = Menu
