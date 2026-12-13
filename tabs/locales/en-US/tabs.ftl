# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's tab layouts and spaces (tabs/ in SadimBrowser), read as
# browser/sadim/tabs.ftl.

## The tab context menu

sadim-tabs-context-vertical-on =
    .label = Turn on vertical tabs
    .accesskey = v
sadim-tabs-context-vertical-off =
    .label = Turn off vertical tabs
    .accesskey = v

## Settings, under "Browser layout"; shown only with vertical tabs

sadim-tabs-setting-address =
    .label = Address bar at the top of the sidebar
sadim-tabs-setting-compact =
    .label = Compact mode
    .description = The sidebar hides and comes back when the pointer reaches the edge of the window, or with Ctrl+Alt+C.
sadim-tabs-setting-spaces =
    .label = Spaces
    .description = Separate sets of tabs, each with its own name, colour and icon, at the bottom of the sidebar.

## The spaces switcher at the bottom of the sidebar

sadim-spaces-toolbar =
    .aria-label = Spaces
# The space every tab is in until the user makes other spaces.
sadim-space-main =
    .title = Main
    .aria-label = Main
# $name (String) - The space's name, which the user chose.
sadim-space-button =
    .title = { $name }
    .aria-label = { $name }
sadim-spaces-add =
    .title = New space
    .aria-label = New space
# The name a new space starts with. $number (Number) - its place in the list.
sadim-space-new-name = Space { $number }
sadim-space-menu-edit =
    .label = Edit space
    .accesskey = E
# Removing a space keeps its tabs; they move to the main space.
sadim-space-menu-remove =
    .label = Remove space
    .accesskey = R

## Tab groups (SadimTabGroups.sys.mjs). Firefox's own group strings are
## rewritten in l10n/en-US/browser/browser/tabbrowser.ftl.

# In the tab menu when three tabs or more are from the same site as the tab
# right-clicked. Choosing it makes a group of them, named after the site; the
# group editor opens on it, to rename or cancel it. Title case, as the menu's
# other items.
# Variables:
#   $tabCount (Number) - how many tabs, 3 or more.
#   $site (String) - the site, such as example.com.
sadim-tabs-context-group-site =
    .label = Group { $tabCount } Tabs from { $site }
    .accesskey = f

## Split view: a button at the foot of the chosen side

sadim-split-close =
    .title = Close this side
    .aria-label = Close this side
