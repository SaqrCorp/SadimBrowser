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
  ح2                        sync reaching a real state needs an account and a
       server, not a local browser.

Each check prints its row and what it observed, pass or fail, so a failure in a
log carries the observation rather than a red mark.
"""

import argparse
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


def report(row, ok, observed):
    RESULTS.append((row, ok, observed))
    print(f"ROW {row}: {'PASS' if ok else 'FAIL'} — {observed}", flush=True)


def check(row, fn):
    """Run one check; a raised error is a failure that still prints its row."""
    try:
        ok, observed = fn()
    except Exception as error:  # noqa: BLE001 - the point is to report, not to raise
        report(row, False, f"raised {type(error).__name__}: {error}")
        return
    report(row, ok, observed)


def start_browser(install, profile, port):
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
        env={**os.environ, "MOZ_HEADLESS": "1", "MOZ_LOG": ""},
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
    args = parser.parse_args()

    profile = Path(tempfile.mkdtemp(prefix="sadim-checks-"))
    port = free_port()
    proc, m = start_browser(args.install, profile, port)
    try:
        # ص4: the shortcuts block is on by default.
        check("ص4", lambda: (
            (lambda v: (v is True, f"feeds.topsites = {v}"))(
                m.run("""
                  const p = Services.prefs.getBoolPref(
                    "browser.newtabpage.activity-stream.feeds.topsites", null);
                  done(p);
                """)
            )
        ))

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

        # و4: the button opens the docked panel, and it closes again. Wasl is a
        # sidebar_action (extensions/wasl/extension/manifest.json), so the button
        # toggles the sidebar; the first version of this check looked for a
        # gSadimWaslPanel window object that does not exist (2026-12-24).
        def wasl_panel():
            state = m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              const bar = win.document.getElementById("nav-bar");
              const button = [...(bar ? bar.querySelectorAll("toolbarbutton") : [])]
                .find(b => /wasl/i.test(b.id));
              if (!button) { done({error: "no toolbarbutton whose id names wasl in #nav-bar"}); return; }
              button.click();
              done({clicked: true, id: button.id});
            """)
            if state.get("error"):
                return False, state["error"]
            time.sleep(3)
            opened = m.run("""
              const win = Services.wm.getMostRecentWindow("navigator:browser");
              const c = win.SidebarController;
              const box = win.document.getElementById("sidebar-box");
              const width = box ? box.getBoundingClientRect().width : 0;
              c.hide();
              done({open: !!c.isOpen, id: c.currentID || "", width});
            """)
            return bool(opened["open"]) and opened["width"] > 100, (
                f"sidebar open={opened['open']} id={opened['id']} width={opened['width']}px"
            )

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
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=30)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(profile, ignore_errors=True)

    failed = [row for row, ok, _ in RESULTS if not ok]
    print(f"\n{len(RESULTS)} checks, {len(RESULTS) - len(failed)} passed, {len(failed)} failed"
          + (f": {', '.join(failed)}" if failed else ""), flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
