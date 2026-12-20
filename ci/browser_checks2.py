#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""
The four checks the dev1 review asked for that only a running build can settle,
beside tabs/tests/check_browser.py: moving several selected tabs at once, a tab
that sits in a tab group, a page that swaps its favicon by script and then has
its mark cleared, and the deck animation at real frame rates.

Each check prints one CHECK line saying what it asserts, then PASS or FAIL, and
saves the screenshots it took. The exit code is the number of failures.

  python3 ci/browser_checks.py --binary <sadim>/sadim --geckodriver <path>

Needs selenium and a display (Xvfb). It uses a new temporary profile and changes
nothing else. It is not part of the product tree: it lives on the scratch branch
that runs it, against a build that already exists on a draft release.
"""
import argparse
import base64
import http.server
import os
import socketserver
import struct
import sys
import threading
import time
import zlib

from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service

OUT = os.environ.get("RESULTS", "results")
failures = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail and not ok else ""), flush=True)
    if not ok:
        failures.append(name)


def asserts(name, what):
    print(f"CHECK {name} asserts: {what}", flush=True)


def chrome(d, script, *args):
    with d.context(d.CONTEXT_CHROME):
        return d.execute_script(script, *args)


def wait(d, script, timeout=8, *args):
    end = time.time() + timeout
    while time.time() < end:
        if chrome(d, script, *args):
            return True
        time.sleep(0.05)
    return False


def shot(d, name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".png")
    try:
        d.save_screenshot(path)
        print("SHOT " + path, flush=True)
    except Exception as error:  # a screenshot is evidence, never a failure of the check
        print(f"SHOT FAILED {name}: {error}", flush=True)


def png(rgb):
    """A 16 by 16 PNG of one colour, so the two favicons are visibly different."""
    width = height = 16
    raw = b"".join(b"\x00" + bytes(rgb) * width for _ in range(height))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw))
        + chunk(b"IEND", b"")
    )


PAGE = b"""<!doctype html><meta charset="utf-8"><title>favicon swap</title>
<link rel="icon" href="/icon1.png">
<p>The favicon swaps by script once the page has settled.</p>
<script>
  setTimeout(() => {
    document.querySelector('link[rel="icon"]').href = '/icon2.png';
  }, 700);
</script>
"""


def serve():
    """A page on 127.0.0.1 whose favicon swaps by script, with the two icons beside it."""
    routes = {"/page.html": (b"text/html", PAGE), "/icon1.png": (b"image/png", png((220, 40, 40))),
              "/icon2.png": (b"image/png", png((40, 90, 220)))}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            body, mime = routes.get(self.path, (b"not found", b"text/plain"))
            self.send_response(200 if self.path in routes else 404)
            self.send_header("Content-Type", mime.decode())
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    server = socketserver.TCPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, server.server_address[1]


SPACES_MODULE = "moz-src:///browser/components/sadimtabs/SadimSpaces.sys.mjs"


def import_modules(d):
    """The window has no SadimSpaces until a script imports it, as tabs/tests/check_browser.py does first.

    Attempt 3 of this job died on exactly that: ReferenceError: SadimSpaces is not defined.
    """
    chrome(
        d,
        """window.SadimSpaces = ChromeUtils.importESModule(arguments[0]).SadimSpaces;
           return typeof SadimSpaces.list == 'function';""",
        SPACES_MODULE,
    )


def spaces_setup(d):
    """Spaces on, one space to move tabs into, and the window back in main."""
    info = chrome(
        d,
        """let list = SadimSpaces.list();
           let id = list.length > 1 ? list[1].userContextId
                  : SadimSpaces.add({name: 'Checks', color: 'green', icon: 'briefcase'});
           SadimSpaces.switchTo(window, 0);
           return {id, enabled: SadimSpaces.list().length};""",
    )
    return info["id"]


def open_tabs(d, urls):
    return chrome(d, "return arguments[0].map(u => gBrowser.addTrustedTab(u).linkedBrowser.browserId)", urls)


def tab_state(d):
    return chrome(
        d,
        """return gBrowser.tabs.map(t => ({url: (t.linkedBrowser && t.linkedBrowser.currentURI && t.linkedBrowser.currentURI.spec) || '',
                                          space: t.userContextId, group: t.group ? (t.group.label || 'group') : null,
                                          selected: t == gBrowser.selectedTab, hidden: t.hidden}));""",
    )


def check_multi_select_move(d, space):
    name = "moving several selected tabs at once"
    asserts(
        name,
        "with three tabs selected at once, the tab menu's Move to space item moves all three into the target space, "
        "in their original order, and leaves none of them behind in the space they came from",
    )
    urls = ["about:blank#one", "about:blank#two", "about:blank#three"]
    open_tabs(d, urls)
    selected = chrome(
        d,
        """let tabs = gBrowser.tabs.slice(-3);
           gBrowser.selectedTab = tabs[0];
           for (const t of tabs.slice(1)) { gBrowser.addToMultiSelectedTabs(t); }
           return gBrowser.selectedTabs.length;""",
    )
    check("three tabs are selected at once", selected == 3, str(selected))
    menu = chrome(
        d,
        """// SadimSpaces reads win.gBrowser.contextTab (tabs/SadimSpaces.sys.mjs, addToMenu), not TabContextMenu's.
           gBrowser.contextTab = gBrowser.selectedTabs[0];
           TabContextMenu.contextTab = gBrowser.selectedTabs[0];
           document.getElementById('tabContextMenu').dispatchEvent(new Event('popupshowing'));
           let menu = document.getElementById('context_sadimMoveToSpace');
           let popup = document.getElementById('sadimMoveToSpacePopup');
           return {shown: !!menu && !menu.hidden, choices: popup ? popup.children.length : 0};""",
    )
    check("the tab menu offers a space to move to", menu["shown"] and menu["choices"] == 1, str(menu))
    if not (menu["shown"] and menu["choices"]):
        shot(d, "1-multi-select-move-no-menu")
        return
    chrome(d, "document.getElementById('sadimMoveToSpacePopup').children[0].doCommand(); return true")
    moved = wait(d, "return gBrowser.tabs.filter(t => t.userContextId == arguments[0]).length == 3", 25, space)
    state = chrome(
        d,
        """let here = gBrowser.tabs.filter(t => t.userContextId == arguments[0])
                        .map(t => (t.linkedBrowser && t.linkedBrowser.currentURI && t.linkedBrowser.currentURI.spec) || '');
           let left = gBrowser.tabs.filter(t => t.userContextId == 0 &&
                        /blank#/.test((t.linkedBrowser && t.linkedBrowser.currentURI && t.linkedBrowser.currentURI.spec) || '')).length;
           return {here, left};""",
        space,
    )
    check("all three tabs arrive in the space", moved and state["here"] == urls, str(state))
    check("none of the three stays behind", state["left"] == 0, str(state))
    shot(d, "1-multi-select-move")


def check_tab_in_group(d, space):
    name = "a tab that sits in a tab group"
    asserts(
        name,
        "a tab that sits in a tab group keeps that group, by its label, when it moves to another space, and the "
        "group's other tabs stay in the space it left",
    )
    urls = ["about:blank#group-one", "about:blank#group-two", "about:blank#group-three"]
    open_tabs(d, urls)
    made = chrome(
        d,
        """let tabs = gBrowser.tabs.slice(-3);
           let group = gBrowser.addTabGroup(tabs, {insertBefore: tabs[0], isUserTriggered: true,
                                                   telemetryUserCreateSource: gBrowser.TabMetrics.METRIC_SOURCE.UNKNOWN});
           group.label = 'Checks';
           gBrowser.selectedTab = tabs[0];
           return {tabs: group.tabs.length, label: group.label};""",
    )
    check("a group of three tabs exists", made["tabs"] == 3, str(made))
    shot(d, "2-tab-group-before")
    chrome(
        d,
        """let tab = gBrowser.tabs.find(t => ((t.linkedBrowser && t.linkedBrowser.currentURI &&
                   t.linkedBrowser.currentURI.spec) || '') == arguments[0]);
           SadimSpaces.moveToSpace(window, tab, arguments[1]).then(() => window.__moved = 'done')
             .catch(e => window.__moved = String(e));
           return true""",
        urls[0], space,
    )
    wait(d, "return !!window.__moved", 25)
    outcome = chrome(
        d,
        """let moved = gBrowser.tabs.find(t => t.userContextId == arguments[0] &&
                     ((t.linkedBrowser && t.linkedBrowser.currentURI && t.linkedBrowser.currentURI.spec) || '') == arguments[1]);
           let stayed = gBrowser.tabs.filter(t => t.userContextId == 0 && t.group &&
                     /blank#group-/.test((t.linkedBrowser && t.linkedBrowser.currentURI && t.linkedBrowser.currentURI.spec) || ''));
           return {moved: window.__moved, found: !!moved, group: moved && moved.group ? (moved.group.label || 'group') : null,
                   stayed: stayed.length};""",
        space, urls[0],
    )
    check("the tab arrives in the other space", outcome["found"], str(outcome))
    check("it is still in its tab group, under the same label", outcome["group"] == "Checks", str(outcome))
    check("the group's other two tabs stay where they were", outcome["stayed"] == 2, str(outcome))
    shot(d, "2-tab-group-after")


def check_favicon_mark(d, port):
    name = "a page that swaps its favicon by script, then has its mark cleared"
    asserts(
        name,
        "after a page swaps its favicon by script, a tab mark stands where the favicon was, and clearing the mark "
        "brings back the favicon the page has now, not the one it had before the swap",
    )
    chrome(d, "SadimSpaces.switchTo(window, 0); return true")
    url = f"http://127.0.0.1:{port}/page.html"
    # A tab of its own, opened the way a person opens one, then wait for the page and for its icon: the first attempt
    # at this looked for the icon before the page had loaded, and the premise was never set up.
    chrome(d, "window.__fav = gBrowser.addTrustedTab(arguments[0]); gBrowser.selectedTab = window.__fav; return true", url)
    loaded = wait(d, "let t=window.__fav; return !!t && t.linkedBrowser.currentURI && t.linkedBrowser.currentURI.spec == arguments[0]", 20, url)
    check("the page loads", loaded, chrome(d, "return (window.__fav?.linkedBrowser?.currentURI?.spec) || ''"))
    swapped = wait(
        d,
        "let t = window.__fav; return !!t && !!t.linkedBrowser.mIconURL && /icon2\\.png/.test(t.linkedBrowser.mIconURL)",
        25,
    )
    before = chrome(d, "return (window.__fav.iconImage || {}).src || window.__fav.linkedBrowser.mIconURL || ''")
    icon_url = chrome(d, "return window.__fav.linkedBrowser.mIconURL || ''")
    check("the page's swapped favicon is the tab's icon", swapped and "icon2.png" in before, f"{before} | iconURL {icon_url}")
    shot(d, "3-favicon-swapped")
    marked = chrome(
        d,
        """let m = ChromeUtils.importESModule('moz-src:///browser/components/sadimtabs/SadimTabMarks.sys.mjs');
           let tab = window.__fav;
           m.SadimTabMarks.setIcon(window, tab, 'gift');
           let img = tab.iconImage || tab.querySelector('.tab-icon-image');
           return {src: img ? img.src : '', mark: tab.hasAttribute('sadim-tab-icon')};""",
    )
    # The mark is the build's own icon, a chrome:// URL under sadim/tabs/icons, not a data: URL: the first attempt
    # asserted data: and failed a mark that was set correctly.
    check(
        "the mark stands where the favicon was",
        marked["mark"] and "/sadim/tabs/icons/gift" in marked["src"],
        str(marked),
    )
    shot(d, "3-mark-set")
    cleared = chrome(
        d,
        """let m = ChromeUtils.importESModule('moz-src:///browser/components/sadimtabs/SadimTabMarks.sys.mjs');
           let tab = window.__fav;
           m.SadimTabMarks.setIcon(window, tab, null);
           let img = tab.iconImage || tab.querySelector('.tab-icon-image');
           return {src: img ? img.src : '', mark: tab.hasAttribute('sadim-tab-icon'),
                   iconURL: tab.linkedBrowser.mIconURL || ''};""",
    )
    check("clearing the mark brings the page's current favicon back", "icon2.png" in cleared["src"], str(cleared))
    check("and the mark's own attribute is gone", not cleared["mark"], str(cleared))
    shot(d, "3-mark-cleared")
    chrome(d, "gBrowser.removeTab(window.__fav, {animate: false}); return true")


DECK_INSTRUMENT = """
let panels = document.getElementById('tabbrowser-tabpanels');
window.__deck = {frames: [], switchAt: 0, from: gBrowser.selectedTab.userContextId};
window.__deck.switchAt = performance.now();
const sel = () => gBrowser.selectedTab.userContextId;
const sample = () => {
  let animations = panels.getAnimations();
  let first = animations[0];
  window.__deck.frames.push({
    t: performance.now(),
    sel: sel(),
    count: animations.length,
    duration: first ? first.effect.getTiming().duration : null,
    easing: first ? first.effect.getTiming().easing : null,
    currentTime: first ? first.currentTime : null,
    startTime: first ? first.startTime : null,
    // every animation on the deck, so the arrival can be found rather than guessed
    anims: animations.map(a => ({duration: a.effect.getTiming().duration,
                                 easing: a.effect.getTiming().easing,
                                 startTime: a.startTime, currentTime: a.currentTime})),
    translate: getComputedStyle(panels).translate,
  });
};
const tick = () => { sample(); if (window.__deck.frames.length < 240) requestAnimationFrame(tick); };
requestAnimationFrame(tick);
return true;
"""


def deck_run(d, target, stall_ms=0):
    """One space switch, sampled every frame from inside the window."""
    chrome(d, DECK_INSTRUMENT)
    chrome(
        d,
        """let until = performance.now() + arguments[1];
           SadimSpaces.switchTo(window, arguments[0]);
           if (arguments[1] > 0) { let end = performance.now() + arguments[1]; while (performance.now() < end) {} }
           return true""",
        target, stall_ms,
    )
    wait(d, "return window.__deck.frames.length > 20 && gBrowser.selectedTab.userContextId == arguments[0]", 10, target)
    time.sleep(0.4)
    return chrome(d, "return window.__deck")


def analyse(deck, target):
    """What the timeline says: the leave's length, where the swap landed, and the arrival."""
    frames = deck["frames"]
    swap = next((i for i, f in enumerate(frames) if f["sel"] == target), None)
    leave = next((f for f in frames if f["count"] and f["duration"]), None)
    if swap is None or leave is None:
        return {"swap": swap, "leave": leave, "frames": len(frames)}
    after = [f for f in frames[swap:] if f.get("count")]
    arrival = next((f for f in after if len(f.get("anims") or []) > 1), None)
    last_before = frames[swap - 1] if swap else None
    return {
        "swap": swap,
        "frames": len(frames),
        "leave": {"duration": leave["duration"], "easing": leave["easing"]},
        "leave_start": leave["startTime"],
        "last_before_swap": {"currentTime": last_before["currentTime"] if last_before else None,
                             "count": last_before["count"] if last_before else None},
        "at_swap": {"t": frames[swap]["t"], "currentTime": frames[swap]["currentTime"], "count": frames[swap]["count"]},
        "arrival": {"t": arrival["t"], "startTime": (arrival.get("anims") or [{}])[1].get("startTime"),
                    "easing": (arrival.get("anims") or [{}])[1].get("easing"),
                    "duration": (arrival.get("anims") or [{}])[1].get("duration")} if arrival else None,
        "gap_ms": (arrival["t"] - frames[swap]["t"]) if arrival else None,
        "final_translate": frames[-1]["translate"],
        "switch_at": deck["switchAt"],
    }


def check_deck(d, space):
    name = "the deck animation at real frame rates"
    asserts(
        name,
        "switching space animates the tab deck with one leave on a cubic-bezier(0.4, 0, 1, 1) ease-in, the tabs "
        "swap only once that leave has finished (also when the main thread stalls in the middle of it), the arrival "
        "starts within one frame of the swap, and the deck ends at rest with no offset left",
    )
    chrome(d, "Services.prefs.setBoolPref('sadim.spaces.motion', true); window.gReduceMotion = false; return true")
    chrome(d, "SadimSpaces.switchTo(window, 0); return true")
    time.sleep(0.5)
    deck = deck_run(d, space)
    seen = analyse(deck, space)
    print("TIMELINE switch to space: " + str(seen), flush=True)
    check("the deck is animated, on one leaving animation", bool(seen.get("leave")), str(seen.get("leave")))
    if seen.get("leave"):
        check(
            "the leave is the ease-in the code names",
            seen["leave"]["easing"] == "cubic-bezier(0.4, 0, 1, 1)",
            str(seen["leave"]),
        )
        duration = seen["leave"]["duration"]
        before = seen.get("last_before_swap") or {}
        at = seen.get("at_swap") or {}
        check(
            "the tabs swap when the leave ends, not during it",
            before.get("currentTime") is not None and at.get("currentTime") is not None
            and before["currentTime"] < duration <= at["currentTime"] + 1,
            f"leave {duration} ms, last frame before the swap {before}, at the swap {at}",
        )
        check(
            "the arrival starts within one frame of the swap",
            seen.get("gap_ms") is not None and seen["gap_ms"] <= 34,
            str(seen.get("gap_ms")),
        )
        check("the deck ends at rest", (seen.get("final_translate") or "none") in ("none", "0px"), str(seen.get("final_translate")))
    shot(d, "4-deck-after-switch")

    # The same switch with the main thread stalled for 120 ms right after it starts: a swap on a timer would fire at
    # the first frame the thread comes back, whatever the animation was doing; a swap hung off the animation waits.
    chrome(d, "SadimSpaces.switchTo(window, 0); return true")
    time.sleep(0.5)
    stalled = deck_run(d, space, stall_ms=120)
    seen_stalled = analyse(stalled, space)
    print("TIMELINE switch with a 120 ms stall: " + str(seen_stalled), flush=True)
    if seen_stalled.get("leave") and seen_stalled.get("at_swap"):
        duration = seen_stalled["leave"]["duration"]
        at = seen_stalled["at_swap"]
        check(
            "with the main thread stalled, the swap still waits for the leave to end",
            at.get("currentTime") is not None and at["currentTime"] >= duration - 1,
            f"leave {duration} ms, at the swap {at}",
        )
    else:
        check("with the main thread stalled, the switch still completes", False, str(seen_stalled))
    shot(d, "4-deck-after-stalled-switch")


def guarded(name, fn, *args):
    """One check raising is a failed check, not the end of the run: attempt 4 died in the first one and never
    reached the other three."""
    try:
        fn(*args)
    except Exception as error:  # noqa: BLE001 - the point is to keep going and say what happened
        check(name + " ran to the end", False, f"{type(error).__name__}: {error}")


def run(d):
    import_modules(d)
    space = spaces_setup(d)
    check("a second space exists to move tabs into", space not in (0, None), str(space))
    guarded("moving several selected tabs at once", check_multi_select_move, d, space)
    guarded("a tab that sits in a tab group", check_tab_in_group, d, space)
    server, port = serve()
    try:
        guarded("a page that swaps its favicon by script", check_favicon_mark, d, port)
    finally:
        server.shutdown()
    guarded("the deck animation at real frame rates", check_deck, d, space)
    return len(failures)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--binary", required=True)
    parser.add_argument("--geckodriver", default="geckodriver")
    parser.add_argument("--locale", default="en-US")
    args = parser.parse_args()
    options = Options()
    options.binary_location = args.binary
    options.set_preference("intl.locale.requested", args.locale)
    options.set_preference("browser.aboutwelcome.enabled", False)
    service = Service(args.geckodriver, service_args=["--allow-system-access"])
    d = webdriver.Firefox(options=options, service=service)
    try:
        d.set_window_rect(0, 0, 1440, 900)
        time.sleep(2)
        failures_count = run(d)
        print(f"RESULT {failures_count} failing check(s)", flush=True)
        sys.exit(failures_count)
    finally:
        d.quit()


if __name__ == "__main__":
    main()
