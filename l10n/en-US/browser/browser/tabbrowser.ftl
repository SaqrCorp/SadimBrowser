# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for Firefox's tab group and split view strings
# (docs/research/tab-groups.md, "What Sadim does"). The menu names how many
# tabs it moves; closed groups are "saved", as "Save and close group" says;
# no dashes in tooltips.

tab-group-menu-closed-tab-group =
  .label = { $tabGroupName }
  .title = { $tabGroupName }, saved

tab-group-description = { $tabGroupName }, tab group
tab-group-label-tooltip-collapsed = { $tabGroupName }, folded
tab-group-label-tooltip-expanded = { $tabGroupName }, open

tab-context-move-tab-to-new-group =
    .label =
        { $tabCount ->
            [1] Add Tab to New Group
           *[other] Add { $tabCount } Tabs to New Group
        }
    .accesskey = G
tab-context-move-tab-to-group =
    .label =
        { $tabCount ->
            [1] Add Tab to Group
           *[other] Add { $tabCount } Tabs to Group
        }
    .accesskey = G

tab-context-move-tab-to-group-saved-groups =
    .label = Saved Groups

