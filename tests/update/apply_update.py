#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""A real N to N+1 update: an unpacked Sadim N checks a local copy of its
update file, downloads the signed MAR for N+1, stages it with Sadim's own
updater, restarts, and must come back as N+1 with the same profile.

Adapted from Mozilla's testing/update/test_apply_update.py (MPL-2.0), which
drives the About dialog with Marionette; this one drives AppUpdater, the
module the About dialog uses, over Marionette's wire protocol, with the
standard library only. internal firefox-engineering notes sections 4.9 and
7.5.

    python3 tests/update/apply_update.py --install DIR --mar N+1.mar \
        --channel dev --target Linux_x86_64-gcc3 [--replace-certs KEY_DIR] \
        [--partial N-to-N+1.partial.mar [--fallback]]

--install is the folder with the sadim binary; it is updated in place, so
pass a copy. --replace-certs is for local runs only: it swaps the
certificate in DIR's updater for the throwaway one in KEY_DIR (made by
updatetools.make_test_keys), as Mozilla's update-verify does. Release
candidates run without it, against the committed certificates.

--partial offers a partial MAR before the complete one, as Sadim's update
files do once a channel has a previous release: the client must download the
partial and never the complete MAR. --fallback first changes one file the
partial patches, as on a build the partial was not made from: the updater
must refuse the partial before it changes anything, and the client must then
download the complete MAR and still land on N+1 (UpdateService.sys.mjs,
handleFallbackToCompleteUpdate).
"""

import argparse
import configparser
import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from updatetools import REPO, mux, replace_certs  # noqa: E402

COMPILED_HOST = "https://github.com/SaqrCorp/SadimBrowser/releases/download/updates/"
WINDOWS = platform.system() == "Windows"


def log(msg):
    print(f"[update-test] {msg}", flush=True)


def app_ini(install):
    ini = configparser.ConfigParser(interpolation=None)
    ini.read(Path(install) / "application.ini")
    return ini["App"]["Version"], ini["App"]["BuildID"]


class Marionette:
    """Just enough of Marionette's wire protocol: length-prefixed JSON."""

    def __init__(self, port, timeout=90):
        deadline = time.time() + timeout
        while True:
            try:
                self.sock = socket.create_connection(("127.0.0.1", port), timeout=5)
                self.sock.settimeout(600)
                self._read()
                break
            except OSError:
                if time.time() > deadline:
                    raise
                time.sleep(1)
        self.id = 0

    def _read(self):
        size = b""
        while not size.endswith(b":"):
            chunk = self.sock.recv(1)
            if not chunk:
                raise ConnectionError("Marionette closed the connection")
            size += chunk
        length, body = int(size[:-1]), b""
        while len(body) < length:
            chunk = self.sock.recv(length - len(body))
            if not chunk:
                raise ConnectionError("Marionette closed the connection")
            body += chunk
        return json.loads(body)

    def send(self, command, params=None):
        self.id += 1
        data = json.dumps([0, self.id, command, params or {}]).encode()
        self.sock.sendall(str(len(data)).encode() + b":" + data)
        _, _, error, result = self._read()
        if error:
            raise RuntimeError(f"{command}: {error}")
        return result

    def run(self, script):
        """Run async chrome JavaScript; the script calls `done(value)`."""
        body = f"const done = arguments[arguments.length - 1];\n{script}"
        return self.send("WebDriver:ExecuteAsyncScript", {"script": body, "args": []})["value"]

    def start(self):
        self.send("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"moz:accessibilityChecks": False}}})
        self.send("WebDriver:SetTimeouts", {"script": 600000})
        self.send("Marionette:SetContext", {"value": "chrome"})


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_server(folder):
    proc = subprocess.Popen(
        ["node", str(REPO / "tests" / "update" / "serve.mjs"), str(folder)],
        stdout=subprocess.PIPE, text=True,
    )
    first = proc.stdout.readline().split()
    if first[:1] != ["listening"]:
        raise RuntimeError("the update server did not start")
    requests = []
    threading.Thread(target=lambda: [requests.append(line.strip()) for line in proc.stdout], daemon=True).start()
    return proc, int(first[1]), requests


def spoil_for_partial(install, partial):
    """Change one file the partial patches, so it no longer fits this install.

    The updater checks each file's size and CRC before it patches anything
    (updater.cpp LoadSourceFile), so the whole partial fails and the install
    stays as it was. platform.ini when the partial patches it (an INI comment
    changes nothing the browser reads), else the first patched file, one byte
    longer.
    """
    mar = mux.read_mar(partial)
    manifest = mux.read_member(mar, "updatev3.manifest").decode()
    targets = [line.split('"')[3] for line in manifest.splitlines() if line.startswith("patch ")]
    if not targets:
        raise RuntimeError(f"{partial.name} patches no file")
    name = "platform.ini" if "platform.ini" in targets else targets[0]
    with open(install / name, "ab") as f:
        f.write(b"\n; changed by the update test\n" if name.endswith(".ini") else b"\0")
    return name


def launch(binary, profile, env):
    args = [str(binary), "--profile", str(profile), "--no-remote", "--marionette", "--remote-allow-system-access"]
    return subprocess.Popen(args, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


CHECK = """
const { AppUpdater } = ChromeUtils.importESModule("resource://gre/modules/AppUpdater.sys.mjs");
const S = AppUpdater.STATUS;
const names = Object.fromEntries(Object.entries(S).map(([k, v]) => [v, k]));
const seen = [];
const u = new AppUpdater();
u.addListener(status => {
  seen.push(names[status]);
  if (status == S.DOWNLOAD_AND_INSTALL) u.allowUpdateDownload();
  if (status == S.READY_FOR_RESTART) done({ ok: true, seen });
  if ([S.NO_UPDATES_FOUND, S.DOWNLOAD_FAILED, S.INTERNAL_ERROR, S.CHECKING_FAILED, S.NO_UPDATER,
       S.UPDATE_DISABLED_BY_POLICY, S.OTHER_INSTANCE_HANDLING_UPDATES, S.UNSUPPORTED_SYSTEM,
       S.MANUAL_UPDATE].includes(status)) done({ ok: false, seen });
});
u.check();
"""

FACTS = """
const { UpdateUtils } = ChromeUtils.importESModule("resource://gre/modules/UpdateUtils.sys.mjs");
done({ url: Services.appinfo.updateURL, channel: UpdateUtils.UpdateChannel,
       buildID: Services.appinfo.appBuildID, version: Services.appinfo.version,
       unelevated: Services.prefs.getBoolPref("app.update.background.allowUpdatesForUnelevatedInstallations", false),
       systemAddons: Services.prefs.getBoolPref("extensions.systemAddon.update.enabled", true) });
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--install", required=True, type=Path)
    parser.add_argument("--mar", required=True, type=Path)
    parser.add_argument("--channel", required=True)
    parser.add_argument("--target", required=True)
    parser.add_argument("--replace-certs", type=Path, help="local runs only: folder from updatetools.make_test_keys")
    parser.add_argument("--partial", type=Path, help="partial MAR from the install's build to --mar's, offered first")
    parser.add_argument("--fallback", action="store_true", help="make the partial not fit; the complete MAR must follow")
    parser.add_argument("--headless", action="store_true")
    args = parser.parse_args()
    if args.fallback and not args.partial:
        parser.error("--fallback needs --partial")

    install = args.install.resolve()
    binary = install / ("sadim.exe" if WINDOWS else "sadim")
    old_version, old_build = app_ini(install)
    facts = mux.inspect(args.mar, f"sadim-{args.channel}")
    log(f"N   {old_version} build {old_build}")
    log(f"N+1 {facts['appVersion']} build {facts['buildID']} ({facts['signatures']} signature, {facts['size']} bytes)")
    if not mux.is_newer(facts, old_version, old_build):
        sys.exit("the MAR is not newer than the install")
    partial = None
    if args.partial:
        partial = mux.inspect_partial(args.partial, facts["channelID"])
        if partial["appVersion"] != facts["appVersion"]:
            sys.exit(f"the partial is for {partial['appVersion']}, the complete MAR for {facts['appVersion']}")
        log(f"partial {args.partial.name} ({partial['signatures']} signature, {partial['size']} bytes)")
    if args.fallback:
        log(f"changed {spoil_for_partial(install, args.partial)}, so the partial no longer fits")

    if args.replace_certs:
        updater = install / ("updater.exe" if WINDOWS else "updater")
        old = (REPO / "updates" / "certs" / "release_primary.der").read_bytes()
        replace_certs(updater, [(old, (args.replace_certs / "release_primary.der").read_bytes())])
        log(f"local run: {updater.name} now trusts the throwaway test certificate")

    work = Path(tempfile.mkdtemp(prefix="sadim-update-"))
    files = work / "files"
    files.mkdir()
    # Served under fixed names, so a partial and a complete MAR with the same
    # file name cannot overwrite each other.
    complete_name, partial_name = "complete.mar", "partial.mar"
    shutil.copy(args.mar, files / complete_name)
    server, port, requests = start_server(files)
    release = {
        "appVersion": facts["appVersion"], "displayVersion": facts["appVersion"], "buildID": facts["buildID"],
        "detailsURL": "https://example.invalid/", "url": f"http://127.0.0.1:{port}/{complete_name}",
        "size": facts["size"], "hashFunction": "sha512", "hashValue": facts["hashValue"],
    }
    if partial:
        shutil.copy(args.partial, files / partial_name)
        release["partial"] = {
            "url": f"http://127.0.0.1:{port}/{partial_name}", "size": partial["size"],
            "hashFunction": "sha512", "hashValue": partial["hashValue"],
        }
    # The same file the `updates` release would hold for this channel and target.
    (files / f"{args.channel}-{args.target}.xml").write_text(mux.update_xml(release))

    # The test points the client at the local server with the AppUpdateURL
    # policy, keeping the compiled file name format (patches/0030).
    (install / "distribution").mkdir(exist_ok=True)
    template = "/%CHANNEL%-%BUILD_TARGET%.xml"
    (install / "distribution" / "policies.json").write_text(json.dumps({"policies": {"AppUpdateURL": f"http://127.0.0.1:{port}{template}"}}))

    profile = work / "profile"
    profile.mkdir()
    mport = free_port()
    (profile / "user.js").write_text("\n".join(f'user_pref("{k}", {json.dumps(v)});' for k, v in {
        "marionette.port": mport,
        "remote.prefs.recommended": False,
        "app.update.disabledForTesting": False,
        "app.update.log": True,
        "app.update.background.scheduling.enabled": False,
        "browser.shell.checkDefaultBrowser": False,
    }.items()) + "\n")
    env = {**os.environ, "MOZ_LOG": ""}
    if args.headless:
        env["MOZ_HEADLESS"] = "1"

    proc = launch(binary, profile, env)
    failed = None
    try:
        m = Marionette(mport)
        m.start()
        before = m.run(FACTS)
        log(f"compiled update URL: {before['url']}")
        assert before["url"] == COMPILED_HOST + "%CHANNEL%-%BUILD_TARGET%.xml", "the update URL is not Sadim's (patches/0030)"
        assert before["channel"] == args.channel, f"channel is {before['channel']}"
        assert before["unelevated"] is True, "allowUpdatesForUnelevatedInstallations is not true"
        assert before["systemAddons"] is False, "system add-on updates are on"

        t0 = time.time()
        result = m.run(CHECK)
        log(f"AppUpdater: {' -> '.join(result['seen'])} in {time.time() - t0:.1f} s")
        assert result["ok"], "the update did not reach READY_FOR_RESTART"
        assert any("force=1" in r for r in requests), "Check for updates did not send force=1"
        if partial:
            asked = [r.split()[1].split("?")[0].lstrip("/") for r in requests if r.startswith("request ")]
            assert partial_name in asked, "the client did not download the partial MAR"
            if args.fallback:
                assert complete_name in asked, "the partial did not fit, and the client did not fall back to the complete MAR"
                log("the partial did not fit; the client fell back to the complete MAR")
            else:
                assert complete_name not in asked, "the client downloaded the complete MAR beside the partial"
                log(f"downloaded the partial only: {partial['size']} bytes instead of {facts['size']}")

        log("restarting to apply")
        try:
            m.run("done(true); Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit | Ci.nsIAppStartup.eRestart);")
        except ConnectionError:
            pass
        deadline = time.time() + 180
        while app_ini(install)[1] != facts["buildID"]:
            if time.time() > deadline:
                raise AssertionError("application.ini still shows build " + app_ini(install)[1])
            time.sleep(1)
        log(f"application.ini now shows build {facts['buildID']}")

        try:
            m = Marionette(mport, timeout=60)
        except OSError:
            log("the restarted browser has no Marionette; starting it again")
            proc = launch(binary, profile, env)
            m = Marionette(mport)
        m.start()
        after = m.run(FACTS)
        assert after["buildID"] == facts["buildID"], f"running build is {after['buildID']}"
        assert after["version"] == facts["appVersion"]
        log(f"PASS: {old_version} build {old_build} -> {after['version']} build {after['buildID']}, same profile")
        try:
            m.send("Marionette:Quit", {"flags": ["eForceQuit"]})
        except ConnectionError:
            pass
    except (AssertionError, RuntimeError, OSError) as e:
        failed = e
    finally:
        time.sleep(2)
        if proc.poll() is None:
            proc.kill()
        server.kill()
        for r in requests:
            log(r)
        roots = [install, Path.home() / ".cache", Path(os.environ.get("LOCALAPPDATA", install)) / "SaqrTech"]
        logs = [f for root in roots for f in root.glob("**/last-update.log")]
        for f in logs:
            log(f"{f}:\n{f.read_text(errors='replace')}")
        shutil.rmtree(work, ignore_errors=True)
    if failed:
        sys.exit(f"FAIL: {failed}")


if __name__ == "__main__":
    main()
