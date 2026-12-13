# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Arabic text in a built Sadim: no wrapped line without room, no text cut off (docs/design/REDESIGN.md, round 4).

IBM Plex Sans Arabic is scaled to 130% with its ascent and descent cut to Sora's (tokens.css), so two wrapped Arabic
lines at line-height: normal touch or overlap. This opens the browser in Arabic, shows the surfaces where Arabic
wraps (notification bars, a prompt on the address bar, the extensions panel, a prompt inside the tab, Page Info and
the find bar) and, for every Arabic text in them, fails when:
  - the text wraps to two lines or more and its line height is under 1.5 times its size;
  - a box that hides its overflow is shorter than its content, so a line is cut off.
Text cut short on purpose (a name with an ellipsis) is listed, not failed.
Needs a built browser, so CI's static job runs only the test_*.py files beside it.
Setup: python3 -m venv .venv && .venv/bin/pip install -r tests/bench/requirements.txt (selenium), and geckodriver.
Run:   .venv/bin/python tests/identity/arabic_layout.py --binary /path/to/sadim [--geckodriver geckodriver]
"""
import argparse, json, sys, tempfile, time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service

# Runs in the browser window. inspect(root) walks the root, its shadow trees and its frames' documents.
INSPECT = r"""
window.__sadimInspect = (name, root) => {
  const AR = /[\u0600-\u06ff]/;
  const out = {name, texts: 0, problems: [], cropped: []};
  const visit = node => {
    if (node.nodeType == Node.TEXT_NODE) {
      if (AR.test(node.data) && node.data.trim()) check(node);
      return;
    }
    if (node.nodeType != Node.ELEMENT_NODE && node.nodeType != Node.DOCUMENT_FRAGMENT_NODE) return;
    for (const child of node.childNodes) visit(child);
    if (node.openOrClosedShadowRoot) visit(node.openOrClosedShadowRoot);
    if (node.contentDocument?.documentElement) visit(node.contentDocument.documentElement);
  };
  const check = text => {
    const el = text.parentElement;
    if (!el || !el.getClientRects().length) return;
    const win = el.ownerDocument.defaultView, cs = win.getComputedStyle(el);
    if (cs.visibility != "visible") return;
    out.texts++;
    const label = `${el.localName}${el.id ? "#" + el.id : ""}${el.className && typeof el.className == "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}: ${text.data.trim().slice(0, 50)}`;
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(text);
    const tops = new Set([...range.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top)));
    const size = parseFloat(cs.fontSize), height = parseFloat(cs.lineHeight);
    if (tops.size > 1 && !(height >= 1.5 * size)) {
      out.problems.push(`${label}: ${tops.size} lines at line-height ${cs.lineHeight} for ${cs.fontSize}`);
    }
    for (let box = el; box && box != root.parentElement; box = box.parentElement) {
      const bs = win.getComputedStyle(box);
      if (["hidden", "clip"].includes(bs.overflowY) && box.scrollHeight > box.clientHeight + 1 && box.clientHeight > 0) {
        out.problems.push(`${label}: cut off by ${box.localName}${box.id ? "#" + box.id : ""} (${box.scrollHeight} px of content in ${box.clientHeight} px)`);
        break;
      }
    }
    if (el.hasAttribute("crop") || cs.textOverflow == "ellipsis") {
      if (el.scrollWidth > el.clientWidth + 1) out.cropped.push(label);
    }
  };
  visit(root);
  return out;
};
"""

# Each surface: a script that shows it and calls done(name, root) once it is drawn. Scripts run in the browser window
# with done() writing the result to a file, since a prompt inside the tab blocks Marionette until it closes.
SURFACES = {
    "notification bars": """
      MozXULElement.insertFTLIfNeeded('browser/speechDispatcher.ftl');
      let box = gBrowser.getNotificationBox();
      await box.appendNotification('speech', {label: {'l10n-id': 'speech-dispatcher-no-voices'}, priority: box.PRIORITY_INFO_HIGH},
        [{'l10n-id': 'speech-dispatcher-dismiss-button', callback() {}}]);
      await box.appendNotification('popups', {label: {'l10n-id': 'popup-warning-exceeded-message', 'l10n-args': {popupCount: 3}}, priority: box.PRIORITY_INFO_MEDIUM},
        [{'l10n-id': 'popup-warning-button', popup: null, callback() {}}]);
      await later(1200);
      done(box.stack);
      box.removeAllNotifications(true);
    """,
    "add-on prompt": """
      let browser = gBrowser.selectedBrowser;
      Services.obs.notifyObservers({browser, originatingURI: Services.io.newURI('https://example.com/'), installs: [], install() {}, cancel() {}}, 'addon-install-origin-blocked');
      let popup = document.getElementById('notification-popup');
      await until(() => popup.state == 'open');
      await later(800);
      done(popup);
      popup.hidePopup();
    """,
    "extensions panel": """
      gUnifiedExtensions.togglePanel();
      let panel = () => document.getElementById('unified-extensions-panel');
      await until(() => panel()?.state == 'open');
      await later(800);
      done(panel());
      panel().hidePopup();
    """,
    "prompt in the tab": """
      Services.prompt.asyncAlert(gBrowser.selectedBrowser.browsingContext, Services.prompt.MODAL_TYPE_TAB, 'example.com',
        'تعذّر حفظ الملف لأن القرص ممتلئ. احذف بعض الملفات من مجلد التنزيلات ثم أعد المحاولة من قائمة التنزيلات.');
      let manager = gBrowser.selectedBrowser.tabDialogBox.getTabDialogManager();
      await until(() => manager._dialogs[0]?._frame?.contentDocument?.readyState == 'complete');
      await later(1200);
      try {
        await done(manager._dialogs[0]._frame.contentDocument.documentElement);
      } finally {
        manager._dialogs[0].close();
      }
    """,
    "Page Info": """
      BrowserCommands.pageInfo(null, 'permTab');
      let info = () => Services.wm.getMostRecentWindow('Browser:page-info');
      await until(() => info()?.document.readyState == 'complete');
      await later(2000);
      done(info().document.documentElement);
      info().close();
    """,
    "find bar": """
      let bar = await gBrowser.getFindBar();
      bar.open();
      await later(800);
      done(bar);
      bar.close(true);
    """,
}


def run(driver, name, script, path):
    driver.set_context("chrome")
    try:
        driver.execute_script(INSPECT + """
          const path = arguments[0], name = arguments[1];
          const later = ms => new Promise(r => setTimeout(r, ms));
          const until = async test => { for (let i = 0; i < 80 && !test(); i++) await later(100); };
          const done = root => {
            let result;
            try {
              result = window.__sadimInspect(name, root);
            } catch (e) {
              result = {name, error: String(e)};
            }
            return IOUtils.writeJSON(path, result);
          };
          (async () => { %s })().catch(e => IOUtils.writeJSON(path, {name, error: String(e)}));
        """ % script, str(path), name)
    finally:
        driver.set_context("content")
    for _ in range(150):
        if path.exists():
            time.sleep(0.2)
            try:
                return json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                pass
        time.sleep(0.1)
    return {"name": name, "error": "the surface did not show"}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--binary", required=True)
    ap.add_argument("--geckodriver", default="geckodriver")
    args = ap.parse_args()

    o = Options()
    o.binary_location = args.binary
    for key, value in {
        "intl.locale.requested": "ar",
        "browser.aboutwelcome.enabled": False,
        "browser.startup.homepage_override.mstone": "ignore",
        "browser.shell.checkDefaultBrowser": False,
        "app.update.disabledForTesting": True,
        "ui.prefersReducedMotion": 1,
    }.items():
        o.set_preference(key, value)
    o.add_argument("-remote-allow-system-access")
    o.set_capability("unhandledPromptBehavior", "ignore")
    driver = webdriver.Firefox(options=o, service=Service(args.geckodriver))
    failed = False
    try:
        driver.set_window_rect(0, 0, 1280, 800)
        driver.get("data:text/html;charset=utf-8,<title>سديم</title><p>صفحة اختبار</p>")
        with tempfile.TemporaryDirectory() as tmp:
            for n, (name, script) in enumerate(SURFACES.items()):
                result = run(driver, name, script, Path(tmp) / f"{n}.json")
                if "error" in result:
                    failed = True
                    print(f"FAIL {name}: {result['error']}")
                    continue
                state = "FAIL" if result["problems"] else "ok"
                failed |= bool(result["problems"])
                print(f"{state} {name}: {result['texts']} Arabic texts")
                for problem in result["problems"]:
                    print(f"  {problem}")
                for label in result["cropped"]:
                    print(f"  cut short on purpose: {label}")
    finally:
        driver.quit()
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
