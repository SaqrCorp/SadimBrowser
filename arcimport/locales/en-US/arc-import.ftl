# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Sadim's Arc import (arcimport/ in SadimBrowser).

# The browser Sadim imports from, in the import wizard's list of browsers.
migration-wizard-migrator-display-name-arc = Arc

# The name of an Arc space that has no title, used for its bookmark folder
# and its container.
# Variables:
#   $number (Number) - The space's position among the profile's spaces.
sadim-arc-untitled-space = Space { $number }

## The import wizard (browser/components/migration/content/migration-wizard.mjs,
## patches/0143 and 0144), when importing from Arc.

# A checkbox in the list of data to import, beside Bookmarks, Saved passwords
# and Browsing history, and the name of its line while importing. Each Arc
# space becomes a container with its pinned tabs and its folders as tab groups.
sadim-arc-spaces-option-label = Spaces and pinned tabs

# One item in the line that sums up what will be imported, for example
# "Bookmarks, history and 5 spaces (14 pinned tabs, 7 folders)". The wizard
# makes the first item start with a capital letter.
# Variables:
#   $spaces (Number) - The Arc spaces in the selected profile.
#   $tabs (Number) - The tabs in those spaces' pinned sections, in folders or not.
#   $folders (Number) - The folders in those pinned sections, at any depth.
sadim-arc-list-spaces-label =
    { $spaces ->
        [one] { $spaces } space
       *[other] { $spaces } spaces
    } ({ $tabs ->
        [one] { $tabs } pinned tab
       *[other] { $tabs } pinned tabs
    }, { $folders ->
        [0] no folders
        [one] { $folders } folder
       *[other] { $folders } folders
    })

# Under "Spaces and pinned tabs" when the import is done and no folder became
# a tab group. Each variable is selected on once: Firefox's build merges a
# translation's selectors into one tree (moz.l10n), which loses a variable
# selected on twice.
# Variables:
#   $spaces (Number) - The spaces imported, each as a container.
#   $pinnedTabs (Number) - The tabs opened as pinned tabs.
sadim-arc-progress-success-spaces =
    { $spaces ->
        [one] { $spaces } space
       *[other] { $spaces } spaces
    }: { $pinnedTabs ->
        [0] no pinned tabs
        [one] { $pinnedTabs } pinned tab
       *[other] { $pinnedTabs } pinned tabs
    }

# Under "Spaces and pinned tabs" when the import is done and folders became
# tab groups.
# Variables:
#   $spaces (Number) - The spaces imported, each as a container.
#   $pinnedTabs (Number) - The tabs opened as pinned tabs.
#   $groupedTabs (Number) - The tabs opened in tab groups.
#   $groups (Number) - The tab groups made from Arc's folders, at least 1.
sadim-arc-progress-success-spaces-groups =
    { $spaces ->
        [one] { $spaces } space
       *[other] { $spaces } spaces
    }: { $pinnedTabs ->
        [0] no pinned tabs
        [one] { $pinnedTabs } pinned tab
       *[other] { $pinnedTabs } pinned tabs
    }, { $groupedTabs ->
        [one] { $groupedTabs } tab
       *[other] { $groupedTabs } tabs
    } in { $groups ->
        [one] { $groups } tab group
       *[other] { $groups } tab groups
    }

# Under "Spaces and pinned tabs" when the import is done and more tabs were
# found than one import opens. The bookmarks hold every tab.
# Variables:
#   $spaces (Number) - The spaces imported.
#   $opened (Number) - The tabs opened.
#   $skipped (Number) - The tabs not opened, which are only in bookmarks.
sadim-arc-progress-success-spaces-limit =
    { $spaces ->
        [one] { $spaces } space
       *[other] { $spaces } spaces
    }: { $opened ->
        [one] { $opened } tab opened
       *[other] { $opened } tabs opened
    }, { $skipped } more only in bookmarks

# Under "Spaces and pinned tabs" when every tab of the spaces is still open
# from an earlier import, so nothing new opened.
sadim-arc-progress-already-open = Already open from an earlier import

# Under "Spaces and pinned tabs" when the spaces could not be opened.
sadim-arc-progress-error = Could not open the spaces
