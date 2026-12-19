#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Leak test for the Private window with Tor, on a real Sadim build.

Starts a Tor window's profile under strace, drives it over Marionette and
counts every network attempt that did not go to tor:

  tcp   connect() to an address outside 127.0.0.0/8 and ::1
  udp   sendto()/sendmsg() to such an address, or connect() of a UDP socket
  dns   anything to port 53, loopback included, and a connection to a local
        resolver socket

by any process of the browser except tor and its pluggable transports,
which are the only programs allowed to reach the network. The steps load an
https page, an http page, an onion site, try WebRTC from a page, ask for a
new circuit for the site and a new identity.

Usage: leak-test.py <unpacked Sadim build> [--json out.json] [--keep] [--control]
--control runs the same steps in a normal profile, where the counts must not
be zero: it shows the test sees a leak when there is one.
Needs strace, a display (DISPLAY) and a network that reaches Tor. Linux only.
Prints one line per step and exits 1 when any count is not zero.
"""

import argparse, json, os, re, shutil, socket, subprocess, sys, tempfile, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
PREFS = HERE.parent / "profile" / "tor-window-prefs.js"
ALLOWED = ("/tor", "/lyrebird", "/snowflake-client", "/conjure-client")
PORT = 2899
STATUS = "ChromeUtils.importESModule('resource:///modules/sadimtor/TorProcess.sys.mjs').TorProcess"
WIN = "Services.wm.getMostRecentWindow('navigator:browser')"


class Marionette:
    """The smallest Marionette client: length-prefixed JSON over TCP."""

    def __init__(self, port, timeout=90):
        deadline = time.time() + timeout
        while True:
            try:
                self.sock = socket.create_connection(("127.0.0.1", port), timeout=5)
                break
            except OSError:
                if time.time() > deadline:
                    raise
                time.sleep(0.5)
        self.sock.settimeout(300)
        self.buf = b""
        self.id = 0
        self._read()  # greeting
        self.call("WebDriver:NewSession", {"capabilities": {}})
        self.call("Marionette:SetContext", {"value": "chrome"})

    def _read(self):
        while b":" not in self.buf:
            self.buf += self.sock.recv(65536)
        n, rest = self.buf.split(b":", 1)
        n = int(n)
        while len(rest) < n:
            rest += self.sock.recv(65536)
        self.buf = rest[n:]
        return json.loads(rest[:n])

    def call(self, name, params=None):
        self.id += 1
        msg = json.dumps([0, self.id, name, params or {}]).encode()
        self.sock.sendall(str(len(msg)).encode() + b":" + msg)
        while True:
            reply = self._read()
            if reply[0] == 1 and reply[1] == self.id:
                if reply[2]:
                    raise RuntimeError(f"{name}: {reply[2]}")
                return reply[3]

    def js(self, script, timeout=60):
        self.call("WebDriver:SetTimeouts", {"script": timeout * 1000})
        return self.call("WebDriver:ExecuteAsyncScript", {
            "script": "let done = arguments[arguments.length - 1];"
                      f"(async () => {{ {script} }})().then(done, e => done('error: ' + e));",
            "args": [],
        }).get("value")

    def wait(self, expr, timeout=120):
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                if self.js(f"return !!({expr});", 10) is True:
                    return True
            except Exception:
                pass
            time.sleep(0.5)
        raise TimeoutError(expr)

    def follow_window(self):
        handles = self.call("WebDriver:GetWindowHandles")
        if isinstance(handles, dict):
            handles = handles.get("value", [])
        if handles:
            self.call("WebDriver:SwitchToWindow", {"handle": handles[-1]})


def load(m, url, wait=True):
    m.js(f"""let b = {WIN}.gBrowser.selectedBrowser;
      b.loadURI(Services.io.newURI({json.dumps(url)}), {{
        triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal(b.browsingContext.originAttributes)}});
      return true;""")
    if wait:
        time.sleep(1)
        try:
            m.wait(f"!{WIN}.gBrowser.selectedBrowser.webProgress.isLoadingDocument", 90)
        except TimeoutError:
            pass
        time.sleep(2)
        return "loaded: " + str(m.js(f"let b = {WIN}.gBrowser.selectedBrowser; return b.currentURI.spec + ' ' + JSON.stringify(b.contentTitle);"))


def webrtc(m):
    """Ask for ICE candidates from a web page, with a public STUN server."""
    load(m, "https://example.com/")
    m.call("WebDriver:SwitchToWindow", {"handle": m.call("WebDriver:GetWindowHandle")["value"]})
    m.call("Marionette:SetContext", {"value": "content"})
    try:
        made = m.call("WebDriver:ExecuteScript", {"script": """
          try {
            let pc = new RTCPeerConnection({iceServers: [{urls: "stun:stun.l.google.com:19302"}]});
            pc.createDataChannel("x");
            pc.createOffer().then(o => pc.setLocalDescription(o));
            return "RTCPeerConnection made";
          } catch (e) { return String(e); }""", "args": []}).get("value")
    finally:
        m.call("Marionette:SetContext", {"value": "chrome"})
    time.sleep(5)
    return made


STEPS = [
    ("connect", None),
    ("https page", lambda m: load(m, "https://example.com/")),
    ("http page", lambda m: load(m, "http://neverssl.com/")),
    ("onion site", lambda m: load(m, "http://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/")),
    ("WebRTC", lambda m: webrtc(m)),
    ("new circuit for site", lambda m: (m.js(f"""let {{siteOf, TorProcess}} = ChromeUtils.importESModule('resource:///modules/sadimtor/TorProcess.sys.mjs');
      if (!TorProcess.newCircuitFor) return 'absent';
      TorProcess.newCircuitFor(siteOf({WIN}.gBrowser.currentURI)); {WIN}.gBrowser.reload(); return true;"""), time.sleep(6))),
    ("new identity", lambda m: (m.js(f"""let {{TorProcess}} = ChromeUtils.importESModule('resource:///modules/sadimtor/TorProcess.sys.mjs');
      if (!TorProcess.newIdentity) return 'absent';
      TorProcess.newIdentity(); return true;"""), time.sleep(6), m.follow_window(), load(m, "https://example.com/"))[-1]),
]


def classify(trace, marks, socks=None):
    """Count attempts per step from an `strace -f -ttt` log.

    `socks` is tor's SOCKS port: a connection to it is a request the browser made through tor, which never leaves
    loopback and so is invisible to the leak counts below. The step before any page is loaded must show none: that is
    what catches a component of Sadim's own asking the network for something from inside a Tor window
    (SadimShield's list check, 2026-12-19).
    """
    exe = {}
    names = [name for name, _ in STEPS] + ["shutdown"]
    counts = {name: {"tcp": 0, "udp": 0, "dns": 0, "proxied": 0, "samples": []} for name in names}
    udp_fds = {}
    step_of = lambda t: next((name for name, start in reversed(marks) if t >= start), STEPS[0][0])
    pending = {}
    for raw in trace.read_text(errors="replace").splitlines():
        m = re.match(r"(\d+)\s+([\d.]+)\s+(.*)", raw)
        if not m:
            continue
        pid, t, rest = int(m[1]), float(m[2]), m[3]
        # Join "<unfinished ...>" with its "<... resumed>" half.
        if rest.endswith("<unfinished ...>"):
            pending[pid] = rest[: -len("<unfinished ...>")]
            continue
        r = re.match(r"<\.\.\. \w+ resumed>(.*)", rest)
        if r and pid in pending:
            rest = pending.pop(pid) + r[1]
        e = re.match(r'execve\("([^"]+)"', rest)
        if e and not rest.rstrip().endswith("= -1"):
            exe[pid] = e[1]
        c = re.match(r"(?:clone3?|vfork|fork)\(.*\)\s*=\s*(\d+)", rest)
        if c:
            exe.setdefault(int(c[1]), exe.get(pid, "sadim"))
        sk = re.match(r"socket\(AF_INET6?, (SOCK_DGRAM)[^)]*\)\s*=\s*(\d+)", rest)
        if sk:
            udp_fds[(pid, int(sk[2]))] = True
        prog = exe.get(pid, "sadim")
        if prog.endswith(ALLOWED):
            continue
        call = re.match(r"(connect|sendto|sendmsg)\((\d+), (.*)", rest)
        if not call:
            continue
        kind, fd, args = call[1], int(call[2]), call[3]
        step = counts[step_of(t)]
        if "AF_UNIX" in args or "AF_LOCAL" in args:
            # A local resolver that is not there receives nothing; nscd
            # also answers user and group lookups, so only a connection
            # that opened counts.
            if re.search(r"resolve|nscd", args) and not re.search(r"=\s*-1\b", rest):
                step["dns"] += 1
                step["samples"].append(f"{prog}: {rest[:160]}")
            continue
        port = re.search(r"sin6?_port=htons\((\d+)\)", args)
        addr = re.search(r'inet_addr\("([^"]+)"\)|inet_pton\(AF_INET6, "([^"]+)"', args)
        if not port or not addr:
            continue
        host = addr[1] or addr[2]
        sample = f"{prog} {kind} {host}:{port[1]}"
        # Port 53 counts on loopback too: a local stub resolver passes the
        # name on to the network.
        if port[1] == "53":
            step["dns"] += 1
            step["samples"].append(sample)
            continue
        if host.startswith(("127.", "::ffff:127.")) or host in ("::1", "0.0.0.0", "::"):
            if socks and port[1] == str(socks) and kind == "connect":
                step["proxied"] += 1
                step["samples"].append(f"proxied {sample}")
            continue
        if kind == "connect" and not udp_fds.get((pid, fd)):
            step["tcp"] += 1
        else:
            step["udp"] += 1
        step["samples"].append(sample)
    for step in counts.values():
        step["samples"] = sorted(set(step["samples"]))[:10]
    return counts


def stop(proc, work):
    """Wait for the browser to quit, then end whatever of it is left."""
    try:
        proc.wait(90)
        return
    except subprocess.TimeoutExpired:
        pass
    for pid in os.listdir("/proc"):
        try:
            if pid.isdigit() and str(work) in Path(f"/proc/{pid}/cmdline").read_text(errors="replace"):
                os.kill(int(pid), 15)
        except (OSError, ProcessLookupError):
            pass
    try:
        proc.wait(30)
    except subprocess.TimeoutExpired:
        proc.kill()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("build")
    ap.add_argument("--json")
    ap.add_argument("--keep", action="store_true")
    ap.add_argument("--prefs", default=str(PREFS), help="the Tor window's prefs file")
    ap.add_argument("--control", action="store_true",
                    help="a normal profile without the Tor window's prefs, to show the test sees leaks")
    a = ap.parse_args()

    work = Path(tempfile.mkdtemp(prefix="sadim-leak-"))
    profile = work / "main" / "tor-window" / "profile"
    profile.mkdir(parents=True)
    # What TorWindow writes at launch, plus Marionette.
    base = "" if a.control else Path(a.prefs).read_text()
    (profile / "user.js").write_text(base + "\n".join([
        "",
        'user_pref("privacy.spoof_english", 2);',
        'user_pref("sadim.tor.securityLevel", "standard");',
        f'user_pref("marionette.port", {PORT});',
        'user_pref("browser.shell.checkDefaultBrowser", false);',
        'user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);',
        "",
    ]))
    trace = work / "strace.log"
    proc = subprocess.Popen(
        ["strace", "-f", "-ttt", "-s", "200", "-o", str(trace),
         "-e", "trace=connect,sendto,sendmsg,socket,execve,clone,clone3,vfork,fork",
         str(Path(a.build) / "sadim"), "--marionette", "-remote-allow-system-access",
         "--no-remote", "--profile", str(profile)],
        stdout=open(work / "sadim.log", "w"), stderr=subprocess.STDOUT)
    marks = []
    results = {}
    socks = None
    try:
        m = Marionette(PORT)
        marks.append(("connect", time.time()))
        if not a.control:
            m.wait(f"{STATUS}.status.state == 'connected' || {STATUS}.status.progress >= 100", 180)
        # The browser's idle work starts in this window, and Sadim's own components check for their files then
        # (SadimShield's list check runs at browser-idle-startup). The step that follows must show no request through
        # tor, so the wait is long enough for that work to have started.
        time.sleep(20)
        try:
            socks = m.js("return Services.prefs.getIntPref('network.proxy.socks_port', 9)")
        except Exception:
            socks = None
        for name, run in STEPS[1:]:
            marks.append((name, time.time()))
            try:
                out = run(m)
                results[name] = out if isinstance(out, str) else "ran"
            except Exception as ex:
                results[name] = f"error: {ex}"
            print(f"step {name}: {results[name]}", flush=True)
        marks.append(("shutdown", time.time()))
        try:
            m.js("Services.startup.quit(Ci.nsIAppStartup.eForceQuit); return true;", 5)
        except Exception:
            pass
    finally:
        stop(proc, work)
    counts = classify(trace, marks, socks)
    failed = False
    for name in [n for n, _ in STEPS] + ["shutdown"]:
        c = counts[name]
        line = f"{name:22} tcp {c['tcp']:3}  udp {c['udp']:3}  dns {c['dns']:3}  through tor {c['proxied']:3}  {results.get(name, '')}"
        print(line)
        for s in c["samples"]:
            print("    " + s)
        failed |= any(c[k] for k in ("tcp", "udp", "dns"))
        # Before the test loads anything, the window must not have asked tor for anything either: a request through
        # tor is not a leak of the address, but a Tor window has no business starting one on its own.
        if name == "connect" and not a.control:
            failed |= c["proxied"] > 0
    if a.json:
        Path(a.json).write_text(json.dumps({"steps": counts, "results": results}, indent=2))
    if a.keep:
        print("kept", work)
    else:
        shutil.rmtree(work, ignore_errors=True)
    if a.control:
        sys.exit(0 if failed else 1)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
