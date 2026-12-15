# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's memory, energy and data savers: Settings, Performance, the dialog of
# sites that stay active, and what a screen reader hears on an unloaded tab.
# Arabic: ../ar/performance.ftl.

## Memory saver

sadim-memory-saver =
    .label = Unload tabs you have not used for a while
    .description = An unloaded tab gives back its memory and keeps its place, title and scroll position. Select it to load it again.

sadim-memory-saver-timeout =
    .label = Unload after

sadim-memory-saver-timeout-15 =
    .label = 15 minutes
sadim-memory-saver-timeout-30 =
    .label = 30 minutes
sadim-memory-saver-timeout-60 =
    .label = 1 hour
sadim-memory-saver-timeout-120 =
    .label = 2 hours
sadim-memory-saver-timeout-240 =
    .label = 4 hours
sadim-memory-saver-timeout-360 =
    .label = 6 hours
sadim-memory-saver-timeout-720 =
    .label = 12 hours

# Variables:
#   $count (number) - How many sites are on the list
sadim-memory-saver-exceptions =
    .label = Sites that stay active
    .description =
        { $count ->
            [0] No sites yet
            [one] { $count } site
           *[other] { $count } sites
        }

sadim-memory-saver-exceptions-window =
    .title = Sites that stay active
sadim-memory-saver-exceptions-desc = Tabs from these sites are never unloaded to save memory. Pinned tabs, and tabs that play sound, use the camera or microphone, or may show notifications, always stay active too.

# Read by screen readers on a tab that was unloaded, by Sadim or by the user.
sadim-tab-unloaded = Unloaded to save memory

## Energy saver

sadim-energy-saver =
    .label = Save energy on battery
    .description = Lowers the frame rate to 30 a second, slows timers in background tabs and turns off the window’s animations.

sadim-energy-saver-mode =
    .aria-label = When to save energy

# Variables:
#   $percent (number) - The battery level, from 0 to 100
sadim-energy-saver-mode-low-battery =
    .label = When the battery is at { $percent }% or lower
sadim-energy-saver-mode-unplugged =
    .label = Whenever the computer is unplugged

# Variables:
#   $percent (number) - The battery level, from 0 to 100
sadim-energy-saver-status-on =
    .label = Saving energy now: the battery is at { $percent }% and not charging.
sadim-energy-saver-status-plugged-in =
    .label = Not saving energy now: the computer is plugged in.
# Variables:
#   $percent (number) - The battery level, from 0 to 100
#   $threshold (number) - The level at which saving starts
sadim-energy-saver-status-waiting =
    .label = Not saving energy now. It starts when the battery reaches { $threshold }%.

## Data saver

sadim-data-saver =
    .label = Use less data
    .description = Videos and sounds wait until you play them, animated pictures play once, and nothing is downloaded or connected to before you open it. Pages and their pictures load as usual.
