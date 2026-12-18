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

## Settings, under "Browser layout"

sadim-focus-setting =
    .label = Focus mode
    .description = The page gets the window: the tabs hide and the toolbar thins to one line that keeps the address. Ctrl+Shift+F turns it on and off.
sadim-focus-setting-reveal-line =
    .label = Show your tabs and tools when the pointer rests on the line
# Shown only with vertical tabs.
sadim-focus-setting-reveal-edge =
    .label = Show the sidebar when the pointer rests at the window’s edge
# Shown only with vertical tabs.
sadim-tabs-setting-spaces =
    .label = Spaces
    .description = Separate sets of tabs, each with its own name, colour and icon. Right-click below your tabs and choose New space; once there are two, they show at the bottom of the sidebar.

## Focus mode: the reading line, its menus and the first-use hint

# The chip on the reading line that opens the list of tabs.
# $count (Number) - The number of tabs in this window.
# $label (String) - The same number, as the chip shows it.
sadim-focus-tabs =
    .label = { $label }
    .tooltiptext =
        { $count ->
            [one] 1 tab: show it
           *[other] { $count } tabs: show them
        }
    .aria-label =
        { $count ->
            [one] 1 tab: show it
           *[other] { $count } tabs: show them
        }
# $shortcut (String) - The key that turns focus mode on and off, as menus write it.
sadim-focus-leave =
    .label = Leave focus mode
    .tooltiptext = Leave focus mode ({ $shortcut })
sadim-focus-menu =
    .label = Focus mode
    .accesskey = o
# $shortcut (String) - The key that turns focus mode on and off, as menus write it.
sadim-focus-hint = Focus mode is on. The address stays here. Point at this line to see your tabs and tools, or press { $shortcut } to leave.
sadim-focus-hint-leave =
    .label = Leave focus mode
sadim-focus-hint-close =
    .label = Close
# The site's name on the focus line; a click shows the full address, selected, to edit.
sadim-focus-host =
    .title = Edit the address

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
# In the menu the list of tabs opens on a right-click, after New Tab, and in the switcher's menu.
sadim-spaces-new =
    .label = New space
    .accesskey = N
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
