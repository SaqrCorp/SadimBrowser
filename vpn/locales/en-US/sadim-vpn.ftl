# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's VPN handler: the toolbar button, its panel, the Settings section and
# the connection dialog. "VPN" stays in Latin letters in every language, as in
# Firefox's own strings.

## Toolbar button. $name is the connection's name, $country the exit's
## country, written out.

sadim-vpn-button-off =
    .label = VPN
    .tooltiptext = VPN: off for this tab
sadim-vpn-button-connecting =
    .label = VPN
    .tooltiptext = VPN: connecting to { $name }
sadim-vpn-button-on =
    .label = VPN
    .tooltiptext = VPN: connected through { $name }
sadim-vpn-button-on-country =
    .label = VPN
    .tooltiptext = VPN: connected through { $name }, exit in { $country }
sadim-vpn-button-failed =
    .label = VPN
    .tooltiptext = VPN: { $name } is not connected. Pages in this tab do not load until it is back.

## Panel

sadim-vpn-panel-title = VPN
sadim-vpn-status-off = Off for this tab
sadim-vpn-status-connecting = Connecting to { $name }
sadim-vpn-status-on = Connected through { $name }
sadim-vpn-status-failed = { $name } is not connected
sadim-vpn-status-exit = Exit in { $country }
sadim-vpn-status-exit-hidden = Pages load through the tunnel. The exit country check is off in Settings.
sadim-vpn-status-blocked = Pages in this tab do not load until the connection is back. They never load without it.
sadim-vpn-status-off-detail = Pages in this tab load over your own network.
sadim-vpn-reconnect-button =
    .label = Reconnect
sadim-vpn-scope-select =
    .label = Applies to
sadim-vpn-scope-window =
    .label = This window
sadim-vpn-scope-container =
    .label = Container: { $name }
sadim-vpn-scope-private =
    .label = Private windows
sadim-vpn-scope-profile =
    .label = All tabs
sadim-vpn-scope-window-note = Only until this window closes.
sadim-vpn-choice-group =
    .label = Connection
sadim-vpn-choice-inherit =
    .label = Follow the broader setting
sadim-vpn-choice-off =
    .label = Off
sadim-vpn-empty = Add a WireGuard file or a proxy to use it here. { -brand-short-name } does not include a VPN service.
sadim-vpn-empty-button =
    .label = Add a connection
sadim-vpn-settings-button =
    .label = VPN settings

## Why a connection failed: sadim-vpn-error-<code>

sadim-vpn-error-missing = The WireGuard bridge is missing from this installation. Install { -brand-short-name } again.
sadim-vpn-error-start = The WireGuard bridge did not start.
sadim-vpn-error-timeout = The WireGuard bridge took too long to start.
sadim-vpn-error-config = The saved WireGuard file cannot be read. Add it again in Settings.
sadim-vpn-error-unreachable = The proxy server does not answer.
sadim-vpn-error-no-internet = Connected, but pages do not load through it. Check that the server is running and that the keys are current.
sadim-vpn-error-bridge-exit = The WireGuard bridge stopped.
sadim-vpn-error-unknown = The connection failed. Try Reconnect.

## Settings

sadim-vpn-pane-title = VPN
    .title = VPN
sadim-vpn-pane-header =
    .heading = VPN
    .description = Use your own WireGuard file or proxy for all tabs, private windows, a container or one window. { -brand-short-name } does not include a VPN service and sends nothing about your connections to { -vendor-short-name }.
sadim-vpn-connections-group =
    .label = Connections
    .description = Each connection is used only where a rule below, or the VPN button in the toolbar, chooses it.
sadim-vpn-add-wireguard-button =
    .label = Add WireGuard file
sadim-vpn-add-proxy-button =
    .label = Add proxy
sadim-vpn-connections-empty =
    .label = No connections yet
# $kind is wireguard, socks5, http or https; $server is host:port.
sadim-vpn-connection-item =
    .label = { $name }
    .description =
        { $kind ->
            [wireguard] WireGuard, server { $server }
            [socks5] SOCKS5 proxy, { $server }
            [http] HTTP proxy, { $server }
           *[https] HTTPS proxy, { $server }
        }
sadim-vpn-edit-button =
    .title = Edit
    .aria-label = Edit { $name }
sadim-vpn-remove-button =
    .title = Remove
    .aria-label = Remove { $name }
sadim-vpn-remove-title = Remove { $name }?
sadim-vpn-remove-message = Its saved file or password is deleted. Tabs that use it stop using a VPN.
sadim-vpn-remove-ok = Remove
sadim-vpn-remove-cancel = Cancel

sadim-vpn-rules-group =
    .label = Where to use it
    .description = A window’s choice in the toolbar comes first, then a container’s, then private windows’, then all tabs’.
sadim-vpn-rule-profile =
    .label = All tabs
sadim-vpn-rule-private =
    .label = Private windows
sadim-vpn-rule-container-pick =
    .label = Container
sadim-vpn-rule-container =
    .label = Connection for this container
sadim-vpn-rule-inherit =
    .label = Same as all tabs
sadim-vpn-rule-off =
    .label = Off

sadim-vpn-protection-group =
    .label = Protection
sadim-vpn-kill-switch =
    .label = When a connection drops, pages that use it stop loading until it is back. They never load over your own network instead.
sadim-vpn-exit-check =
    .label = Show the exit country after connecting
    .description = Loads Cloudflare’s trace page through the connection to read the exit’s country. WireGuard connections load it either way, to confirm the tunnel works.

## Connection dialog

sadim-vpn-dialog-add-wireguard =
    .title = Add WireGuard connection
sadim-vpn-dialog-add-proxy =
    .title = Add proxy
sadim-vpn-dialog-edit =
    .title = Edit connection
sadim-vpn-dialog-buttons =
    .buttonlabelaccept = Save
    .buttonaccesskeyaccept = S
sadim-vpn-dialog-name =
    .label = Name
sadim-vpn-dialog-file-label = WireGuard file
sadim-vpn-dialog-file-button =
    .label = Choose file…
sadim-vpn-dialog-file-picker-title = Choose a WireGuard file
sadim-vpn-dialog-file-filter = WireGuard files
sadim-vpn-dialog-file-none = No file chosen. Your VPN provider or server gives you a .conf file.
sadim-vpn-dialog-file-kept = The saved file stays until you choose another.
sadim-vpn-dialog-file-summary = Server { $server }. Address { $address }. DNS { $dns }.
sadim-vpn-dialog-kind =
    .label = Type
sadim-vpn-dialog-kind-socks5 =
    .label = SOCKS5
sadim-vpn-dialog-kind-http =
    .label = HTTP
sadim-vpn-dialog-kind-https =
    .label = HTTPS
sadim-vpn-dialog-host =
    .label = Server
    .placeholder = proxy.example.com
sadim-vpn-dialog-port =
    .label = Port
sadim-vpn-dialog-username =
    .label = User name (optional)
sadim-vpn-dialog-password =
    .label = Password (optional)
sadim-vpn-dialog-password-kept =
    .label = Password (optional)
    .placeholder = Saved. Type to replace.
sadim-vpn-dialog-http-note = An HTTP proxy can read pages that do not use HTTPS. An HTTPS proxy encrypts the way to the proxy.

## Problems with a WireGuard file: sadim-vpn-wg-error-<code>

sadim-vpn-wg-error-unreadable = This file cannot be read as a WireGuard file.
sadim-vpn-wg-error-no-interface = The file has no [Interface] section.
sadim-vpn-wg-error-two-interfaces = The file has more than one [Interface] section.
sadim-vpn-wg-error-private-key = The PrivateKey is missing or not a WireGuard key.
sadim-vpn-wg-error-address = The Address is missing or not an IP address with a prefix, such as 10.0.0.2/32.
sadim-vpn-wg-error-no-dns = The file has no DNS server. Without one, site names would be looked up outside the tunnel, so { -brand-short-name } does not use it. Add a line such as DNS = 10.0.0.1 under [Interface].
sadim-vpn-wg-error-mtu = The MTU must be a number from 576 to 9000.
sadim-vpn-wg-error-no-peer = The file has no [Peer] section.
sadim-vpn-wg-error-public-key = A peer’s PublicKey is missing or not a WireGuard key.
sadim-vpn-wg-error-preshared-key = A peer’s PresharedKey is not a WireGuard key.
sadim-vpn-wg-error-endpoint = A peer’s Endpoint is missing or not a host and port.
sadim-vpn-wg-error-allowed-ips = A peer’s AllowedIPs has an entry that is not an IP address with a prefix.
sadim-vpn-wg-error-keepalive = PersistentKeepalive must be a number from 0 to 65535.
sadim-vpn-wg-warning-partial-routes = This file sends only some addresses through the tunnel. While it is in use, sites outside them do not load.

## Problems with a proxy or a name: sadim-vpn-proxy-error-<code>

sadim-vpn-proxy-error-name = Enter a name.
sadim-vpn-proxy-error-kind = Choose a type.
sadim-vpn-proxy-error-host = Enter a server name or IP address.
sadim-vpn-proxy-error-port = Enter a port from 1 to 65535.
sadim-vpn-proxy-error-username = Enter the user name for this password.
sadim-vpn-proxy-error-credentials = The user name and password can each be up to 255 characters.
sadim-vpn-proxy-error-http-credentials = For a proxy with a user name and password, choose HTTPS or SOCKS5.
sadim-vpn-save-error = The connection could not be saved. Your system’s key storage may be locked.
