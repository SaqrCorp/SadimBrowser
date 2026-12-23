# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Takes Marionette's remote-control cue off the window before a frame or a clip.

Firefox paints a red hatch across the address bar while a session is under
remote control (`:root[remotecontrol] .urlbar-background`,
browser/themes/shared/urlbar-searchbar.css), and every capture tool here drives
the browser through Marionette, so every frame would carry it. The attribute is
set by browser.js's `gRemoteControl.updateVisualCue()`; removing it here is the
only step that works in a normal build (`browser.chrome.disableRemoteControlCueForTests`
is honoured only when `Cu.isInAutomation`, which a build is not).

This lives in one file because there are three capture paths - the shield panel
and page frames, the clips, and the redesign round's screens - and a copy of
these lines in each is how one of them came to take frames with the cue on it
(2026-12-23). A new path imports `settle` instead of writing its own.

The cue is a warning that the browser is being driven, so it stays in the
product; only the frames are cleaned.
"""

# Clears the attribute in every browser window, then waits `n` frames so the
# capture is the window as painted without it. Timers, not
# requestAnimationFrame: an open panel can leave the window unpainted and rAF
# never fires.
SETTLE = """
let n = arguments[0] || 20;
const clear = () => {
  for (const win of Services.wm.getEnumerator("navigator:browser")) {
    win.document.documentElement.removeAttribute("remotecontrol");
  }
};
const tick = () => { clear(); if (--n <= 0) resolve(true); else setTimeout(tick, 40); };
tick();
// A window that is not painting never fires requestAnimationFrame; this timer is the way out.
setTimeout(() => resolve(true), 5000);
"""


def settle(mn, frames=20):
    """Clears the cue and waits `frames` of the window's frames. Call before every grab."""
    mn.run(SETTLE, frames)
