# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Settings, Privacy and Security in a built Sadim: a fresh profile shows no warning, a real failure still shows one.

Settings checks for updates when it opens. This script serves the update file from a local server, which it names
with the AppUpdateURL policy in <browser folder>/distribution/policies.json (written for the run and removed after;
it refuses to run if that file exists). On one profile:
  1. Settings opens on a fresh profile and its own check gets a 404 (the update server is not there): no warning;
  2. a check the server answers (the update service's own checker, as a background check runs it) sets
     sadim.update.serverAnswered, and Settings still shows no warning;
  3. a check fails again, and Settings, given the status its updater reported in step 1, shows the update line and
     the problem header. (Settings reuses its updater's last status when it opens again, so the script sets it.)
Needs a built browser, so CI's unit job runs only rules.test.mjs.
Setup: python3 -m venv .venv && .venv/bin/pip install -r tests/bench/requirements.txt (selenium), and geckodriver.
Run:   .venv/bin/python tests/warnings/settings.py --binary /path/to/sadim [--geckodriver geckodriver]
"""
import argparse, http.server, json, sys, threading
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait

# AppUpdater.STATUS (toolkit/mozapps/update/AppUpdater.sys.mjs)
NO_UPDATES_FOUND, CHECKING_FAILED = 7, 14
SERVER = {"answers": False}


class UpdateServer(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if SERVER["answers"]:
            self.send_response(200)
            self.send_header("Content-Type", "text/xml")
            self.end_headers()
            self.wfile.write(b'<?xml version="1.0"?><updates></updates>')
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, *_):
        pass


STATE = """
const card = document.querySelector('security-privacy-card');
return JSON.stringify({
  status: card.appUpdateStatus,
  header: card.shadowRoot.querySelector('#heading').getAttribute('data-l10n-id'),
  alerts: [...card.shadowRoot.querySelectorAll('li.status-alert p[data-l10n-id]')].map(p => p.dataset.l10nId),
  warnings: Object.values(card.setting.deps).filter(w => w.id.startsWith('warning') && w.visible).map(w => w.id),
});
"""


def settings_after_check(d, want_status):
    d.get("about:preferences#privacy")
    WebDriverWait(d, 60, poll_frequency=0.3).until(lambda _: d.execute_script(
        f"return document.querySelector('security-privacy-card')?.appUpdateStatus == {want_status}"))
    d.execute_async_script("const done = arguments[0]; document.querySelector('security-privacy-card')"
                           ".updateComplete.then(() => requestAnimationFrame(() => done()));")
    return json.loads(d.execute_script(STATE))


def background_check(d):
    """One check through the update service's checker, as a background check makes it."""
    d.set_context("chrome")
    try:
        return json.loads(d.execute_async_script("""
          const done = arguments[0];
          const checker = Cc['@mozilla.org/updates/update-checker;1'].getService(Ci.nsIUpdateChecker);
          checker.checkForUpdates(checker.BACKGROUND_CHECK).result.then(r => done(JSON.stringify({
            succeeded: r.succeeded,
            answered: Services.prefs.getBoolPref('sadim.update.serverAnswered', false),
          })));"""))
    finally:
        d.set_context("content")


def settings_with_status(d, status):
    d.get("about:preferences#privacy")
    WebDriverWait(d, 60, poll_frequency=0.3).until(lambda _: d.execute_script(
        "return !!document.querySelector('security-privacy-card')?.shadowRoot?.querySelector('#heading')"))
    d.execute_script(f"document.querySelector('security-privacy-card').appUpdateStatus = {status};")
    d.execute_async_script("const done = arguments[0]; document.querySelector('security-privacy-card')"
                           ".updateComplete.then(() => requestAnimationFrame(() => done()));")
    return json.loads(d.execute_script(STATE))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--binary", required=True)
    ap.add_argument("--geckodriver", default="geckodriver")
    args = ap.parse_args()
    policies = Path(args.binary).resolve().parent / "distribution" / "policies.json"
    if policies.exists():
        sys.exit(f"{policies} exists; this script writes its own and will not replace it")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), UpdateServer)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    policies.parent.mkdir(exist_ok=True)
    policies.write_text(json.dumps({"policies": {
        "AppUpdateURL": f"http://127.0.0.1:{srv.server_address[1]}/update.xml"}}))
    failures = []

    def check(name, got, want):
        ok = all(got[k] == v for k, v in want.items())
        print("ok  " if ok else "FAIL", name, json.dumps(got))
        if not ok:
            failures.append(name)

    try:
        o = Options()
        o.binary_location = args.binary
        o.add_argument("-headless")
        # System access comes from geckodriver's --allow-system-access below; geckodriver 0.37 refuses the browser
        # argument in capabilities.
        # WebDriver's recommended preferences turn update checks, the popup blocker and password saving off; a real
        # profile has them on.
        o.set_preference("app.update.disabledForTesting", False)
        o.set_preference("signon.rememberSignons", True)
        o.set_preference("dom.disable_open_during_load", True)
        o.set_preference("browser.aboutwelcome.enabled", False)
        d = webdriver.Firefox(options=o, service=Service(args.geckodriver, service_args=["--allow-system-access"]))
        try:
            quiet = {"header": "security-privacy-status-ok-header", "alerts": [], "warnings": []}
            check("fresh profile, update server not there", settings_after_check(d, CHECKING_FAILED), quiet)
            check("fresh profile, nothing remembered", background_check(d), {"succeeded": False, "answered": False})
            SERVER["answers"] = True
            check("the update server answers", background_check(d), {"succeeded": True, "answered": True})
            check("no warning after it answered", settings_with_status(d, NO_UPDATES_FOUND), quiet)
            SERVER["answers"] = False
            check("a check fails after the server answered", background_check(d), {"succeeded": False, "answered": True})
            check("the update line shows", settings_with_status(d, CHECKING_FAILED), {
                "header": "security-privacy-status-problem-header",
                "alerts": ["security-privacy-status-update-error-label"],
                "warnings": [],
            })
        finally:
            d.quit()
    finally:
        policies.unlink()
        if not any(policies.parent.iterdir()):
            policies.parent.rmdir()
        srv.shutdown()
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
