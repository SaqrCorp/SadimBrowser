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
    .description = The page gets the window: the tabs hide and the toolbar thins to one line that keeps the address. The focus button in the toolbar or Ctrl+Shift+F turns it on and off.
sadim-focus-setting-reveal-line =
    .label = Show the toolbar when the pointer reaches the top of the window
sadim-focus-setting-reveal-edge =
    .label = Show the sidebar when the pointer reaches the window’s edge
sadim-tabs-setting-spaces-rooms =
    .label = Spaces
    .description = Separate sets of tabs, each with its own name, colour and icon. The space’s name comes before your tabs; click it to change space or make a new one.

## Focus mode: the button, the reading line, its menus and the first-use hint

# The toolbar button that turns focus mode on; focus mode hides it and shows
# the leave button below in its place.
# $shortcut (String) - The key that turns focus mode on and off, as menus write it.
sadim-focus-button =
    .label = Focus mode
    .tooltiptext = Turn on focus mode ({ $shortcut })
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
# $layout (String) - "sidebar" when the tabs are in the sidebar, "horizontal" when they are above the address.
sadim-focus-hint =
    { $layout ->
        [sidebar] Focus mode is on. Move the pointer to the top of the window for your tools, or to its edge for your tabs. Press { $shortcut } to leave.
       *[horizontal] Focus mode is on. Move the pointer to the top of the window for your tabs and tools. Press { $shortcut } to leave.
    }
sadim-focus-hint-leave =
    .label = Leave focus mode
sadim-focus-hint-close =
    .label = Close
# The site's name on the focus line; a click shows the full address, selected, to edit.
sadim-focus-host =
    .title = Edit the address

## The space chip: the window's space, at the start of the row of tabs or at the top of the sidebar

# The main space's name on the chip and in its menu: the space every tab is in until the user makes other spaces.
sadim-space-main-name = Main
# $name (String) - The space's name, which the user chose.
sadim-space-chip =
    .title = Spaces
    .aria-label = Space: { $name }
sadim-space-chip-main =
    .title = Spaces
    .aria-label = Space: { sadim-space-main-name }
sadim-space-menu-main =
    .label = { sadim-space-main-name }
sadim-space-panel-list =
    .aria-label = Spaces

## The side panels' edges, which a pointer drags and the arrow keys move

sadim-panel-splitter =
    .aria-label = Resize side panel
sadim-sidebar-splitter =
    .aria-label = Resize sidebar

# In the menu the list of tabs opens on a right-click, after New Tab, and in the space's own menu.
sadim-spaces-new =
    .label = New space
    .accesskey = N
# The same words on the New space card in the chip's panel, which shows text and not a menu label.
sadim-spaces-new-name = New space
# The button beside the chip that adds a space: the plus alone, so its name is for a screen reader.
sadim-spaces-new-button =
    .aria-label = New space
# Under the address bar when one of the spaces' commands fails.
sadim-spaces-failed = Sadim could not do that. Try again, or set the spaces up from the containers in Settings.
# The button in the sidebar's head that opens a new tab: the plus alone, at the top of the strip, so its name is for a
# screen reader.
sadim-spaces-newtab-button =
    .aria-label = New tab
# In the menu a tab opens on a right-click: the spaces the tab is not in, to move it to one of them.
sadim-tabs-move-to-space =
    .label = Move to Space
    .accesskey = M
# One space in that submenu. $name (String) - the space's name.
sadim-tabs-move-to-space-item =
    .label = { $name }

## A tab's own marks (SadimTabMarks.sys.mjs): a name, an icon and a colour, from the menu a tab opens on a right-click.

# The submenu that holds them.
sadim-tab-marks =
    .label = Tab
    .accesskey = T
sadim-tab-rename =
    .label = Rename Tab…
    .accesskey = R
sadim-tab-rename-title = Rename Tab
sadim-tab-rename-text = A name for this tab. Leave it empty to go back to the page's title.
sadim-tab-icon-menu =
    .label = Icon
sadim-tab-icon-none =
    .label = No icon
sadim-tab-icon-briefcase =
    .label = Work
sadim-tab-icon-circle =
    .label = Plain
sadim-tab-icon-folder =
    .label = Folder
sadim-tab-icon-gift =
    .label = Gift
sadim-tab-icon-house =
    .label = Home
sadim-tab-icon-layers =
    .label = Layers
sadim-tab-icon-paw-print =
    .label = Pets
sadim-tab-icon-plane =
    .label = Travel
sadim-tab-icon-shopping-cart =
    .label = Shopping
sadim-tab-icon-trees =
    .label = Outdoors
sadim-tab-icon-utensils =
    .label = Food
sadim-tab-color-menu =
    .label = Colour
sadim-tab-color-none =
    .label = No colour
sadim-tab-color-blue =
    .label = Blue
sadim-tab-color-green =
    .label = Green
sadim-tab-color-orange =
    .label = Orange
sadim-tab-color-purple =
    .label = Purple
sadim-tab-color-red =
    .label = Red
sadim-tab-color-cyan =
    .label = Cyan
sadim-tab-color-yellow =
    .label = Yellow
sadim-tab-color-pink =
    .label = Pink
sadim-tab-color-gray =
    .label = Grey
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


## Wasl

# The toolbar button that opens Wasl's panel beside the page (SadimWaslPanel.initButton). It shows as pressed while
# the panel is open.
sadim-wasl-button =
    .label = Wasl
    .tooltiptext = Wasl: your messages beside the page
