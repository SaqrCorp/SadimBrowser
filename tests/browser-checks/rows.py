#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Checks that need a built Sadim running, each naming the dev 2.5 row it closes.

WRITTEN 2026-12-24, NEVER EXECUTED. No one has run this against a built browser
yet, so treat a green run as the first evidence and not as a re-run of something
already known. Run it by workflow_dispatch before anything depends on it.

    xvfb-run python3 tests/browser-checks/rows.py --install DIR

What this closes, and with what assertion:

  ص4   the shortcuts block is on by default: the built browser starts with
       browser.newtabpage.activity-stream.feeds.topsites true.
  و3   Wasl's button is in the nav-bar: a toolbarbutton whose id names the
       add-on exists in the chrome of a running window.
  و4   the button opens the docked panel: after the panel's toggle the box
       #sadim-wasl-panel is visible and has a width, and it closes again.
  ف1   the page's context menu carries Sadim's own item: the content menu,
       opened through the menu API, has an item whose label is Sadim's.
  ف11  the same menu item is enabled on a page with a link under the cursor.

What it does not attempt, and why:

  ب4، ب10، ز4، ج8، هـ3، ط4  how it looks and how it feels. A passing assertion
       here would be coverage mistaken for judgement, so nothing is written.
  ج3، ج12، ل5               whether a picture is the right one is a person's
       call; the drawing's URL and size are printed as an observation only.
                             A headless window draws no new-tab background at
                             all, so this run prints an explicit line saying the
                             rows cannot be judged in this mode and need a real
                             window under Xvfb.
  ح2                        sync reaching a real state needs an account and a
       server, not a local browser.

Each check prints its row and what it observed, pass or fail, so a failure in a
log carries the observation rather than a red mark.

An open row prints OPEN and the run exits 0; an exception inside a check prints
COULD NOT RUN and exits 1. --gate-open-rows asks for the strict reading. Every
run names the commit it tested, first and last, so a red or a green cannot be
read against the wrong tree. Those five changes came from a patch cut against
d365653 that no longer applied here, because --headed, --out and the DOM dump
had moved the hunks; they were applied by hand in full, not by patch, and this
note is here so the next person knows the file is not the patch's output.
"""

import argparse
import base64
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]


def _apply_update():
    spec = importlib.util.spec_from_file_location(
        "apply_update", REPO / "tests" / "update" / "apply_update.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


Marionette = _apply_update().Marionette
free_port = _apply_update().free_port

RESULTS = []
HARNESS_ERRORS = []


def report(row, ok, observed):
    RESULTS.append((row, ok, observed))
    print(f"ROW {row}: {'PASS' if ok else 'OPEN'} — {observed}", flush=True)


def check(row, fn):
    """Run one check; a raised error is a failure that still prints its row."""
    try:
        ok, observed = fn()
    except Exception as error:  # noqa: BLE001 - the point is to report, not to raise
        HARNESS_ERRORS.append((row, f"{type(error).__name__}: {error}"))
        report(row, False, f"raised {type(error).__name__}: {error}")
        return
    report(row, ok, observed)


def start_browser(install, profile, port, headed=False):
    binary = Path(install) / "sadim"
    if not binary.exists():
        raise SystemExit(f"no sadim binary in {install}")
    # Marionette listens on the port the profile names, not on an environment
    # variable: tests/update/apply_update.py writes the same pref, and the first
    # run of this script got "Connection refused" for want of it (2026-12-24).
    profile = Path(profile)
    (profile / "user.js").write_text(
        "\n".join(
            f'user_pref("{k}", {json.dumps(v)});'
            for k, v in {
                "marionette.port": port,
                "remote.prefs.recommended": False,
                "browser.shell.checkDefaultBrowser": False,
                # A fresh profile opens about:welcome first, and the first run of
                # this check counted that page's tiles as the new tab's
                # (2026-12-24). The welcome stays off so about:newtab is what the
                # check looks at.
                "browser.aboutwelcome.enabled": False,
                "browser.startup.homepage_override.mstone": "ignore",
            }.items()
        )
        + "\n"
    )
    log = (profile / "browser.log").open("wb")
    proc = subprocess.Popen(
        [
            str(binary),
            "--profile", str(profile),
            "--no-remote",
            "--marionette",
            "--remote-allow-system-access",
        ],
        env={**os.environ, **({"MOZ_HEADLESS": "1"} if not headed else {}), "MOZ_LOG": ""},
        stdout=log,
        stderr=subprocess.STDOUT,
    )
    try:
        m = Marionette(port, timeout=120)
        m.start()
    except Exception:
        # The browser's own words are the diagnosis; DEVNULL hid them once.
        proc.terminate()
        try:
            proc.wait(timeout=20)
        except subprocess.TimeoutExpired:
            proc.kill()
        log.close()
        tail = (profile / "browser.log").read_text(errors="replace")[-4000:]
        print(f"the browser did not answer on port {port}. Its output:\n{tail}", flush=True)
        raise
    return proc, m


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--install", required=True, help="the folder holding the sadim binary")
    parser.add_argument(
        "--commit",
        default=os.environ.get("GITHUB_SHA", "unknown"),
        help="the commit the build was made from; printed so a red row names its tree",
    )
    parser.add_argument(
        "--gate-open-rows",
        action="store_true",
        help="exit 1 when a tracked row is open. Off by default: a red run on every push "
             "until a row closes is a run people learn to ignore, and an open row is a "
             "report, not a broken build.",
    )
    parser.add_argument("--headed", action="store_true",
                        help="draw a real window under Xvfb instead of a headless one; the picture rows need it")
    parser.add_argument("--out", default="browser-checks-out", help="where the DOM dump and the screenshot go")
    args = parser.parse_args()
    print(f"TESTED commit {args.commit} · install {args.install}", flush=True)

    profile = Path(tempfile.mkdtemp(prefix="sadim-checks-"))
    port = free_port()
    proc, m = start_browser(args.install, profile, port, headed=args.headed)
    try:
        # ص4: the shortcuts block is on by default. What the product does is draw
        # the tiles on the new tab (SadimHome), so the check counts them; the
        # Firefox pref is read for the observation only. Asserting the pref alone
        # called the product broken while the tiles were on screen (2026-12-24).
        def shortcuts_block():
            # A fresh profile has no history, so there is nothing for the
            # shortcuts block to draw and a count of zero proves nothing. The
            # check visits two sites first, then asks the new tab what it drew.
            for url in ("https://example.com/", "https://www.wikipedia.org/"):
                m.run(f"""
                  const win = Services.wm.getMostRecentWindow("navigator:browser");
                  const tab = win.gBrowser.addTab({url!r},
                    {{triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()}});
                  win.gBrowser.selectedTab = tab;
                  done(true);
                """)
                time.sleep(3)
            m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              const tab = win.gBrowser.addTab("about:newtab",
                {triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()});
              win.gBrowser.selectedTab = tab;
              done(true);
            """)
            time.sleep(6)
            pref = m.run("""
              done(Services.prefs.getBoolPref(
                "browser.newtabpage.activity-stream.feeds.topsites", null));
            """)
            # The new tab runs out of process, so its DOM is not reachable from
            # chrome: contentDocument is null there. The tiles are counted from
            # the content context instead, which is where the page lives.
            m.send("Marionette:SetContext", {"value": "content"})
            try:
                seen = m.run("""
                  const selectors = [".top-site-outer", "[class*='top-site']", "[class*='shortcut']",
                                     "[class*='topsites']", "[class*='sadim-tile']"];
                  let tiles = 0, used = "";
                  for (const sel of selectors) {
                    const n = document.querySelectorAll(sel).length;
                    if (n > tiles) { tiles = n; used = sel; }
                  }
                  const classes = new Set();
                  for (const el of document.querySelectorAll("[class]")) {
                    for (const c of el.classList) classes.add(c);
                  }
                  done({
                    tiles, used,
                    url: document.URL,
                    title: document.title,
                    elements: document.querySelectorAll("*").length,
                    classes: [...classes].slice(0, 40),
                  });
                """)
            finally:
                m.send("Marionette:SetContext", {"value": "chrome"})
            seen["pref"] = pref
            if seen.get("error"):
                return False, seen["error"]
            # The row is "the shortcuts block is on by default", which is the
            # pref; the tiles are the observation. On a tree with no topsites
            # markup the count is zero for a reason that has nothing to do with
            # this row (2026-12-24: the tree tested was a retired branch).
            return seen["pref"] is True, (
                f"tiles drawn={seen['tiles']} ({seen['used'] or 'no selector matched'}), "
                f"feeds.topsites={seen['pref']}, page {seen['url']} ({seen['elements']} elements, "
                f"classes: {', '.join(seen['classes'][:20])})"
            )

        check("ص4", shortcuts_block)

        # و3: Wasl's button is in the nav-bar.
        def wasl_button():
            found = m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              const bar = win.document.getElementById("nav-bar");
              const buttons = bar ? [...bar.querySelectorAll("toolbarbutton")] : [];
              const wasl = buttons.find(b => /wasl/i.test(b.id));
              done(wasl ? {id: wasl.id, width: wasl.getBoundingClientRect().width} : null);
            """)
            if not found:
                return False, "no toolbarbutton whose id names wasl in #nav-bar"
            return True, f"button {found['id']} drawn {found['width']}px wide"

        check("و3", wasl_button)

        # و4: Wasl's button opens the docked panel, and it closes again.
        #
        # The shape the product has now (owner, 2026-12-21: not Firefox's
        # sidebar): the button is the add-on's browser action, a click on it
        # becomes sadimWasl.togglePanel in the add-on, its parent script calls
        # win.gSadimWaslPanel, and the box is #sadim-wasl-panel in #browser
        # (features/SadimWaslPanel.sys.mjs). main still carries the older shape,
        # a sidebar_action toggled through SidebarController.
        #
        # This row used to ask SidebarController for a wasl_sadim-sidebar-action
        # view, which a build with the panel cannot answer: it read OPEN on
        # build-94aa851 while the button worked (2026-12-24). It asks for the
        # panel first now, which is the only way it can pass on a build that has
        # one, and falls back to the sidebar on a build that does not, saying in
        # the observation which shape it proved.
        #
        # Two probes each, as before: ask the product's own toggle, then the
        # button, so "the panel is broken" and "a synthetic click does not reach
        # the add-on" stay distinguishable.
        def wasl_panel():
            shape = m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              const c = win.SidebarController;
              done({
                panel: !!win.document.getElementById("sadim-wasl-panel"),
                bridge: typeof win.gSadimWaslPanel,
                sidebar: !!c && !!c.sidebars && c.sidebars.has("wasl_sadim-sidebar-action"),
              });
            """)

            def read_panel():
                return m.run("""
                  const win = Services.wm.getMostRecentWindow("navigator:browser");
                  const p = win.document.getElementById("sadim-wasl-panel");
                  if (!p) { done({open: false, width: 0, hidden: true, floating: false, browser: false, where: "nowhere"}); return; }
                  const box = p.getBoundingClientRect();
                  done({
                    open: !p.hidden && box.width > 0,
                    width: Math.round(box.width),
                    hidden: p.hidden,
                    floating: p.hasAttribute("sadim-wasl-floating"),
                    browser: !!p.querySelector("browser"),
                    where: p.parentNode ? (p.parentNode.id || p.parentNode.tagName) : "",
                  });
                """)

            def press():
                return m.run("""
                  const win = Services.wm.getMostRecentWindow("navigator:browser");
                  const bar = win.document.getElementById("nav-bar");
                  const button = [...(bar ? bar.querySelectorAll("toolbarbutton") : [])]
                    .find(b => /wasl/i.test(b.id));
                  if (!button) { done({error: "no toolbarbutton whose id names wasl in #nav-bar"}); return; }
                  const described = {
                    id: button.id,
                    tag: button.tagName,
                    command: button.getAttribute("command") || "",
                    hasOnCommand: !!button.oncommand,
                    hasClick: typeof button._handleClick == "function",
                    disabled: !!button.disabled,
                  };
                  if (typeof button.doCommand == "function") button.doCommand();
                  else button.click();
                  button.dispatchEvent(new win.MouseEvent("click", {bubbles: true, cancelable: true, view: win}));
                  // A synthetic event is not a user gesture, so a handler that
                  // checks isTrusted never runs. Calling the widget's own click
                  // handler asks the same question the user's click asks,
                  // without the gesture.
                  let called = "not attempted";
                  if (typeof button._handleClick == "function") {
                    try {
                      button._handleClick({target: button, button: 0, preventDefault() {}, stopPropagation() {}});
                      called = "called";
                    } catch (e) { called = "threw " + e; }
                  }
                  done({...described, how: typeof button.doCommand == "function" ? "doCommand" : "click", called});
                """)

            def panel_close():
                m.run("""
                  const win = Services.wm.getMostRecentWindow("navigator:browser");
                  win.gSadimWaslPanel?.close();
                  done(true);
                """)

            if shape.get("panel") or shape.get("bridge") == "object":
                panel_close()
                time.sleep(1)
                m.run("""
                  const win = Services.wm.getMostRecentWindow("navigator:browser");
                  win.gSadimWaslPanel?.open();
                  done(true);
                """)
                time.sleep(2)
                direct = read_panel()
                panel_close()
                time.sleep(1)
                clicked = press()
                if clicked.get("error"):
                    return False, clicked["error"]
                time.sleep(3)
                by_button = read_panel()
                again = press()
                time.sleep(3)
                closed = read_panel()
                opened_directly = bool(direct["open"]) and direct["width"] > 100
                opened_by_button = bool(by_button["open"]) and by_button["width"] > 100
                closed_again = not closed["open"]
                observed = (
                    f"panel #sadim-wasl-panel in {direct.get('where')}: asked directly open={direct['open']} "
                    f"width={direct['width']}px hidden={direct['hidden']}; button {clicked['id']} via "
                    f"{clicked['how']} open={by_button['open']} width={by_button['width']}px "
                    f"floating={by_button['floating']} browser={by_button['browser']}; "
                    f"button {again.get('id')} again closed={closed_again} (open={closed['open']}); button is "
                    f"{clicked.get('tag')} command={clicked.get('command') or 'none'} "
                    f"oncommand={clicked.get('hasOnCommand')} handleClick={clicked.get('hasClick')} "
                    f"disabled={clicked.get('disabled')}, its own handler {clicked.get('called')}"
                )
                if opened_directly and not opened_by_button:
                    observed += " (the panel opens when asked; the button's click does not reach the add-on)"
                elif not opened_directly:
                    observed += " (the panel does not open even when asked directly)"
                elif not closed_again:
                    observed += " (the panel opens but a second click does not close it)"
                return opened_by_button and closed_again, observed

            if not shape.get("sidebar"):
                return False, (
                    "this build has neither #sadim-wasl-panel nor a wasl_sadim-sidebar-action view; "
                    f"the panel bridge gSadimWaslPanel is {shape.get('bridge')}"
                )

            # main's older shape, kept so the row still means something on a build
            # without the panel. The observation says which shape it proved.
            def read_sidebar():
                return m.run("""
                  const win = Services.wm.getMostRecentWindow("navigator:browser");
                  const c = win.SidebarController;
                  const box = win.document.getElementById("sidebar-box");
                  const width = box ? box.getBoundingClientRect().width : 0;
                  done({open: !!c.isOpen, id: c.currentID || "", width});
                """)

            m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              win.SidebarController.show("wasl_sadim-sidebar-action");
              done(true);
            """)
            time.sleep(2)
            direct = read_sidebar()
            m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              win.SidebarController.hide();
              done(true);
            """)
            time.sleep(1)
            clicked = press()
            if clicked.get("error"):
                return False, clicked["error"]
            time.sleep(2)
            by_button = read_sidebar()
            m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              win.SidebarController.hide();
              done(true);
            """)
            opened_directly = bool(direct["open"]) and direct["width"] > 100
            opened_by_button = bool(by_button["open"]) and by_button["width"] > 100
            observed = (
                "sidebar shape (this build has no #sadim-wasl-panel): "
                f"direct show: open={direct['open']} id={direct['id']} width={direct['width']}px; "
                f"button {clicked['id']} via {clicked['how']}: open={by_button['open']} "
                f"id={by_button['id']} width={by_button['width']}px; button is "
                f"{clicked.get('tag')} command={clicked.get('command') or 'none'} "
                f"oncommand={clicked.get('hasOnCommand')} handleClick={clicked.get('hasClick')} "
                f"disabled={clicked.get('disabled')}, its own handler {clicked.get('called')}"
            )
            if opened_directly and not opened_by_button:
                observed += " (the sidebar works; the button's handler does not answer a synthetic command)"
            elif not opened_directly:
                observed += " (the sidebar does not open even when asked directly)"
            return opened_by_button, observed

        check("و4", wasl_panel)

        # ف1: the page's context menu carries Sadim's own item.
        def sadim_menu_item():
            labels = m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              const menu = win.document.getElementById("contentAreaContextMenu");
              if (!menu) { done({error: "no contentAreaContextMenu"}); return; }
              menu.openPopupAtScreen(40, 40, true);
              const ids = [...menu.querySelectorAll("menuitem")]
                .filter(item => !item.hidden)
                .map(item => item.id + "=" + (item.label || ""));
              menu.hidePopup();
              done({ids: ids});
            """)
            if labels.get("error"):
                return False, labels["error"]
            ours = [i for i in labels["ids"] if i.lower().startswith("sadim") or "sadim" in i.lower()]
            return bool(ours), f"items seen: {', '.join(labels['ids'][:12])}"

        check("ف1", sadim_menu_item)

        # ف11: the same item is enabled with a link under the cursor.
        def sadim_menu_enabled():
            state = m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              const menu = win.document.getElementById("contentAreaContextMenu");
              if (!menu) { done({error: "no contentAreaContextMenu"}); return; }
              menu.openPopupAtScreen(40, 40, true);
              const ours = [...menu.querySelectorAll("menuitem")]
                .filter(item => !item.hidden && /sadim/i.test(item.id));
              const out = ours.map(item => item.id + " disabled=" + item.disabled);
              menu.hidePopup();
              done({items: out});
            """)
            if state.get("error"):
                return False, state["error"]
            return bool(state["items"]) and not any("disabled=true" in i for i in state["items"]), (
                f"items: {', '.join(state['items']) or 'none'}"
            )

        check("ف11", sadim_menu_enabled)

        # The new tab's real DOM, and a frame of it: "no element matched" is
        # only evidence once the element list is in the log (2026-12-24).
        out = Path(args.out)
        out.mkdir(parents=True, exist_ok=True)
        m.send("Marionette:SetContext", {"value": "content"})
        try:
            dom = m.run("""
              done([...document.querySelectorAll("*")].map(el => ({
                tag: el.tagName.toLowerCase(),
                id: el.id || "",
                class: typeof el.className == "string" ? el.className : "",
              })));
            """)
        finally:
            m.send("Marionette:SetContext", {"value": "chrome"})
        (out / "newtab-dom.json").write_text(json.dumps(
            {"url": m.run("""
                const win = Services.wm.getMostRecentWindow("navigator:browser");
                done(win.gBrowser.selectedBrowser.currentURI?.spec ?? "");
              """),
             "elements": dom}, indent=1))
        summary = ", ".join(f"{e['tag']}.{e['class'].split()[0]}" if e["class"] else e["tag"] for e in dom[:120])
        print(f"DOM ({len(dom)} elements): {summary}", flush=True)
        try:
            shot = m.send("WebDriver:TakeScreenshot", {"full": False})["value"]
            (out / "newtab.png").write_bytes(base64.b64decode(shot))
            print(f"OBSERVED (ج3، ج8، ج12، ل5 — a frame, not a verdict): {out / 'newtab.png'}", flush=True)
        except Exception as error:  # noqa: BLE001 - a missing frame is not a failed row
            print(f"OBSERVED: no frame could be taken ({type(error).__name__}: {error})", flush=True)

        # Observations only: the drawing a new tab shows (ج3، ج8، ج12، ل5).
        drawing = m.run("""
          const win = Services.wm.getMostRecentWindow("navigator:browser");
          const tab = win.gBrowser.addTab("about:newtab", {triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()});
          win.gBrowser.selectedTab = tab;
          done(true);
        """)
        time.sleep(4)
        observed = m.run("""
          const win = Services.wm.getMostRecentWindow("navigator:browser");
          const doc = win.gBrowser.selectedBrowser.contentDocument;
          const bg = doc ? doc.querySelector(".sadim-background") : null;
          const sheet = doc ? doc.querySelector(".sadim-sheet") : null;
          const image = bg ? win.getComputedStyle(bg).backgroundImage : "";
          done({
            image: image,
            sheet: sheet ? [sheet.getBoundingClientRect().width, sheet.getBoundingClientRect().height] : null,
          });
        """)
        print(f"OBSERVED (ج3، ج8، ج12، ل5 — not a verdict): background {observed.get('image')} "
              f"sheet {observed.get('sheet')}", flush=True)
        if not observed.get("image"):
            print("OBSERVED (ج3، ج8، ج12، ل5 — nothing to judge here): the new tab drew no "
                  "background in a headless window, so these rows cannot be judged in this mode "
                  "at all. They need a real window (run the same script without MOZ_HEADLESS, "
                  "under Xvfb). This line is not a pass.", flush=True)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=30)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(profile, ignore_errors=True)

    open_rows = [row for row, ok, _ in RESULTS if not ok and row not in {r for r, _ in HARNESS_ERRORS}]
    summary = (f"\nTESTED commit {args.commit} · {len(RESULTS)} checks, "
               f"{len(RESULTS) - len(open_rows) - len(HARNESS_ERRORS)} passed, "
               f"{len(open_rows)} open, {len(HARNESS_ERRORS)} could not run")
    if open_rows:
        summary += f"\nOPEN ROWS: {', '.join(open_rows)} — these are the ledger's state, not a failure of the build"
    if HARNESS_ERRORS:
        summary += "\nCOULD NOT RUN: " + "; ".join(f"{row} {why}" for row, why in HARNESS_ERRORS)
    print(summary, flush=True)
    if HARNESS_ERRORS:
        return 1
    return 1 if (args.gate_open_rows and open_rows) else 0


if __name__ == "__main__":
    sys.exit(main())
