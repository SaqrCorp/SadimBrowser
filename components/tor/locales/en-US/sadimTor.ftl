# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Private window with Tor (components/tor/). Arabic: ../ar/sadimTor.ftl.
## Product names other than Tor stay out of these strings.

## Menus

sadim-tor-menu-new-window =
    .label = New private window with Tor
    .accesskey = T
# The main menu's fourth tile, beside New Tab, New Window and Private Window
# (Rooms, Karim, 2026-12-19): a short name of one or two lines.
sadim-tor-appmenu-new-window =
    .label = Tor Window

## The Tor window's indicator, before the address bar

sadim-tor-indicator =
    .label = Tor
    .tooltiptext = This window reaches sites through the Tor network. Show the connection and this site’s circuit.
sadim-tor-indicator-connecting =
    .label = Connecting
    .tooltiptext = This window is connecting to the Tor network. Pages wait until it is ready.
sadim-tor-indicator-offline =
    .label = Not connected
    .tooltiptext = This window is not connected to the Tor network. Pages do not load. Show what to do.
sadim-tor-indicator-onion =
    .label = Onion site
    .tooltiptext = This site is an onion service. The connection never leaves the Tor network.

## The indicator's panel. $site is a host name, $bridge a bridge type
## (obfs4, Snowflake or meek).

sadim-tor-panel-connected = Connected to the Tor network
sadim-tor-panel-connecting = Connecting to the Tor network
sadim-tor-panel-offline = Not connected to the Tor network
sadim-tor-panel-direct = Sites see the address of a Tor relay, not yours.
sadim-tor-panel-via-bridge = Through a { $bridge } bridge. Sites see the address of a Tor relay, not yours.
sadim-tor-panel-via-custom = Through the bridges you provided. Sites see the address of a Tor relay, not yours.
sadim-tor-panel-offline-detail = Pages in this window do not load until the connection is ready.
sadim-tor-circuit-heading = Circuit for { $site }
sadim-tor-circuit-heading-page = Circuit
sadim-tor-circuit-none = This page is part of Sadim and does not use the network.
sadim-tor-circuit-wait = The circuit appears once this site has loaded over Tor.
sadim-tor-hop-device = This device
sadim-tor-hop-bridge = Bridge
sadim-tor-hop-entry = Entry relay
sadim-tor-hop-middle = Middle relay
sadim-tor-hop-exit = Exit relay
sadim-tor-hop-relay = Relay
sadim-tor-circuit-exit-note = { $site } sees the exit relay’s address. Other sites get circuits of their own.
sadim-tor-circuit-onion-note = The connection to { $site } stays inside the Tor network and is encrypted all the way.
sadim-tor-new-circuit =
    .label = New circuit for this site
sadim-tor-open-settings =
    .label = Connection and security

## Address bar button when a site has an onion address

sadim-tor-onion-available =
    .value = .onion available
    .tooltiptext = This site has an address inside the Tor network. Open it in a private window with Tor.
sadim-tor-onion-available-here =
    .value = .onion available
    .tooltiptext = This site has an address inside the Tor network. Open it in this tab.

## about:sadim-tor

sadim-tor-page-title = Private window with Tor
sadim-tor-heading = Private window with Tor
sadim-tor-intro = Pages in this window reach sites through the Tor network. Sites see the address of a Tor relay, not yours. Nothing you do here is kept after you close every Tor window.
sadim-tor-main-intro = A private window with Tor is a separate window. It reaches sites through the Tor network, shares nothing with your other windows and keeps nothing after it closes.
sadim-tor-error-detail = Details: { $error }
sadim-tor-waiting-for = { $host } opens when the connection is ready.

## An onion address opened in a normal window

sadim-tor-onion-page-heading = This is an onion site
sadim-tor-onion-page-text = Onion sites are inside the Tor network and open only in a private window with Tor. Nothing was sent to this address.
sadim-tor-onion-page-open =
    .label = Open in a private window with Tor

## The connection. $progress is a number from 0 to 100.

sadim-tor-connect-button =
    .label = Connect
sadim-tor-try-bridges =
    .label = Try a bridge
sadim-tor-retry =
    .label = Try again
sadim-tor-open-advanced =
    .label = Choose a bridge
sadim-tor-new-identity-button =
    .label = New identity
sadim-tor-new-identity-confirm = New identity closes every Tor window and its tabs, and clears what this session kept: cookies, site data, cache and closed tabs. Sites are then reached over new circuits.
sadim-tor-new-identity-go =
    .label = Close tabs and start again
sadim-tor-cancel =
    .label = Cancel
sadim-tor-auto-bridges =
    .label = From now on, try the built-in bridges without asking

sadim-tor-state-starting = Starting Tor
sadim-tor-state-connecting = Connecting to the Tor network
sadim-tor-state-trying = Trying a { $bridge } bridge
sadim-tor-state-connected = Connected to the Tor network
sadim-tor-state-blocked = Tor seems to be blocked on this network
sadim-tor-state-clock = Your device’s clock looks wrong
sadim-tor-state-bridges-failed = None of the built-in bridges got through
sadim-tor-state-bridge-failed = The bridge did not connect
sadim-tor-state-error = Could not connect to the Tor network
sadim-tor-state-stopped = Tor is not running
sadim-tor-state-ready = Ready to connect

sadim-tor-step-start = Starting: { $progress }%
sadim-tor-step-relay = Reaching a Tor relay: { $progress }%
sadim-tor-step-directory = Getting the list of relays: { $progress }%
sadim-tor-step-circuit = Building a circuit: { $progress }%

sadim-tor-detail-starting = Nothing loads until the connection is ready.
sadim-tor-detail-connected = Sites see the address of a Tor relay, not yours.
sadim-tor-detail-connected-found = This network seems to block Tor, so Sadim connected through a { $bridge } bridge. The next Tor window uses it too.
sadim-tor-detail-connected-custom = Connected through the bridges you provided.
sadim-tor-detail-connected-bridge = Connected through a { $bridge } bridge.
sadim-tor-detail-blocked = Sadim could not reach a Tor relay in 30 seconds. Some networks and countries block Tor. A bridge is a relay that is not listed publicly and can get through.
sadim-tor-detail-clock = Tor needs the right date and time to connect. Set your device’s clock, then try again.
sadim-tor-detail-bridges-failed = Sadim tried obfs4, Snowflake and meek. You can get other bridges from bridges.torproject.org and add them under Connection settings.
sadim-tor-detail-bridge-failed = The bridge you chose did not reach the Tor network. Try again or choose another bridge.
sadim-tor-detail-transport = The part of Sadim that carries bridge traffic did not start. Choose another kind of bridge.
sadim-tor-detail-error = Details: { $error }
sadim-tor-detail-status-unavailable = The Tor control interface could not be reached. The Tor window may be starting or its connection may need attention.
sadim-tor-detail-stopped = Close this window and open a new private window with Tor to start it again.
sadim-tor-detail-ready = Connect opens a private window with Tor and starts Tor for it.

## Page language, asked once when the interface is not in English

sadim-tor-language-heading = Which language should sites show you?
sadim-tor-language-text = Fewer Tor users ask for pages in your language, so asking for it tells a site more about you. Until you choose, this window asks sites for English pages.
sadim-tor-language-english =
    .label = English pages
sadim-tor-language-own =
    .label = Pages in my language

## Security

sadim-tor-security-group =
    .label = Security level
    .description = Higher levels turn off the parts of the web that most attacks use. Some sites will not work as they should.
sadim-tor-security-choice =
    .aria-label = Security level
sadim-tor-security-standard =
    .label = Standard
    .description = Nothing more is turned off.
sadim-tor-security-safer =
    .label = Safer
    .description = Turns off the compilers that speed up scripts, WebAssembly, maths markup and some font features. Audio and video wait until you press play. JavaScript remains enabled on all sites.
sadim-tor-security-safest =
    .label = Safest
    .description = Everything in Safer, and turns off scripts, SVG images and fonts from sites. Many sites will look plain or stop working.
sadim-tor-security-note = Reload open pages to use the new level. A few changes reach only the next Tor window.
sadim-tor-security-note-main = A Tor window that is open keeps its level. The next one uses the new level.

sadim-tor-page-language =
    .label = Language sites show you
sadim-tor-page-language-english =
    .label = English
sadim-tor-page-language-own =
    .label = My language

## Connection settings: bridges

sadim-tor-advanced =
    .heading = Connection settings
sadim-tor-bridges-group =
    .label = Bridges
    .description = If the Tor network is blocked where you are, a bridge can reach it for you. The choice is shared with Settings.
sadim-tor-bridges-choice =
    .aria-label = Bridges
sadim-tor-bridges-none = Automatic
sadim-tor-bridges-obfs4 = Built-in obfs4 bridges
sadim-tor-bridges-snowflake = Snowflake
sadim-tor-bridges-meek = meek
sadim-tor-bridges-custom = Bridges I provide
sadim-tor-bridges-custom-label = Bridge lines, one per line
sadim-tor-bridges-save =
    .label = Use these bridges
sadim-tor-bridges-saved = Saved. Tor is connecting again.
sadim-tor-bridges-saved-main = Saved. A Tor window that is open connects again with this choice.
sadim-tor-bridges-invalid =
    { $count ->
        [one] One line is not a bridge and was left out.
       *[other] { $count } lines are not bridges and were left out.
    }

## What the window does and does not do

sadim-tor-does = What this window does
sadim-tor-does-circuits = Each site gets its own Tor circuit, so one site cannot link your visit to another.
sadim-tor-does-names = Site names are looked up through Tor, never by your network.
sadim-tor-does-https = Pages load over HTTPS. Before a page opens without encryption, the window asks you.
sadim-tor-does-size = The page area keeps to a few common sizes, so your screen tells sites less.
sadim-tor-does-forget = Cookies, history and downloads list are gone when the last Tor window closes.
sadim-tor-limits-heading = What this window does not do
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
sadim-tor-settings-status-unavailable =
    .message = The Tor control interface could not be reached. The Tor window may be starting or its connection may need attention.
sadim-tor-settings-status-connecting =
    .message = The Tor window is connecting: { $progress }%
sadim-tor-settings-status-connected =
    .message = The Tor window is connected to the Tor network.
sadim-tor-settings-security =
    .label = Security level
    .description = A Tor window that is open keeps its level. The next one uses the new level.
sadim-tor-settings-security-standard =
    .label = { sadim-tor-security-standard.label }
    .description = { sadim-tor-security-standard.description }
sadim-tor-settings-security-safer =
    .label = { sadim-tor-security-safer.label }
    .description = { sadim-tor-security-safer.description }
sadim-tor-settings-security-safest =
    .label = { sadim-tor-security-safest.label }
    .description = { sadim-tor-security-safest.description }
sadim-tor-settings-bridges =
    .label = Bridges
    .description = Use a bridge if the Tor network is blocked where you are. A change reaches an open Tor window at once.
sadim-tor-settings-bridges-none =
    .label = { sadim-tor-bridges-none }
    .description = Connects directly. If the Tor network is blocked, Sadim can try each built-in bridge in turn.
sadim-tor-settings-auto-bridges =
    .label = { sadim-tor-auto-bridges.label }
sadim-tor-settings-bridges-obfs4 =
    .label = { sadim-tor-bridges-obfs4 }
    .description = Makes Tor traffic look like random data.
sadim-tor-settings-bridges-snowflake =
    .label = { sadim-tor-bridges-snowflake }
    .description = Goes through volunteers’ browsers and looks like a video call.
sadim-tor-settings-bridges-meek =
    .label = { sadim-tor-bridges-meek }
    .description = Looks like a visit to a large cloud service. Slower than the others.
sadim-tor-settings-bridges-custom =
    .label = { sadim-tor-bridges-custom }
    .description = Bridge lines from someone you trust or from bridges.torproject.org.
sadim-tor-settings-custom-lines =
    .label = { sadim-tor-bridges-custom-label }
sadim-tor-settings-custom-save =
    .label = Save bridges
sadim-tor-settings-onion-location =
    .label = Show when a site has an onion address
    .description = A button appears in the address bar. Nothing opens until you press it.
