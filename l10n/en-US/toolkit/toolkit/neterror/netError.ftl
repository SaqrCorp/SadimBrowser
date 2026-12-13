# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Shown when a page in a VPN scope cannot load because its connection is down
# (vpn/, patches/0071). Firefox's words speak of its own VPN service. Try again
# reloads the page, and a reload reconnects (vpn/SadimVPN.sys.mjs).

fp-neterror-vpn-error-title = Your VPN is not connected
fp-neterror-vpn-error-description = This tab loads pages only through your VPN, so this page was held back instead of loading over your own network. Try again to reconnect, or check the connection from the VPN button in the toolbar.

# The common connection error pages, in shorter and plainer words than
# Firefox's: what happened first, then what to try. Ids are Firefox's.

neterror-try-again-button-2 = Try again
    .accesskey = T
neterror-dns-not-found-title = Site not found
fp-neterror-offline-intro = { -brand-short-name } could not reach the server at <strong>{ $hostname }</strong>.
fp-neterror-offline-intro-2 = { -brand-short-name } could not find <strong>{ $hostname }</strong>. The address may be mistyped, or the site may no longer exist.
fp-neterror-net-timeout-intro = The server at <strong>{ $hostname }</strong> took too long to answer.
neterror-http-empty-response = Check the address for typing mistakes, then try again in a moment.
neterror-dns-not-found-hint-check-network-2 = Check that you are connected to the internet.
neterror-dns-not-found-hint-firewall-2 = If you are connected, check that a firewall or security program is not blocking { -brand-short-name }.
neterror-load-error-try-again = The site may be down or busy. Try again in a few minutes.
neterror-load-error-connection = If no page loads, check your computer’s network connection.
neterror-load-error-firewall = If a firewall or proxy protects your computer or network, check that it lets { -brand-short-name } reach the web.
neterror-proxy-connect-failure-settings = Check that the proxy settings are correct.
neterror-proxy-connect-failure-contact-admin = Ask your network administrator whether the proxy server is working.
neterror-net-offline = Press “Try again” to go back online and reload the page.
