# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Private window with Tor (components/tor/). Arabic: ../ar/sadimTor.ftl.
## Product names other than Tor stay out of these strings.

## Menus

sadim-tor-menu-new-window =
    .label = New private window with Tor
    .accesskey = T
# The main menu is narrow and its shortcut column takes room: the longer label
# above was cut to "New private window wit…" there.
sadim-tor-appmenu-new-window =
    .label = New Tor private window

## The Tor window's toolbar

sadim-tor-indicator =
    .label = Tor
    .tooltiptext = This window reaches sites through the Tor network. Open the connection page.
sadim-tor-indicator-onion =
    .label = Onion site
    .tooltiptext = This site is an onion service. The connection never leaves the Tor network.

## Address bar button when a site has an onion address

sadim-tor-onion-available =
    .value = .onion available
    .tooltiptext = This site has an address inside the Tor network. Open it in a private window with Tor.
sadim-tor-onion-available-here =
    .value = .onion available
    .tooltiptext = This site has an address inside the Tor network. Open it in this tab.

## Notification when an onion address is opened in a normal window

sadim-tor-onion-blocked = Onion sites open only in a private window with Tor.
sadim-tor-onion-open =
    .label = Open in a Tor window
    .accesskey = O

## about:sadim-tor

sadim-tor-page-title = Private window with Tor
sadim-tor-heading = Private window with Tor
sadim-tor-intro = Pages in this window reach sites through the Tor network. Sites see the address of a Tor relay, not yours. Nothing you do here is kept after you close every Tor window.
sadim-tor-status-starting = Starting Tor
sadim-tor-status-connecting = Connecting to the Tor network: { $progress }%
sadim-tor-status-connected = Connected to the Tor network
sadim-tor-status-error = Could not connect to the Tor network
sadim-tor-status-stopped = Tor is not running
sadim-tor-warning = Tor reports a problem: { $warning }
sadim-tor-error-detail = Details: { $error }
sadim-tor-open-button =
    .label = Open a private window with Tor
sadim-tor-main-intro = A private window with Tor is a separate window. It reaches sites through the Tor network, shares nothing with your other windows and keeps nothing after it closes.
sadim-tor-retry =
    .label = Try again
sadim-tor-waiting-for = { $host } opens when the connection is ready.
sadim-tor-ready = You can type an address or search in the address bar.

sadim-tor-bridges-group =
    .label = Bridges
    .description = If the Tor network is blocked where you are, a bridge can reach it for you. The choice is shared with Settings.
sadim-tor-bridges-choice =
    .aria-label = Bridges
sadim-tor-bridges-none = Connect directly
sadim-tor-bridges-obfs4 = Built-in obfs4 bridges
sadim-tor-bridges-snowflake = Snowflake
sadim-tor-bridges-meek = meek, through a cloud provider
sadim-tor-bridges-custom = Bridges I provide
sadim-tor-bridges-custom-label = Bridge lines, one per line
sadim-tor-bridges-save =
    .label = Use these bridges
sadim-tor-bridges-saved = Saved. Tor is connecting again.
sadim-tor-bridges-invalid =
    { $count ->
        [one] One line is not a bridge and was left out.
       *[other] { $count } lines are not bridges and were left out.
    }

sadim-tor-limits =
    .label = What this window does not do
sadim-tor-limits-network = It does not hide from your network provider that you use Tor.
sadim-tor-limits-signin = It does not stop a site from knowing who you are once you sign in or tell it.
sadim-tor-limits-fingerprint = It looks like other windows of its kind, but not like every Tor user. For the strongest protection, use a browser built only for Tor.
sadim-tor-limits-addons = Add-ons and the assistant from your other windows are not here.

## Settings, Privacy and security

sadim-tor-settings-group =
    .label = Private window with Tor
    .description = A separate window that reaches sites through the Tor network and keeps nothing after it closes.
sadim-tor-settings-open =
    .label = Open a private window with Tor
sadim-tor-settings-missing =
    .message = This build does not include Tor.
sadim-tor-settings-status-off =
    .message = No Tor window is open.
sadim-tor-settings-status-connecting =
    .message = The Tor window is connecting: { $progress }%
sadim-tor-settings-status-connected =
    .message = The Tor window is connected to the Tor network.
sadim-tor-settings-bridges =
    .label = Bridges
    .description = Use a bridge if the Tor network is blocked where you are. A change reaches an open Tor window at once.
sadim-tor-settings-bridges-none =
    .label = { sadim-tor-bridges-none }
sadim-tor-settings-bridges-obfs4 =
    .label = { sadim-tor-bridges-obfs4 }
sadim-tor-settings-bridges-snowflake =
    .label = { sadim-tor-bridges-snowflake }
sadim-tor-settings-bridges-meek =
    .label = { sadim-tor-bridges-meek }
sadim-tor-settings-bridges-custom =
    .label = { sadim-tor-bridges-custom }
sadim-tor-settings-custom-lines =
    .label = { sadim-tor-bridges-custom-label }
sadim-tor-settings-custom-save =
    .label = Save bridges
sadim-tor-settings-onion-location =
    .label = Show when a site has an onion address
    .description = A button appears in the address bar. Nothing opens until you press it.
