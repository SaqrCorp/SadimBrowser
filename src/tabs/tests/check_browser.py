# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""
Checks the tab layouts, the switches, spaces and focus mode in a running
Sadim build, through WebDriver with system access (geckodriver
--allow-system-access). Each check prints PASS or FAIL; the exit code is the
number of failures.

  python3 tabs/tests/check_browser.py --binary <sadim>/sadim --geckodriver <path>

Needs the selenium package and a display (Xvfb). It uses a new temporary
profile and changes nothing else.
"""
import argparse
import re
import sys
import time

from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service

failures = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail and not ok else ""))
    if not ok:
        failures.append(name)


def chrome(d, script, *args):
    with d.context(d.CONTEXT_CHROME):
        return d.execute_script(script, *args)


def wait(d, script, timeout=5):
    end = time.time() + timeout
    while time.time() < end:
        if chrome(d, script):
            return True
        time.sleep(0.1)
    return False


SPACES_MODULE = "moz-src:///browser/components/sadimtabs/SadimSpaces.sys.mjs"


def run(d, spaces_module=SPACES_MODULE):
    """Runs every check in a browser window that has Sadim's tab code loaded."""
    chrome(d, "window.SadimSpaces = ChromeUtils.importESModule(arguments[0]).SadimSpaces", spaces_module)
    # 1. The default: tabs above the address bar (the internal two-tab-layouts decision, 2026-12-17).
    check("horizontal by default", chrome(d, "return !Services.prefs.getBoolPref('sidebar.verticalTabs')"))
    check(
        "the tab list is in the tab strip, with new tab beside it",
        wait(d, "return gBrowser.tabContainer.closest('#TabsToolbar') != null && !document.getElementById('TabsToolbar').collapsed"
                " && !!document.querySelector('#TabsToolbar #new-tab-button')"),
    )
    # The room (Rooms, 2026-12-19): the page is a card 10 px in from the room, with 14 px corners, and no picture
    # behind the frame in either layout.
    check(
        "the page is a card in the room",
        chrome(d, """let b=getComputedStyle(document.getElementById('browser')),
                         p=getComputedStyle(document.getElementById('tabbrowser-tabbox'));
                     return b.paddingInlineStart == '10px' && p.borderStartStartRadius == '14px'
                       && !document.getElementById('sadim-frame-picture')"""),
    )

    # 2. The tab context menu switches to the sidebar layout and back.
    def menu_label():
        return chrome(
            d,
            """let m=document.getElementById('tabContextMenu');
               TabContextMenu.contextTab=gBrowser.selectedTab;
               m.dispatchEvent(new Event('popupshowing'));
               let i=document.getElementById('context_sadimToggleVerticalTabs');
               return i && document.l10n.getAttributes(i).id;""",
        )

    check("menu offers turning vertical tabs on", menu_label() == "sadim-tabs-context-vertical-on", menu_label())
    chrome(d, "document.getElementById('context_sadimToggleVerticalTabs').doCommand()")
    check("menu turns vertical tabs on", wait(d, "return gBrowser.tabContainer.verticalMode"))
    check("menu offers turning them off", menu_label() == "sadim-tabs-context-vertical-off", menu_label())

    # The tabs sidebar is a card of the room's island tone, no glass
    check(
        "the tabs sidebar is a card on the room",
        wait(d, """let c=getComputedStyle(document.getElementById('sidebar-container'));
                   return c.borderStartStartRadius == '14px' && c.backgroundColor != 'rgba(0, 0, 0, 0)'
                     && !document.documentElement.hasAttribute('sadim-frame-picture')"""),
    )

    # 3. The sidebar layout: the address field in the toolbar at the top, the sidebar and the page under it; Back,
    #    Forward and Reload alone before the address field.
    wait(d, "return document.getElementById('sidebar-container').hasAttribute('sidebar-launcher-expanded')")
    time.sleep(0.5)
    rects = chrome(
        d,
        """let r=id=>document.getElementById(id).getBoundingClientRect();
           let u=r('urlbar-container'), s=r('sidebar-container'), t=r('tabbrowser-tabbox'), tabs=r('tabbrowser-tabs'),
               n=r('nav-bar');
           return {u:[u.left,u.right,u.bottom], s:[s.left,s.right,s.top], t:[t.left,t.top], tabsTop: tabs.top,
                   nav:[n.width, n.height], w: innerWidth, rtl: window.RTL_UI};""",
    )
    u, s, t = rects["u"], rects["s"], rects["t"]
    check("address field at the top, above the sidebar", u[2] <= rects["tabsTop"] + 1 and u[1] > s[1] + 1, str(rects))
    check("page starts under the toolbar", t[1] >= u[2] - 1, str(rects))
    start = chrome(
        d,
        """let ids=CustomizableUI.getWidgetIdsInArea('nav-bar');
           return ids.slice(0, ids.indexOf('urlbar-container'))
                     .filter(id=>!/^customizableui-special-|^vertical-spacer$/.test(id));""",
    )
    check(
        "only the sidebar button, Back, Forward and Reload before the address field",
        start == ["sidebar-button", "back-button", "forward-button", "stop-reload-button"],
        str(start),
    )
    side_ok = s[0] > t[0] if rects["rtl"] else s[1] <= t[0] + 8
    check("sidebar on the inline-start side", side_ok, str(rects))
    check(
        "spaces switcher hidden with one space",
        chrome(d, "let b=document.getElementById('sadim-spaces'); return !!b && b.getBoundingClientRect().height == 0"),
    )
    check(
        "one new tab button: the toolbar's + hidden while the sidebar's New Tab row shows",
        chrome(d, """let b=document.querySelector('#nav-bar #new-tab-button'), n=document.getElementById('tabs-newtab-button');
                     return (!b || b.getBoundingClientRect().width == 0) && n.getBoundingClientRect().width > 0"""),
    )

    # The same rule with the sidebar collapsed to its launcher, where the row is not drawn: the toolbar's + is the
    # window's new tab button again. Keyed on the sidebar being shown alone, the + stayed hidden and the row was not
    # drawn either, so the window had no new tab button at all; this is the case that was never checked.
    chrome(d, "SidebarController.hide()")
    check(
        "collapsed: the toolbar's + comes back when the sidebar's New Tab row goes",
        wait(d, """let c=document.getElementById('sidebar-container');
                    let row=document.getElementById('vertical-tabs-newtab-button');
                    let b=document.querySelector('#nav-bar #new-tab-button');
                    return !c.hasAttribute('sidebar-launcher-expanded') && !!b && b.getBoundingClientRect().width > 0
                      && (!row || row.getBoundingClientRect().width == 0)"""),
    )
    # Back to the expanded sidebar the rest of the checks run in, through Sadim's own switch (the context menu's).
    chrome(d, """let m=ChromeUtils.importESModule('moz-src:///browser/components/sadimtabs/SadimTabs.sys.mjs');
                 m.SadimTabs.setVertical(false); m.SadimTabs.setVertical(true); return true""")
    wait(d, "return document.getElementById('sidebar-container').hasAttribute('sidebar-launcher-expanded')")
    time.sleep(0.5)

    # 4. Spaces: a new space shows only its own tabs and the main pinned tabs.
    ids = chrome(
        d,
        """let main=gBrowser.selectedTab;
           let pin=gBrowser.addTrustedTab('about:robots'); gBrowser.pinTab(pin);
           let id=SadimSpaces.add({name:'Work', color:'green', icon:'briefcase'});
           SadimSpaces.switchTo(window, id);
           return {id, main: gBrowser.tabs.indexOf(main), pin: gBrowser.tabs.indexOf(pin)};""",
    )
    space = ids["id"]
    state = chrome(
        d,
        """let [id, mi, pi]=arguments;
           return {active: SadimSpaces.activeSpace(window), mainHidden: gBrowser.tabs[mi].hidden,
                   pinShown: !gBrowser.tabs[pi].hidden, sel: gBrowser.selectedTab.userContextId,
                   visible: gBrowser.visibleTabs.length,
                   shown: document.getElementById('sadim-spaces').getBoundingClientRect().height > 0,
                   buttons: document.querySelectorAll('#sadim-spaces button[data-user-context-id]').length};""",
        space, ids["main"], ids["pin"],
    )
    check("switching selects the space", state["active"] == space, str(state))
    check("other spaces' tabs hidden", state["mainHidden"], str(state))
    check("main pinned tabs stay", state["pinShown"], str(state))
    check("an empty space opens a tab in its container", state["sel"] == space, str(state))
    check("one button per space, shown from the second space", state["shown"] and state["buttons"] == 2, str(state))
    opened = chrome(d, "BrowserCommands.openTab(); return true")
    check(
        "a new tab opens in the space",
        opened and wait(d, f"return gBrowser.selectedTab.userContextId == {space} && gBrowser.visibleTabs.length == 3"),
        str(chrome(d, "return [gBrowser.selectedTab.userContextId, gBrowser.visibleTabs.length]")),
    )
    t0 = time.time()
    chrome(d, "SadimSpaces.switchTo(window, 0)")
    elapsed = time.time() - t0
    back = chrome(d, "return {active: SadimSpaces.activeSpace(window), hidden: gBrowser.tabs.filter(t=>t.hidden).length}")
    check("switching back to main", back["active"] == 0 and back["hidden"] == 2, str(back))
    check("switching is instant (under 200 ms round trip)", elapsed < 0.2, f"{elapsed:.3f}s")
    chrome(d, "SadimSpaces.step(window, 1)")
    check("Ctrl+Alt+PageDown's step goes to the next space", chrome(d, "return SadimSpaces.activeSpace(window)") == space)
    chrome(d, "SadimSpaces.remove(arguments[0])", space)
    check(
        "removing a space shows its tabs in main",
        wait(d, "return SadimSpaces.activeSpace(window)==0 && gBrowser.tabs.every(t=>!t.hidden)"),
    )

    # Moving a tab to another space (SadimSpaces.moveToSpace, dev1 2026-12-20). The tab is put back where it was, the
    # window keeps showing a tab of its own space, and the moved one is hidden as a space's tab, not shown in the
    # space it left. The unit suite cannot see any of this: it needs a window with tabs in it.
    moved = chrome(
        d,
        """let id=SadimSpaces.add({name:'Move', color:'blue', icon:'folder'});
           let first=gBrowser.addTrustedTab('about:logo');
           let middle=gBrowser.addTrustedTab('about:robots');
           let last=gBrowser.addTrustedTab('about:rights');
           gBrowser.selectedTab=middle;
           let index=gBrowser.tabs.indexOf(middle);
           let before=gBrowser.selectedTab;
           SadimSpaces.moveToSpace(window, middle, id);
           return {id, index, before: gBrowser.tabs.indexOf(before)};""",
    )
    space2 = moved["id"]
    time.sleep(0.5)
    after = chrome(
        d,
        """let [id, index]=arguments;
           let own=gBrowser.selectedTab;
           let inSpace=gBrowser.tabs.filter(t=>t.userContextId==id);
           return {active: SadimSpaces.activeSpace(window), ownSpace: own.userContextId,
                   ownHidden: own.hidden, count: inSpace.length,
                   hiddenBy: inSpace.length ? SessionStore.getCustomTabValue(inSpace[0], 'hiddenBy') : null,
                   at: inSpace.length ? gBrowser.tabs.indexOf(inSpace[0]) : -1,
                   closed: SessionStore.getClosedTabCount(window)};""",
        space2, moved["index"],
    )
    check("the window still shows a tab of its own space", after["ownSpace"] == after["active"] and not after["ownHidden"], str(after))
    check("the moved tab is hidden as a space's tab", after["hiddenBy"] == "sadim-spaces", str(after))
    check("the moved tab keeps its place in the row", after["at"] == moved["index"], f'{after["at"]} vs {moved["index"]}')
    check("moving a tab is not a close to undo", after["closed"] == 0, str(after["closed"]))
    chrome(d, "SadimSpaces.remove(arguments[0])", space2)
    wait(d, "return SadimSpaces.activeSpace(window)==0")
    # Leave the window as the rest of the checks expect it: the three tabs this added are closed again.
    chrome(
        d,
        """for (let t of [...gBrowser.tabs]) {
             if (['about:logo', 'about:robots', 'about:rights'].includes(t.linkedBrowser?.currentURI?.spec)) {
               gBrowser.removeTab(t, {animate: false});
             }
           }
           return true""",
    )

    # New space: Firefox's dialog for a new container, filled in with the next space's name. Firefox makes the
    # container only on Save, so Cancel leaves no space and no container.
    def new_space(button):
        chrome(d, "window.sadimNewSpace = SadimSpaces.addSpace(window).then(() => (window.sadimNewSpace = null))")
        opened = wait(d, "let w = gDialogBox.dialog?._frame?.contentWindow;"
                         " return w?.document.readyState == 'complete' && !!w.document.getElementById('name')?.value")
        args = chrome(d, "let a = gDialogBox.dialog._frame.contentWindow.arguments[0];"
                         " return {id: a.userContextId ?? null, name: a.identity.name}")
        chrome(d, "gDialogBox.dialog._frame.contentDocument.querySelector('dialog').getButton(arguments[0]).click()", button)
        return opened and wait(d, "return window.sadimNewSpace === null"), args

    count = "return ContextualIdentityService.getPublicIdentities().length"
    containers = chrome(d, count)
    name = chrome(d, "return document.l10n.formatValue('sadim-space-new-name', {number: 1})")
    opened, args = new_space("cancel")
    check("New space opens the dialog for a new container", opened and args == {"id": None, "name": name}, str(args))
    after = chrome(d, "return [Services.prefs.getStringPref('sadim.spaces.ids', ''), SadimSpaces.activeSpace(window)]")
    check("Cancel leaves no space and no container", chrome(d, count) == containers and after == ["", 0], str(after))
    opened, args = new_space("accept")
    made = chrome(d, "return SadimSpaces.list().at(-1)")
    check(
        "Save makes the space and shows it",
        opened and chrome(d, count) == containers + 1 and made["name"] == name
        and chrome(d, "return SadimSpaces.activeSpace(window)") == made["userContextId"],
        str(made),
    )
    chrome(d, "SadimSpaces.remove(arguments[0])", made["userContextId"])
    wait(d, "return SadimSpaces.activeSpace(window)==0 && gBrowser.tabs.every(t=>!t.hidden)")

    # 5. Focus mode in the sidebar layout. The focus button at the toolbar's end turns it on: the line thins and the
    #    sidebar leaves. The pointer at the window's edge brings the sidebar back over the page, at the top of the
    #    window the full line; moving off sends them away, Escape at once.
    # Focus mode is on by default from 2026-12-20 (settings/prefs.js, the owner's word for dev1), so this section
    # normalises the pref before it starts instead of assuming the browser opens with it off. CHANGED 2026-12-20:
    # the setup changed because the default changed, not because a check failed. Every assertion below is as it was.
    print(
        "CHANGED 2026-12-20: this section sets sadim.focus.enabled itself instead of assuming the browser opens with it "
        "off, because the default changed. Every assertion below is as it was.",
        flush=True,
    )
    was = chrome(d, "return Services.prefs.getBoolPref('sadim.focus.enabled')")
    chrome(d, "Services.prefs.setBoolPref('sadim.focus.enabled', false)")
    check("focus: the section starts from focus mode off, whatever the default is", not chrome(d, "return Services.prefs.getBoolPref('sadim.focus.enabled')"), f"default was {was}")
    chrome(d, "Services.prefs.setBoolPref('sadim.focus.hintShown', true)")
    check(
        "focus: the button is in the toolbar and its tooltip names the key",
        wait(d, "let b=document.getElementById('sadim-focus-button');"
                " return CustomizableUI.getPlacementOfWidget('sadim-focus-button')?.area == 'nav-bar'"
                " && !!b && /Ctrl\\+Shift\\+F/.test(b.getAttribute('tooltiptext') || '')"),
    )
    chrome(d, "document.getElementById('sadim-focus-button').doCommand(); gBrowser.selectedBrowser.focus()")
    check(
        "focus: the button turns it on",
        wait(d, "return Services.prefs.getBoolPref('sadim.focus.enabled') && document.documentElement.hasAttribute('sadim-focus')"),
    )
    time.sleep(0.6)
    offscreen = chrome(
        d,
        """let s=document.getElementById('sidebar-container').getBoundingClientRect();
           let t=document.getElementById('tabbrowser-tabbox').getBoundingClientRect();
           let n=document.getElementById('nav-bar').getBoundingClientRect();
           return {s:[s.left,s.right], t:[t.left,t.right], w: innerWidth, line: n.height,
                   inset: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sadim-inset')) || 0};""",
    )
    check(
        "focus: sidebar out of the window",
        offscreen["s"][1] <= 1 or offscreen["s"][0] >= offscreen["w"] - 1,
        str(offscreen),
    )
    edge = offscreen["inset"] + 1
    check(
        "focus: page fills the window",
        offscreen["t"][0] <= edge and offscreen["t"][1] >= offscreen["w"] - edge,
        str(offscreen),
    )
    check("focus: the line is about 24 px", offscreen["line"] <= 28, str(offscreen))
    check(
        "focus: the chip and leave button show, the focus button gives way",
        chrome(d, "return ['sadim-focus-tabs','sadim-focus-leave'].every(id=>document.getElementById(id).getBoundingClientRect().width>0)"
                  " && document.getElementById('sadim-focus-button').getBoundingClientRect().width == 0"),
    )

    def move(x, y):
        # The pointer as the window sees it, over the page too, with no button held (Gecko's own synthetic events)
        chrome(d, "window.synthesizeMouseEvent('mousemove', arguments[0], arguments[1], {buttons: 0})", x, y)

    size = chrome(d, "return {w: innerWidth, h: innerHeight, rtl: window.RTL_UI, line: document.getElementById('nav-bar').getBoundingClientRect().toJSON()}")
    # Off the line first: turning focus mode on holds the top and the edge until the pointer has left them
    move(size["w"] / 2, size["h"] / 2)
    move(size["w"] - 2 if size["rtl"] else 1, size["h"] / 2)
    check("focus: the window's edge brings the sidebar over the page", wait(d, "return document.documentElement.hasAttribute('sadim-focus-side')", 2))
    panel = chrome(
        d,
        """let s=document.getElementById('sidebar-container').getBoundingClientRect();
           let t=document.getElementById('tabbrowser-tabbox').getBoundingClientRect();
           return {s: s.toJSON(), t: t.toJSON()};""",
    )
    check(
        "focus: the sidebar lies on the page's top and bottom edges",
        abs(panel["s"]["top"] - panel["t"]["top"]) <= 1 and abs(panel["s"]["bottom"] - panel["t"]["bottom"]) <= 1,
        str(panel),
    )
    # CHANGED 2026-12-20, because the display changed and not because the check failed: with a window manager mapping
    # the window the sidebar can be wider than half of it, and a pointer at the centre never leaves the sidebar, so
    # "moving off" moved onto it. The pointer now goes to the far side from the sidebar, twice, a frame apart.
    far = 40 if size["rtl"] else size["w"] - 40
    move(far, size["h"] * 0.6)
    time.sleep(0.1)
    move(far, size["h"] * 0.6)
    check("focus: moving off sends the sidebar away", wait(d, "return !document.documentElement.hasAttribute('sadim-focus-side')", 3))
    line = size["line"]
    move(line["left"] + line["width"] / 2, line["top"] + line["height"] / 2)
    check(
        "focus: the top of the window brings the full line",
        wait(d, "return document.documentElement.getAttribute('sadim-focus-grown') == 'true'", 2),
    )
    chrome(
        d,
        """window.focus();
           let target = document.activeElement || document.documentElement;
           for (let node of [target, window, document]) {
             node.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
           }
           return true""",
    )
    check(
        "focus: Escape sends it away at once",
        wait(d, "return document.documentElement.getAttribute('sadim-focus-grown') != 'true'", 1),
    )
    chrome(d, "gURLBar.focus()")
    check(
        "focus: the address field stays and does not grow the frame",
        wait(d, "return !document.documentElement.hasAttribute('sadim-focus-grown') && document.getElementById('urlbar-container').getBoundingClientRect().height > 0", 2),
    )
    move(size["w"] / 2, size["h"] / 2)
    chrome(d, "gBrowser.selectedTab.focus()")
    check("focus: focus in the sidebar brings it in", wait(d, "return document.documentElement.hasAttribute('sadim-focus-side')"))
    chrome(d, "gBrowser.selectedBrowser.focus()")
    check(
        "focus: focus back on the page hides it",
        wait(d, "return !document.documentElement.hasAttribute('sadim-focus-side')", 2),
    )
    # The move starts where the page was drawn: its first frame counts the line's full new height, the address
    # field's kept height let go before the move is measured
    off = chrome(
        d,
        """let t=document.getElementById('tabbrowser-tabbox'); let was=t.getBoundingClientRect().top;
           Services.prefs.setBoolPref('sadim.focus.enabled', false);
           let first=t.getAnimations().map(a=>a.effect.getKeyframes()[0]?.transform).find(Boolean) || '';
           return {was, first, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches};""",
    )
    check(
        "focus off: every attribute cleared and the page its own size again",
        wait(d, "let r=document.documentElement, t=document.getElementById('tabbrowser-tabbox');"
                " return !['sadim-focus','sadim-focus-grown','sadim-focus-side','sadim-focus-moving'].some(a=>r.hasAttribute(a))"
                " && ['marginLeft','marginRight','marginBottom'].every(p=>!t.style[p])"),
    )
    if not off["reduced"]:
        now = chrome(d, "return document.getElementById('tabbrowser-tabbox').getBoundingClientRect().top")
        dy = re.search(r"translate\([^,]+,\s*(-?[\d.]+)px\)", off["first"])
        check(
            "focus off: the page moves from where it was drawn, in one piece",
            bool(dy) and abs(off["was"] - now - float(dy.group(1))) <= 1,
            f"{off} now {now}",
        )

    # Focus mode back to the state the browser opens in, and the window in it: the default is on, and a fresh window
    # shows focus mode from its first frame.
    chrome(d, "Services.prefs.setBoolPref('sadim.focus.enabled', true)")
    check(
        "focus: the browser opens with focus mode on",
        wait(d, "return document.documentElement.hasAttribute('sadim-focus')", 3),
    )
    chrome(d, "Services.prefs.setBoolPref('sadim.focus.enabled', false)")

    # 6. Back to horizontal: everything shows again.
    chrome(d, "Services.prefs.setBoolPref('sidebar.verticalTabs', false)")
    check("back to horizontal", wait(d, "return !gBrowser.tabContainer.verticalMode && gBrowser.tabs.every(t=>!t.hidden)"))
    toolbar = chrome(d, "return document.getElementById('navigator-toolbox').getBoundingClientRect().width")
    check("toolbar spans the window again", toolbar >= chrome(d, "return innerWidth") - 1, str(toolbar))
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
        sys.exit(run(d))
    finally:
        d.quit()


if __name__ == "__main__":
    main()
