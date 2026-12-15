# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""SShield benchmark: what each browser's blocking costs and saves on a fixed list of real sites.

Browsers (name=path for Gecko, name=chromium:path for a Chromium browser; BROWSERS below has the defaults):
  esr            stock Firefox ESR, fresh profile, defaults (ETP Standard)
  sadim          the newest Sadim CI build, its defaults (ETP Standard)
  sadim-privacy  Sadim with PR #21 (ETP Strict set at first start, HTTPS-Only, DoH)
  sadim-ubo      sadim-privacy plus uBlock Origin, installed in the profile
  brave          Brave, default Shields (Standard), launched by this script and driven over CDP
  esr-ubo        stock Firefox ESR plus uBlock Origin
  shield         a Sadim build with SShield (docs/SHIELD.md), Standard level, lists from --shield-bundle, or
                 with --shield-live the signed bundle SShield's server publishes
  shield-off     the same build with SShield off
  shield-off-ubo the same build with SShield off, plus uBlock Origin
  chrome, edge   optional Chromium entries, not run unless named in --browsers

Per site and browser, in a fresh tab of a warm browser (started, lists loaded), HTTP cache cleared first:
  load_ms   navigation start to the load event end (Navigation Timing, in the page)
  quiet_ms  navigation to the last request of the tab before 3 s without a new one (cap 30 s from navigation)
  mb        bytes over the wire for the tab's requests (Gecko: nsIHttpChannel.transferSize of the tab's
            channels; Chromium: Network.loadingFinished encodedDataLength, responses from cache count 0)
  requests, blocked  requests the tab made and requests the browser's protection stopped (Gecko: a URL
            classifier error or NS_ERROR_ABORT from an add-on; Chromium: net::ERR_BLOCKED_BY_CLIENT)
  cpu_ms    utime + stime of the browser's whole process tree from navigation to network quiet
            (/proc/<pid>/stat sampled every 200 ms, last value kept per process, so processes that exit count)
  pss_mb    PSS of the whole process tree after the load settles (/proc/<pid>/smaps_rollup)
  breakage  load error, under 500 characters of text, or a challenge or "access denied" title
  a 1366x900 JPEG screenshot under 150 KB in <out>/shots/
The video entry (YouTube) plays 60 s and records dropped and total frames, CPU, bytes, ads and sign-in walls.

Setup: python3 -m venv .venv && .venv/bin/pip install -r requirements.txt; geckodriver 0.37.1 beside this file
(or --geckodriver); an X display (Xvfb :86 -screen 0 1440x900x24 -nolisten tcp).
Run:   .venv/bin/python protection_bench.py --display :86 --rounds 3 --out out
       .venv/bin/python protection_bench.py --rounds 1 --sites en-wikipedia,bbc-news --browsers esr,brave
Profiles persist in --profiles; each is set up once (lists, uBO selfie, Brave's ad-block components) and
reused, so every round starts warm. Results are written after every measurement.
"""
import argparse, base64, io, json, os, platform, re, shutil, socket, statistics, subprocess, threading, time
import urllib.parse, urllib.request
from pathlib import Path

import websocket
from PIL import Image
from selenium import webdriver
from selenium.common.exceptions import WebDriverException
from selenium.webdriver.common.by import By
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service

HERE = Path(__file__).resolve().parent
# Where the browsers under test are unpacked (esr/, sadim-unique/, sadim-privacy/, brave/, ubo.xpi).
B = Path(os.environ.get("BENCH_BROWSERS", HERE / "browsers"))
BROWSERS = {
    "esr": str(B / "esr/firefox/firefox"),
    "sadim": str(B / "sadim-unique/sadim/sadim"),
    "sadim-privacy": str(B / "sadim-privacy/sadim/sadim"),
    "sadim-ubo": str(B / "sadim-privacy/sadim/sadim"),
    "brave": "chromium:" + str(B / "brave/brave"),
    "esr-ubo": str(B / "esr/firefox/firefox"),
    # A Sadim build with SShield; name it as shield=<path>, and the same for the two below.
    "shield": str(B / "sadim-shield/sadim/sadim"),
    "shield-off": str(B / "sadim-shield/sadim/sadim"),
    "shield-off-ubo": str(B / "sadim-shield/sadim/sadim"),
    # Optional, not installed on the benchmark machine; name them in --browsers to run them.
    "chrome": "chromium:/opt/google/chrome/chrome",
    "edge": "chromium:/opt/microsoft/msedge/msedge",
}
DEFAULT_BROWSERS = ["esr", "sadim", "sadim-privacy", "sadim-ubo", "brave"]
UBO = {name: B / "ubo.xpi" for name in ("sadim-ubo", "esr-ubo", "shield-off-ubo")}
# SShield in the browsers that have it: on, with the bundle --shield-bundle serves, or off.
SHIELD = {"shield": "on", "shield-off": "off", "shield-off-ubo": "off"}
UBO_ID = "uBlock0@raymondhill.net"
VIEW = (1366, 900)
CAP_S, QUIET_S, POLL_S, SAMPLE_S = 30, 3, 0.5, 0.2
SHOT_MAX = 150_000
# Prefs for every Gecko browser. geckodriver points Remote Settings at a dummy server and Marionette applies
# its test prefs (popup blocker off among them); both would change what is measured, so both are undone.
GECKO_PREFS = {
    "browser.aboutwelcome.enabled": False,
    "termsofuse.bypassNotification": True,
    "browser.startup.homepage_override.mstone": "ignore",
    "datareporting.policy.dataSubmissionEnabled": False,
    "remote.prefs.recommended": False,
    "services.settings.server": "https://firefox.settings.services.mozilla.com/v1",
}
ADDON_PREFS = {"extensions.autoDisableScopes": 0, "extensions.enabledScopes": 15}
CHROMIUM_ARGS = ["--no-first-run", "--no-default-browser-check", "--password-store=basic"]
# Titles of pages that stand between the user and the site (tests/privacy/blocking.py).
BLOCKED_TITLE = re.compile(r"just a moment|لحظة|access denied|رفض الوصول|robot or human|attention required|error page|"
                           r"confirm you are human|verification required", re.I)
# A request every blocker in the list knows; the readiness probe loads it on example.com.
PROBE_URL = "https://example.com/"
PROBE_AD = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"

# --- Gecko: chrome-context scripts (Marionette, geckodriver --allow-system-access) -------------------------
MONITOR = r"""
if (!window.__pb) {
  const m = { chans: [], last: {}, cur: 0, redir: new Map(), ids: new Map() };
  // Every HTTP channel. A tab's own channels carry its browserId. Channels with no browsing context and a web
  // page's principal are service and shared workers; they count for the tab under measurement (m.cur), as
  // its service worker fetches for it. System (Firefox's own) and add-on traffic is left out.
  m.obs = { observe(s) {
    try {
      const ch = s.QueryInterface(Ci.nsIHttpChannel), li = ch.loadInfo, bc = li.browsingContext;
      const ext = li.triggeringPrincipal?.addonId || li.loadingPrincipal?.addonId || "";
      let bid = bc ? bc.browserId : 0, worker = false, wsite = "";
      if (!bid) {
        const pr = li.loadingPrincipal || li.triggeringPrincipal;
        if (!m.cur || ext || !pr || pr.isSystemPrincipal || !pr.isContentPrincipal) return;
        bid = m.cur; worker = true;
        try { wsite = pr.baseDomain; } catch (e) {}
      }
      const known = m.ids.get(ch.channelId);
      if (known) { known.hop = false; return; }  // already added by the sink below; it is a request too
      const c = { ch, id: ch.channelId, bid, ext, worker, wsite, hop: false };
      m.chans.push(c); m.ids.set(c.id, c);
      if (!ext) m.last[bid] = Date.now();
    } catch (e) {}
  } };
  Services.obs.addObserver(m.obs, "http-on-opening-request");
  // Where each redirect went, through a global channel event sink (as Firefox's devtools record it): a
  // stand-in script (SmartBlock shim, add-on surrogate) is a redirect to a non-HTTP URL; a service worker's
  // interception is an internal redirect to the same URL. When the worker lets the request through, Firefox
  // opens a new channel by a second internal redirect that http-on-opening-request never reports; it carries
  // the bytes, so it is added here as a hop (bytes and blocks count, the request was counted once already).
  const sink = { QueryInterface: ChromeUtils.generateQI(["nsIChannelEventSink"]),
    asyncOnChannelRedirect(o, n, flags, cb) {
      try {
        m.redir.set(o.QueryInterface(Ci.nsIHttpChannel).channelId, { to: n.URI.spec, flags });
        if (flags & Ci.nsIChannelEventSink.REDIRECT_INTERNAL) {
          const nc = n.QueryInterface(Ci.nsIHttpChannel), bc = n.loadInfo.browsingContext;
          let intercepted = false;
          try { n.QueryInterface(Ci.nsIInterceptedChannel); intercepted = true; } catch (e) {}
          if (bc && !intercepted && !m.ids.has(nc.channelId)) {
            const c = { ch: nc, id: nc.channelId, bid: bc.browserId, ext: "", worker: false, wsite: "", hop: true };
            m.chans.push(c); m.ids.set(c.id, c); m.last[c.bid] = Date.now();
          }
        }
      } catch (e) {}
      cb.onRedirectVerifyCallback(Cr.NS_OK);
    } };
  const cid = Services.uuid.generateUUID(), contract = "@saqr.tech/protection-bench/sink;1";
  Components.manager.QueryInterface(Ci.nsIComponentRegistrar).registerFactory(cid, "protection-bench sink",
    contract, { createInstance(iid) { return sink.QueryInterface(iid); } });
  Services.catMan.addCategoryEntry("net-channel-event-sinks", contract, contract, false, true);
  window.__pb = m;
}
return true;
"""
# Forget the last page's channels, attribute workers to this tab, clear the HTTP cache (memory and disk).
BEGIN = r"""
const m = window.__pb;
m.chans = []; m.last = {}; m.redir.clear(); m.ids.clear(); m.cur = arguments[0];
Services.cache2.clear();
return Date.now();
"""
POLL = r"""
const m = window.__pb, bid = arguments[0], b = gBrowser.selectedBrowser;
let n = 0;
for (const c of m.chans) if (c.bid == bid && !c.ext && !c.worker && !c.hop) n++;
return { n, last: m.last[bid] || 0, now: Date.now(), loading: b.webProgress.isLoadingDocument,
         url: b.currentURI.spec, selected: b.browserId == bid };
"""
TALLY = r"""
const bid = arguments[0], m = window.__pb;
const cls = new Set([Cr.NS_ERROR_TRACKING_URI, Cr.NS_ERROR_FINGERPRINTING_URI, Cr.NS_ERROR_CRYPTOMINING_URI,
  Cr.NS_ERROR_SOCIALTRACKING_URI, Cr.NS_ERROR_EMAILTRACKING_URI].filter(x => x !== undefined));
const r = { requests: 0, worker_requests: 0, worker_other_site: 0, blocked_list: 0, blocked_addon: 0,
            blocked_replaced: 0, sw_intercepted: 0, sw_passthrough_hops: 0, hop_bytes: 0, aborted_other: 0,
            failed: 0, bytes: 0, worker_bytes: 0, third_party: 0 };
let base = "";
try { base = Services.eTLD.getBaseDomainFromHost(gBrowser.selectedBrowser.currentURI.host); } catch (e) {}
for (const c of m.chans) {
  if (c.bid != bid || c.ext) continue;
  if (c.worker && c.wsite != base) { r.worker_other_site++; continue; }
  let st = 0, why = 0, size = 0;
  try { st = c.ch.status; size = c.ch.transferSize; } catch (e) {}
  try { why = c.ch.loadInfo.requestBlockingReason; } catch (e) {}
  r.bytes += size;
  if (c.worker) { r.worker_requests++; r.worker_bytes += size; }
  else if (c.hop) { r.sw_passthrough_hops++; r.hop_bytes += size; }
  else r.requests++;
  try { if (!c.worker && !c.hop && Services.eTLD.getBaseDomain(c.ch.URI) != base) r.third_party++; } catch (e) {}
  const rd = m.redir.get(c.id);
  if (cls.has(st)) r.blocked_list++;
  // An add-on's webRequest cancel is NS_ERROR_ABORT with this reason; a page's own abort has none.
  else if (st == Cr.NS_ERROR_ABORT && why == Ci.nsILoadInfo.BLOCKING_REASON_EXTENSION_WEBREQUEST) r.blocked_addon++;
  else if (st == Cr.NS_ERROR_ABORT) r.aborted_other++;
  else if (st == Cr.NS_BINDING_REDIRECTED && rd && !/^https?:/i.test(rd.to)) r.blocked_replaced++;
  else if (st == Cr.NS_BINDING_REDIRECTED && rd && rd.to == c.ch.URI.spec &&
           (rd.flags & Ci.nsIChannelEventSink.REDIRECT_INTERNAL)) r.sw_intercepted++;
  else if (st && st != Cr.NS_BINDING_REDIRECTED && st != Cr.NS_BINDING_RETARGETED) r.failed++;
}
r.blocked = r.blocked_list + r.blocked_addon + r.blocked_replaced;
return r;
"""
LISTS_READY = r"""
Cc["@mozilla.org/url-classifier/listmanager;1"].getService(Ci.nsIUrlListManager)
  .forceUpdates(Services.prefs.getCharPref("urlclassifier.trackingTable"));
"""
GECKO_STATE = r"""
const P = Services.prefs, g = (k) => { try { const t = P.getPrefType(k);
  return t == P.PREF_STRING ? P.getCharPref(k) : t == P.PREF_INT ? P.getIntPref(k) : t == P.PREF_BOOL ? P.getBoolPref(k) : null;
} catch (e) { return null; } };
const keys = ["browser.contentblocking.category", "dom.security.https_only_mode", "network.trr.mode",
  "network.trr.uri", "cookiebanners.service.mode", "privacy.globalprivacycontrol.enabled",
  "sadim.privacy.etpDefaultApplied", "browser.safebrowsing.provider.mozilla.lastupdatetime",
  "urlclassifier.trackingTable"];
const out = {}; for (const k of keys) out[k] = g(k);
const p = WebExtensionPolicy.getByID(arguments[0]);
out.addon = p ? { id: p.id, name: p.name, active: p.active } : null;
out.open_tabs = gBrowser.tabs.length;
return out;
"""

SHIELD_STATUS = r"""
const done = arguments[arguments.length - 1];
const { SadimShield } = ChromeUtils.importESModule("moz-src:///browser/components/sadimshield/SadimShield.sys.mjs");
SadimShield.status().then(done, e => done({ lastError: String(e) }));
"""

# --- Page scripts, the same for both engines (expressions) ------------------------------------------------
PAGE_INFO = """(() => { const n = performance.getEntriesByType('navigation')[0];
  return { title: document.title, text: (document.body ? document.body.innerText || '' : '').length,
           doc: document.documentURI, href: location.href,
           load: n && n.loadEventEnd > 0 ? Math.round(n.loadEventEnd) : null,
           dcl: n && n.domContentLoadedEventEnd > 0 ? Math.round(n.domContentLoadedEventEnd) : null }; })()"""
INNER = "[innerWidth, innerHeight]"
INJECT_AD = f"""(() => {{ const s = document.createElement('script'); s.src = '{PROBE_AD}';
  document.head.appendChild(s); return true; }})()"""
VIDEO_STATE = """(() => { const v = document.querySelector('video'), p = document.querySelector('#movie_player');
  const q = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
  const text = document.body ? document.body.innerText || '' : '';
  return { video: !!v, paused: v ? v.paused : null, t: v ? v.currentTime : null, muted: v ? v.muted : null,
           w: v ? v.videoWidth : null, h: v ? v.videoHeight : null,
           dropped: q ? q.droppedVideoFrames : null, total: q ? q.totalVideoFrames : null,
           ad: !!(p && p.classList.contains('ad-showing')), signin: /Sign in to confirm/i.test(text),
           adblock_wall: /ad blockers? (are not allowed|violate)|allow YouTube ads/i.test(text),
           error: !!document.querySelector('.ytp-error'), title: document.title }; })()"""
VIDEO_PLAY = """(async () => { const v = document.querySelector('video'); if (!v) return 'no video';
  v.muted = false; try { await v.play(); return 'ok'; } catch (e) { return 'rejected: ' + e.name; } })()"""
YT_PLAY_BUTTONS = [".ytp-large-play-button", ".ytp-play-button", "#movie_player video"]


def env(display):
    e = dict(os.environ, DISPLAY=display)
    e.pop("WAYLAND_DISPLAY", None)
    return e


def kind(binary):
    """A browser is a path (Gecko) or chromium:path."""
    return ("chromium", binary[len("chromium:"):]) if binary.startswith("chromium:") else ("gecko", binary)


# --- /proc: CPU time and memory of a whole process tree -----------------------------------------------------
def proc_table():
    """pid -> (ppid, utime + stime in ticks, start time) for every process."""
    t = {}
    for name in os.listdir("/proc"):
        if name.isdigit():
            try:
                with open(f"/proc/{name}/stat") as f:
                    rest = f.read().rpartition(")")[2].split()
                t[int(name)] = (int(rest[1]), int(rest[11]) + int(rest[12]), rest[19])
            except (OSError, IndexError, ValueError):
                pass
    return t


def tree(root, table=None):
    table = table if table is not None else proc_table()
    kids = {}
    for p, (pp, _, _) in table.items():
        kids.setdefault(pp, []).append(p)
    todo, seen = [root], []
    while todo:
        p = todo.pop()
        if p in table:
            seen.append(p)
            todo += kids.get(p, [])
    return seen


def pss_mb(root):
    total = 0
    for p in tree(root):
        try:
            m = re.search(r"^Pss:\s+(\d+) kB", Path(f"/proc/{p}/smaps_rollup").read_text(), re.M)
            total += int(m.group(1)) if m else 0
        except OSError:
            pass
    return round(total / 1024, 1)


class CpuSampler(threading.Thread):
    """Samples the tree every 200 ms; keeps the last value per process, so processes that exit still count."""
    TICK_MS = 1000 / os.sysconf("SC_CLK_TCK")

    def __init__(self, root):
        super().__init__(daemon=True)
        self.root, self.stop_ev, self.last, self.base = root, threading.Event(), {}, {}
        self.lock = threading.Lock()
        self.sample(base=True)
        self.start()

    def sample(self, base=False):
        table = proc_table()
        with self.lock:
            for p in tree(self.root, table):
                key = (p, table[p][2])
                self.last[key] = table[p][1]
                if base:
                    self.base[key] = table[p][1]

    def run(self):
        while not self.stop_ev.wait(SAMPLE_S):
            self.sample()

    def ms(self):
        with self.lock:
            return round(sum(v - self.base.get(k, 0) for k, v in self.last.items()) * self.TICK_MS)

    def stop(self):
        self.stop_ev.set()
        self.join()
        self.sample()
        return self.ms()


def save_jpeg(png, path):
    """A JPEG of the viewport, cropped to 1366x900, under 150 KB."""
    im = Image.open(io.BytesIO(png)).convert("RGB")
    im = im.crop((0, 0, min(im.width, VIEW[0]), min(im.height, VIEW[1])))
    for q in (70, 60, 50, 40, 30, 20):
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q, optimize=True)
        if buf.tell() <= SHOT_MAX:
            break
    Path(path).write_bytes(buf.getvalue())
    return {"file": Path(path).name, "kb": round(buf.tell() / 1024), "size": list(im.size)}


# --- Gecko through geckodriver ------------------------------------------------------------------------------
class Gecko:
    kind = "gecko"

    def __init__(self, name, path, profile, a):
        self.name, self.path, self.profile, self.a = name, path, Path(profile), a
        self.addon = UBO.get(name)
        self.shield = SHIELD.get(name)
        self.d = self.pid = None

    def start(self):
        self.profile.mkdir(parents=True, exist_ok=True)
        if self.addon:
            ext = self.profile / "extensions"
            ext.mkdir(exist_ok=True)
            shutil.copyfile(self.addon, ext / f"{UBO_ID}.xpi")
        o = Options()
        o.binary_location = self.path
        o.add_argument("-profile")
        o.add_argument(str(self.profile))
        o.page_load_strategy = "none"
        for k, v in {**GECKO_PREFS, **(ADDON_PREFS if self.addon else {})}.items():
            o.set_preference(k, v)
        if self.shield == "off":
            o.set_preference("sadim.shield.enabled", False)
        elif self.shield == "on" and self.a.shield_url:
            # The bundle is signed with the TEST key and served from this machine over HTTPS with a
            # self-signed certificate, which only this browser is told to accept. Without it (--shield-live)
            # the browser keeps its own server and pinned keys, as a user's browser does.
            o.accept_insecure_certs = True
            o.set_preference("sadim.shield.testKey", True)
            o.set_preference("sadim.shield.server", self.a.shield_url)
        log = open(Path(self.a.out) / "logs" / f"{self.name}-geckodriver.log", "a")
        svc = Service(self.a.geckodriver, service_args=["--allow-system-access"], log_output=log,
                      env=env(self.a.display))
        self.d = webdriver.Firefox(options=o, service=svc)
        self.pid = self.d.capabilities["moz:processID"]
        self.d.set_script_timeout(30)
        self.chrome(MONITOR)
        self.holder = self.d.current_window_handle
        iw, ih = self.d.execute_script("return " + INNER)
        r = self.d.get_window_rect()
        self.d.set_window_rect(0, 0, r["width"] + VIEW[0] - iw, r["height"] + VIEW[1] - ih)

    def chrome(self, script, *args):
        with self.d.context(self.d.CONTEXT_CHROME):
            return self.d.execute_script(script, *args)

    def alive(self):
        try:
            self.d.current_window_handle
            return True
        except Exception:  # noqa: BLE001
            return False

    def quit(self):
        try:
            self.d.quit()
        except Exception:  # noqa: BLE001
            pass

    def state(self):
        out = self.chrome(GECKO_STATE, UBO_ID)
        if self.shield:
            out["shield"] = self.shield_status()
        return out

    def shield_status(self):
        with self.d.context(self.d.CONTEXT_CHROME):
            s = self.d.execute_async_script(SHIELD_STATUS)
        return {k: s.get(k) for k in ("enabled", "level", "serial", "lastError", "stats")}

    def wait_lists(self, timeout=180):
        """Firefox's tracking lists (Safe Browsing protocol, provider mozilla), as tests/privacy/blocking.py,
        and SShield's bundle in the browser with SShield on."""
        self.chrome(LISTS_READY)
        t0 = time.monotonic()
        def mozilla_ready():
            return self.chrome('return Services.prefs.getCharPref('
                               '"browser.safebrowsing.provider.mozilla.lastupdatetime", "") != "";')

        def shield_ready():
            return self.shield != "on" or bool(self.shield_status()["serial"])

        while time.monotonic() - t0 < timeout:
            if mozilla_ready() and shield_ready():
                return round(time.monotonic() - t0, 1)
            time.sleep(1)
        if not shield_ready():
            # A shield run with no bundle installed would measure no SShield at all.
            raise RuntimeError(f"SShield installed no bundle in {timeout} s")
        if self.shield == "on" and not mozilla_ready():
            raise RuntimeError(f"Firefox's tracking lists did not update in {timeout} s")
        return None

    # The tab API the measurements use.
    def open_tab(self):
        self.d.switch_to.new_window("tab")
        self.tab = self.d.current_window_handle
        self.bid = self.chrome("return gBrowser.selectedBrowser.browserId;")
        return self.chrome(BEGIN, self.bid)  # chrome clock at navigation, ms

    def navigate(self, url):
        try:
            self.d.get(url)
            return ""
        except WebDriverException as e:
            return str(e).splitlines()[0][:200]

    def poll(self):
        """(loaded, requests so far, ms since the tab's last request, last request on the chrome clock)."""
        s = self.chrome(POLL, self.bid)
        if not s["selected"]:
            raise RuntimeError("the measured tab is not the selected tab")
        loaded = not s["loading"] and s["url"] != "about:blank"
        return loaded, s["n"], (s["now"] - s["last"]) if s["last"] else None, s["last"]

    def eval(self, expr):
        return self.d.execute_script("return " + expr)

    def tally(self):
        return self.chrome(TALLY, self.bid)

    def screenshot(self):
        return self.d.get_screenshot_as_png()

    def open_tabs(self):
        return self.chrome("return gBrowser.tabs.length;")

    def click(self, selector):
        self.d.find_element(By.CSS_SELECTOR, selector).click()

    def close_tab(self):
        try:
            self.d.close()
        finally:
            self.d.switch_to.window(self.holder)
            self.chrome("window.__pb.cur = 0;")


# --- Chromium over CDP ------------------------------------------------------------------------------------
class CDP:
    """A small CDP client: flat sessions, one reader thread, events to handlers."""

    def __init__(self, url):
        self.ws = websocket.create_connection(url, suppress_origin=True, enable_multithread=True, timeout=None)
        self.n, self.lock, self.pending, self.handlers, self.closed = 0, threading.Lock(), {}, [], False
        threading.Thread(target=self.read, daemon=True).start()

    def read(self):
        while True:
            try:
                msg = json.loads(self.ws.recv())
            except Exception:  # noqa: BLE001
                self.closed = True
                for ev, _ in list(self.pending.values()):
                    ev.set()
                return
            if "id" in msg:
                ev, box = self.pending.pop(msg["id"], (None, None))
                if ev:
                    box.append(msg)
                    ev.set()
            else:
                for h in list(self.handlers):
                    try:
                        h(msg["method"], msg.get("params", {}), msg.get("sessionId"))
                    except Exception as e:  # noqa: BLE001
                        print("cdp handler:", e, flush=True)

    def send(self, method, params=None, session=None, wait=True, timeout=45):
        with self.lock:
            self.n += 1
            i = self.n
        msg = {"id": i, "method": method, "params": params or {}}
        if session:
            msg["sessionId"] = session
        ev, box = threading.Event(), []
        if wait:
            self.pending[i] = (ev, box)
        self.ws.send(json.dumps(msg))
        if not wait:
            return None
        if not ev.wait(timeout) or not box:
            self.pending.pop(i, None)
            raise TimeoutError(f"CDP {method}: no answer")
        if "error" in box[0]:
            raise RuntimeError(f"CDP {method}: {box[0]['error'].get('message')}")
        return box[0].get("result", {})

    def close(self):
        try:
            self.ws.close()
        except Exception:  # noqa: BLE001
            pass


class TabNet:
    """Network events of one tab and every target it auto-attaches: out-of-process iframes, dedicated workers, and
    service and shared workers (their fetches count as the tab's bytes, not as its requests, as in Gecko)."""
    WORKER_TYPES = {"service_worker", "shared_worker"}

    def __init__(self, cdp, session, automation_flag):
        self.cdp, self.sessions, self.flag = cdp, {session}, automation_flag
        self.page = session
        self.reqs, self.done, self.cached, self.size, self.worker_sessions = {}, set(), set(), {}, set()
        self.from_sw, self.worker_ids = set(), set()
        self.blocked_ids, self.mock_ids, self.err_blocked = set(), set(), set()
        self.requests = self.blocked_other = self.failed = 0
        self.last = 0.0
        self.loaded = threading.Event()
        self.lock = threading.Lock()

    def attach_params(self):
        return {"autoAttach": True, "waitForDebuggerOnStart": True, "flatten": True}

    def __call__(self, method, p, sid):
        if sid not in self.sessions:
            return
        if method == "Target.attachedToTarget":
            child, typ = p["sessionId"], p["targetInfo"]["type"]
            self.sessions.add(child)
            if typ in self.WORKER_TYPES:
                self.worker_sessions.add(child)
            if self.flag and typ in ("iframe", "page"):
                self.cdp.send("Emulation.setAutomationOverride", {"enabled": True}, child, wait=False)
            self.cdp.send("Network.enable", {}, child, wait=False)
            self.cdp.send("Target.setAutoAttach", self.attach_params(), child, wait=False)
            self.cdp.send("Runtime.runIfWaitingForDebugger", {}, child, wait=False)
            return
        if method == "Page.loadEventFired" and sid == self.page:
            self.loaded.set()
            return
        if not method.startswith("Network."):
            return
        rid = p.get("requestId")
        with self.lock:
            if method == "Network.requestWillBeSent":
                url = p["request"]["url"]
                if not url.startswith(("http:", "https:")):
                    return
                if rid in self.reqs and "redirectResponse" not in p:
                    return  # the same request reported by a second session
                if "redirectResponse" in p:
                    self.size[(rid, "redirects")] = self.size.get((rid, "redirects"), 0) + \
                        (p["redirectResponse"].get("encodedDataLength", 0) or 0)
                self.reqs[rid] = url
                if sid in self.worker_sessions:
                    self.worker_ids.add(rid)
                else:
                    self.requests += 1
                self.last = time.monotonic()
            elif method == "Network.requestServedFromCache":
                self.cached.add(rid)
            elif method == "Network.responseReceived" and p.get("response", {}).get("fromServiceWorker"):
                self.from_sw.add(rid)  # answered by the service worker; its own fetch is counted in its session
            elif method == "Network.requestAdblockInfoReceived":
                # Brave's own CDP event: the Shields verdict, and whether a stand-in (mock data) replaced it.
                info = p.get("info", {})
                if info.get("blocked"):
                    self.blocked_ids.add(rid)
                    if info.get("hasMockData"):
                        self.mock_ids.add(rid)
            elif method == "Network.loadingFinished" and rid in self.reqs and rid not in self.done:
                self.done.add(rid)
                self.size[rid] = 0 if rid in self.cached or rid in self.from_sw else p.get("encodedDataLength", 0) or 0
            elif method == "Network.loadingFailed" and rid in self.reqs and rid not in self.done:
                self.done.add(rid)
                if p.get("errorText") == "net::ERR_BLOCKED_BY_CLIENT":
                    self.err_blocked.add(rid)
                elif p.get("blockedReason"):
                    self.blocked_other += 1
                elif not p.get("canceled"):
                    self.failed += 1


class Chromium:
    kind = "chromium"

    def __init__(self, name, path, profile, a):
        self.name, self.path, self.profile, self.a = name, path, Path(profile), a
        self.proc = self.cdp = self.pid = None

    def start(self):
        self.profile.mkdir(parents=True, exist_ok=True)
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        log = open(Path(self.a.out) / "logs" / f"{self.name}.log", "a")
        self.proc = subprocess.Popen(
            [self.path, f"--user-data-dir={self.profile}", *CHROMIUM_ARGS, f"--remote-debugging-port={self.port}",
             "--window-position=0,0", f"--window-size={VIEW[0]},{VIEW[1] + 100}", "about:blank"],
            env=env(self.a.display), stdout=log, stderr=log, start_new_session=True)
        self.pid = self.proc.pid
        t0 = time.monotonic()
        while True:
            try:
                info = json.load(urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json/version", timeout=2))
                break
            except OSError:
                if time.monotonic() - t0 > 60 or self.proc.poll() is not None:
                    raise RuntimeError(f"{self.name}: no DevTools endpoint")
                time.sleep(0.25)
        self.version = info.get("Browser")
        self.cdp = CDP(info["webSocketDebuggerUrl"])
        pages = [t for t in self.cdp.send("Target.getTargets")["targetInfos"] if t["type"] == "page"]
        self.holder = pages[0]["targetId"]
        for t in pages[1:]:  # tabs reopened from an earlier session
            self.cdp.send("Target.closeTarget", {"targetId": t["targetId"]})
        self.stray_tabs_closed = len(pages) - 1
        # Size the window so the page viewport is 1366x900, as in the Gecko browsers.
        self.open_tab()
        iw, ih = self.eval(INNER)
        w = self.cdp.send("Browser.getWindowForTarget", {"targetId": self.tab})
        b = w["bounds"]
        self.cdp.send("Browser.setWindowBounds", {"windowId": w["windowId"], "bounds": {
            "left": 0, "top": 0, "width": b["width"] + VIEW[0] - iw, "height": b["height"] + VIEW[1] - ih}})
        self.close_tab()

    def alive(self):
        return self.proc.poll() is None and not self.cdp.closed

    def quit(self):
        try:
            self.cdp.send("Browser.close", timeout=10)
        except Exception:  # noqa: BLE001
            pass
        try:
            self.proc.wait(timeout=30)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        self.cdp.close()

    def state(self):
        pages = [t for t in self.cdp.send("Target.getTargets")["targetInfos"] if t["type"] == "page"]
        return {"version": self.version, "open_pages": len(pages), "stray_tabs_closed": self.stray_tabs_closed}

    def open_tab(self):
        self.tab = self.cdp.send("Target.createTarget", {"url": "about:blank"})["targetId"]
        self.sid = self.cdp.send("Target.attachToTarget", {"targetId": self.tab, "flatten": True})["sessionId"]
        self.net = TabNet(self.cdp, self.sid, not self.a.no_automation_flag)
        self.cdp.handlers.append(self.net)
        s = self.sid
        if self.net.flag:
            self.cdp.send("Emulation.setAutomationOverride", {"enabled": True}, s)
        self.cdp.send("Page.enable", {}, s)
        self.cdp.send("Network.enable", {}, s)
        self.cdp.send("Target.setAutoAttach", self.net.attach_params(), s)
        self.cdp.send("Network.clearBrowserCache", {}, s)
        self.net.loaded.clear()
        return None

    def navigate(self, url):
        self.net.loaded.clear()
        try:
            r = self.cdp.send("Page.navigate", {"url": url}, self.sid, timeout=CAP_S)
            return r.get("errorText", "")
        except Exception as e:  # noqa: BLE001
            return str(e)[:200]

    def poll(self):
        n = self.net
        with n.lock:
            last = n.last
            return n.loaded.is_set(), n.requests, (time.monotonic() - last) * 1000 if last else None, last

    def eval(self, expr, timeout=30):
        r = self.cdp.send("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True},
                          self.sid, timeout=timeout)
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"].get("text", "evaluate failed"))
        return r["result"].get("value")

    def tally(self):
        n = self.net
        with n.lock:
            blocked = (n.blocked_ids | n.err_blocked) & set(n.reqs)
            # A stand-in served by Shields never crossed the wire; its encodedDataLength is local.
            wire = sum(v for k, v in n.size.items() if k not in n.mock_ids)
            worker = sum(v for k, v in n.size.items() if k in n.worker_ids and k not in n.mock_ids)
            return {"requests": n.requests, "worker_requests": len(n.worker_ids), "worker_bytes": worker,
                    "sw_answered": len(n.from_sw), "blocked": len(blocked), "blocked_replaced": len(n.mock_ids & blocked),
                    "blocked_err": len(n.err_blocked), "blocked_other": n.blocked_other, "failed": n.failed,
                    "bytes": wire, "mock_bytes": sum(n.size.get(k, 0) for k in n.mock_ids)}

    def open_tabs(self):
        return sum(1 for t in self.cdp.send("Target.getTargets")["targetInfos"] if t["type"] == "page")

    def screenshot(self):
        return base64.b64decode(self.cdp.send("Page.captureScreenshot", {"format": "png"}, self.sid)["data"])

    def click(self, selector):
        x, y = self.eval(f"""(() => {{ const r = document.querySelector({json.dumps(selector)}).getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2]; }})()""")
        for t in ("mousePressed", "mouseReleased"):
            self.cdp.send("Input.dispatchMouseEvent", {"type": t, "x": x, "y": y, "button": "left", "clickCount": 1},
                          self.sid)

    def close_tab(self):
        try:
            self.cdp.handlers.remove(self.net)
        except ValueError:
            pass
        self.cdp.send("Target.closeTarget", {"targetId": self.tab})
        t0 = time.monotonic()  # the target stays listed for a moment after closing; wait until it is gone
        while time.monotonic() - t0 < 10 and any(
                t["targetId"] == self.tab for t in self.cdp.send("Target.getTargets")["targetInfos"]):
            time.sleep(0.1)

    def components(self):
        """brave://components, the rows of Brave's ad-block components."""
        self.open_tab()
        self.navigate("brave://components")
        time.sleep(3)
        text = self.eval("document.body.innerText")
        self.close_tab()
        lines = [l.strip() for l in text.splitlines() if l.strip()]
        rows = []
        for i, l in enumerate(lines):
            m = re.match(r"(Brave .*(?:Ad ?[Bb]lock|Filters).*?) - Version: (\S+)", l)
            if m:
                rows.append({"name": m.group(1), "version": m.group(2)})
        return rows


def profile_dir(name, a):
    """A shield profile keeps the bundle it installed, so live and local bundles each get their own."""
    live = SHIELD.get(name) == "on" and a.shield_live and not a.shield_bundle
    return Path(a.profiles) / (f"{name}-live" if live else name)


def make(name, binary, a):
    k, path = kind(binary)
    cls = Gecko if k == "gecko" else Chromium
    return cls(name, path, profile_dir(name, a), a)


# --- Measurements -----------------------------------------------------------------------------------------
def wait_quiet(b, t_nav, cap=CAP_S):
    """Poll until the load event and QUIET_S without a new request, capped at `cap` s after navigation."""
    load_wall = None
    while True:
        loaded, n, age, last = b.poll()
        el = time.monotonic() - t_nav
        if loaded and load_wall is None:
            load_wall = round(el * 1000)
        if loaded and (age is None or age >= QUIET_S * 1000):
            return load_wall, False, last
        if el >= cap:
            return load_wall, True, last
        time.sleep(POLL_S)


def page_info(b):
    try:
        return b.eval(PAGE_INFO)
    except Exception as e:  # noqa: BLE001
        return {"title": "", "text": 0, "doc": "", "load": None, "error": str(e)[:160]}


def is_error_page(doc):
    return bool(re.match(r"about:(neterror|certerror|httpsonlyerror|blocked)|chrome-error:", doc or ""))


def ready_probe(b):
    """Load example.com, inject a well-known ad script, and see whether the browser stops it."""
    b.open_tab()
    try:
        b.navigate(PROBE_URL)
        wait_quiet(b, time.monotonic(), cap=20)
        b.eval(INJECT_AD)
        time.sleep(3)
        t = b.tally()
        return {"ad_blocked": t["blocked"] > 0, "requests": t["requests"]}
    finally:
        b.close_tab()


def measure_site(b, site, shots, tag):
    t_chrome0 = b.open_tab()
    sampler = CpuSampler(b.pid)
    t_nav = time.monotonic()
    err = b.navigate(site["url"])
    load_wall, capped, last = wait_quiet(b, t_nav)
    cpu = sampler.stop()
    if b.kind == "gecko":
        quiet = round(last - t_chrome0) if last else None
    else:
        quiet = round((last - t_nav) * 1000) if last else None
    pss = pss_mb(b.pid)
    info = page_info(b)
    t = b.tally()
    try:
        shot = save_jpeg(b.screenshot(), shots / f"{tag}.jpg")
    except Exception as e:  # noqa: BLE001
        shot = {"error": str(e)[:160]}
    if not err and is_error_page(info.get("doc")):
        err = "error page " + info["doc"][:60]
    if info.get("load") is None and not err:
        err = "no load event in %d s" % CAP_S
    broken = [why for why, bad in (("load error", err), ("almost no text", info.get("text", 0) < 500),
                                   ("challenge or denied page", BLOCKED_TITLE.search(info.get("title") or "")))
              if bad]
    return {"load_ms": info.get("load"), "dcl_ms": info.get("dcl"), "load_wall_ms": load_wall,
            "quiet_ms": quiet, "quiet_capped": capped, "mb": round(t["bytes"] / 1e6, 3),
            "requests": t["requests"], "blocked": t["blocked"], "tally": t, "cpu_ms": cpu, "pss_mb": pss,
            "title": (info.get("title") or "")[:100], "text": info.get("text"), "final_url": info.get("href"),
            "err": err, "breakage": broken, "shot": shot}


def wait_load(b, t_nav, cap=CAP_S):
    while time.monotonic() - t_nav < cap:
        if b.poll()[0]:
            return round((time.monotonic() - t_nav) * 1000)
        time.sleep(POLL_S)
    return None


def measure_video(b, site, shots, tag, play_s):
    """YouTube: load, start playback (play() unmuted, else a click on the play button), play play_s seconds.
    Frames, CPU and data are counted over the play window; data and CPU also from navigation."""
    b.open_tab()
    sampler = CpuSampler(b.pid)
    t_nav = time.monotonic()
    err = b.navigate(site["url"])
    r = {"err": err, "load_wall_ms": wait_load(b, t_nav), "play_attempts": []}
    time.sleep(QUIET_S)
    st = {}
    try:
        st = b.eval(VIDEO_STATE)
        r["autoplayed"] = bool(st.get("video") and not st.get("paused"))
        if st.get("video") and st.get("paused"):
            r["play_attempts"].append("play(): " + str(b.eval(VIDEO_PLAY)))
            time.sleep(2)
            st = b.eval(VIDEO_STATE)
            for sel in YT_PLAY_BUTTONS:
                if not st["paused"]:
                    break
                try:
                    b.click(sel)
                    r["play_attempts"].append("click " + sel)
                except Exception as e:  # noqa: BLE001
                    r["play_attempts"].append(f"click {sel}: {str(e).splitlines()[0][:80]}")
                time.sleep(2)
                st = b.eval(VIDEO_STATE)
    except Exception as e:  # noqa: BLE001
        r["play_attempts"].append("error: " + str(e)[:120])
    st0, t0, cpu0, t_play0 = st, b.tally(), sampler.ms(), time.monotonic()
    ads, signin, wall = 0, bool(st.get("signin")), bool(st.get("adblock_wall"))
    # The last state while the video still ran: a player error resets the video element to 0, which would
    # wipe out the frame counts and the time played.
    good, error_at, samples = st0, None, []
    while time.monotonic() - t_play0 < play_s:
        time.sleep(1)
        try:
            st = b.eval(VIDEO_STATE)
        except Exception:  # noqa: BLE001
            continue
        ads += 1 if st["ad"] else 0
        signin = signin or st["signin"]
        wall = wall or st.get("adblock_wall", False)
        samples.append(round(st["t"] or 0, 1))
        if st.get("error") and error_at is None:
            error_at = round(time.monotonic() - t_play0)
        if not st.get("error") and (st.get("t") or 0) >= (good.get("t") or 0):
            good = st
    t1 = b.tally()
    cpu = sampler.stop()
    info = page_info(b)
    try:
        shot = save_jpeg(b.screenshot(), shots / f"{tag}.jpg")
    except Exception as e:  # noqa: BLE001
        shot = {"error": str(e)[:160]}

    def delta(k):
        return good[k] - st0[k] if good.get(k) is not None and st0.get(k) is not None else None

    played = delta("t") or 0
    r.update({"load_ms": info.get("load"), "state_at_play": st0, "played_s": round(played, 1),
              "playing": played > play_s / 2, "dropped_frames": delta("dropped"), "total_frames": delta("total"),
              "resolution": f"{good.get('w')}x{good.get('h')}", "ad_seconds": ads, "ad_shown": ads > 0,
              "signin_wall": signin, "adblock_wall": wall, "player_error": bool(st.get("error") or error_at),
              "player_error_at_s": error_at, "cpu_ms": cpu, "cpu_play_ms": cpu - cpu0,
              "pss_mb": pss_mb(b.pid), "mb": round(t1["bytes"] / 1e6, 3),
              "mb_play": round((t1["bytes"] - t0["bytes"]) / 1e6, 3), "requests": t1["requests"],
              "blocked": t1["blocked"], "tally": t1, "title": (info.get("title") or "")[:100],
              "text": info.get("text"), "shot": shot, "currentTime_samples": samples})
    r["breakage"] = [why for why, bad in (("load error", err), ("sign-in wall", signin), ("ad-blocker wall", wall),
                                          ("player error", r["player_error"]), ("did not play", not r["playing"])) if bad]
    return r


# --- Setup, once per profile ------------------------------------------------------------------------------
def setup(b, a):
    """First start of a profile: lists loaded, Strict applied (sadim-privacy), uBO's selfie, Brave's components."""
    mark = b.profile / "protection-bench-setup.json"
    if mark.exists():
        return json.loads(mark.read_text())
    print(f"setup {b.name}", flush=True)
    t0 = time.monotonic()
    b.start()
    info = {"date": time.strftime("%Y-%m-%d %H:%M:%S")}
    try:
        if b.kind == "gecko":
            info["lists_s"] = b.wait_lists()
            info["probe"] = ready_probe(b)
            if b.addon:
                # uBO loads its lists, then writes its selfie selfieDelayInSeconds (53 s) later.
                t1 = time.monotonic()
                while not info["probe"]["ad_blocked"] and time.monotonic() - t1 < 120:
                    time.sleep(5)
                    info["probe"] = ready_probe(b)
                time.sleep(70)
            info["state_first_start"] = b.state()
        else:
            b.open_tab()
            b.navigate("https://example.com/")
            time.sleep(90)
            b.close_tab()
            rows = b.components()
            # A list still at 0.0.0.0 has not arrived; give the updater up to 3 more minutes.
            t1 = time.monotonic()
            while (not rows or any(r["version"] in ("", "0.0.0.0") for r in rows)) and time.monotonic() - t1 < 180:
                time.sleep(20)
                rows = b.components()
            info["components"] = rows
            info["probe"] = ready_probe(b)
    finally:
        b.quit()
    info["setup_s"] = round(time.monotonic() - t0)
    mark.write_text(json.dumps(info, indent=1))
    return info


def serve_shield(root, logs):
    """Serve an SShield bundle folder over HTTPS on localhost; returns the server address SShield reads."""
    import http.server, socketserver, ssl
    key, cert = logs / "shield-key.pem", logs / "shield-cert.pem"
    subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
                    "-keyout", key, "-out", cert, "-days", "7", "-subj", "/CN=localhost"],
                   check=True, capture_output=True)

    class Files(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kw):
            super().__init__(*args, directory=root, **kw)

        def log_message(self, *args):
            pass

    class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
        daemon_threads = True

    server = Server(("127.0.0.1", 0), Files)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    server.socket = ctx.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"https://localhost:{server.server_address[1]}/shield/"


def machine():
    mem = re.search(r"MemTotal:\s+(\d+)", Path("/proc/meminfo").read_text()).group(1)
    cpu = re.search(r"model name\s*:\s*(.+)", Path("/proc/cpuinfo").read_text())
    return {"nproc": os.cpu_count(), "ram_gb": round(int(mem) / 1048576, 1), "cpu": cpu.group(1) if cpu else "",
            "kernel": platform.release(), "python": platform.python_version()}


def foreign_browsers(own):
    """Browser processes on the machine that are not ours: other work that competes for the CPU."""
    out = subprocess.run(["ps", "-eo", "pid=,comm="], capture_output=True, text=True).stdout
    ps = [l.split(None, 1) for l in out.splitlines() if l.strip()]
    return sum(1 for p, c in ps if re.search(r"firefox|sadim|brave|chrome|Web Content|Isolated|Socket", c)
               and int(p) not in own)


# --- Summary ----------------------------------------------------------------------------------------------
METRICS = ["load_ms", "quiet_ms", "mb", "requests", "blocked", "cpu_ms", "pss_mb"]
# Measurements that say nothing about the page: no page loaded, or a challenge page stood in front of it.
UNUSABLE = ("load error", "challenge or denied page")
# The setups compared for the savings estimate: (without, with) protection.
# The third isolates uBlock Origin: both setups have Strict, HTTPS-Only and DNS over HTTPS.
PAIRS = [("sadim", "sadim-ubo"), ("sadim", "sadim-privacy"), ("sadim-privacy", "sadim-ubo"),
         # SShield and uBlock Origin on one build (docs/SHIELD.md section 9).
         ("shield-off", "shield"), ("shield-off", "shield-off-ubo")]
# HTTP Archive per-request medians in KiB, for the sanity check of bytes per blocked request.
HTTP_ARCHIVE_KIB = {"script": 4.7, "image": 7.9, "font": 22.5, "css": 1.7, "html": 0.2, "json": 0.2}


def spread(xs):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return None
    s = {"median": round(statistics.median(xs), 3), "min": xs[0], "max": xs[-1], "n": len(xs)}
    if len(xs) >= 4:
        q1, _, q3 = statistics.quantiles(xs, n=4, method="inclusive")
        s.update(q1=round(q1, 3), q3=round(q3, 3))
    return s


def flags(m):
    """A measurement's breakage flags, with the challenge flag checked again against the stored title, so a run
    keeps one rule when BLOCKED_TITLE grows."""
    f = list(m.get("breakage") or [])
    if "challenge or denied page" not in f and BLOCKED_TITLE.search(m.get("title") or ""):
        f.append("challenge or denied page")
    return f


def site_medians(rows, name, key, usable_only=False):
    """site -> median over rounds of one browser's metric."""
    by = {}
    for m in rows:
        if m["browser"] == name and m.get(key) is not None:
            if usable_only and any(k in flags(m) for k in UNUSABLE):
                continue
            by.setdefault(m["site"], []).append(m[key])
    return {site: statistics.median(v) for site, v in by.items()}


def summarize(res):
    """Per browser and group: the median over sites of each site's median over rounds, with the lowest and highest
    site median; and the spread over rounds of the per-round median over sites (min to max, IQR from 4 rounds).
    Rounds listed in res["excluded_rounds"] are left out."""
    groups = {s["id"]: s["group"] for s in res["sites"]}
    skip = set(res.get("excluded_rounds", []))
    every = [m for m in res["measurements"] if "error" not in m and m["round"] not in skip]
    rows = [m for m in every if groups.get(m["site"]) != "video"]
    out = {}
    for name in res["browsers"]:
        out[name] = {}
        for g in ("all", "international", "arabic"):
            mine = [m for m in rows if m["browser"] == name and g in ("all", groups[m["site"]])]
            if not mine:
                continue
            rounds = sorted({m["round"] for m in mine})
            e = {"sites": len({m["site"] for m in mine}), "measurements": len(mine),
                 "breakage": sum(1 for m in mine if flags(m)),
                 "breakage_kinds": {k: sum(1 for m in mine if k in flags(m))
                                    for k in ("load error", "almost no text", "challenge or denied page")}}
            for k in METRICS:
                per_site = list(site_medians(mine, name, k).values())
                per_round = [statistics.median(v) for v in
                             ([m[k] for m in mine if m["round"] == r and m.get(k) is not None] for r in rounds) if v]
                e[k] = {"median": round(statistics.median(per_site), 3) if per_site else None,
                        "site_min": min(per_site) if per_site else None,
                        "site_max": max(per_site) if per_site else None, "rounds": spread(per_round)}
            out[name][g] = e
    out["_savings"] = savings(rows, groups)
    out["_clean"] = clean_sites(res, rows, groups)
    video = [m for m in every if groups.get(m["site"]) == "video"]
    out["_video"] = {name: [{k: m.get(k) for k in
                             ("round", "playing", "played_s", "autoplayed", "dropped_frames", "total_frames", "ad_shown",
                              "ad_seconds", "signin_wall", "adblock_wall", "player_error", "player_error_at_s",
                              "currentTime_samples", "state_at_play", "cpu_ms", "cpu_play_ms", "mb", "mb_play",
                              "blocked", "breakage", "shot")} for m in video if m["browser"] == name]
                     for name in res["browsers"]}
    out["_errors"] = [{k: m.get(k) for k in ("round", "site", "browser", "time", "error")}
                      for m in res["measurements"] if "error" in m]
    out["_breakage"] = [{"round": m["round"], "site": m["site"], "group": m["group"], "browser": m["browser"],
                         "flags": flags(m), "title": m.get("title"), "text": m.get("text"), "err": m.get("err"),
                         "shot": (m.get("shot") or {}).get("file")}
                        for m in every if flags(m) and m["group"] != "video"]
    return out


def clean_sites(res, rows, groups):
    """Medians over the sites that every setup loaded without any flag in at least one round, each site's median
    taken over its unflagged rounds only: the like-for-like comparison."""
    names = list(res["browsers"])
    ok = {n: {m["site"] for m in rows if m["browser"] == n and not flags(m)} for n in names}
    common = set.intersection(*ok.values()) if ok else set()
    clean = [m for m in rows if m["site"] in common and not flags(m)]
    out = {}
    for g in ("all", "international", "arabic"):
        mine = [m for m in clean if g in ("all", groups[m["site"]])]
        out[g] = {"sites": len({m["site"] for m in mine})}
        for n in names:
            out[g][n] = {}
            for k in METRICS:
                v = list(site_medians(mine, n, k).values())
                out[g][n][k] = round(statistics.median(v), 3) if v else None
    out["excluded_sites"] = sorted(set(groups) - common - {s for s, gr in groups.items() if gr == "video"})
    return out


def quartiles(xs):
    xs = sorted(xs)
    if not xs:
        return None
    q = statistics.quantiles(xs, n=4, method="inclusive") if len(xs) > 1 else [xs[0]] * 3
    return {"n": len(xs), "median": round(q[1], 2), "p25": round(q[0], 2), "p75": round(q[2], 2),
            "min": round(xs[0], 2), "max": round(xs[-1], 2), "negative": sum(1 for x in xs if x < 0)}


def savings(rows, groups):
    """For each pair (without, with): per site, (median of without minus median of with) divided by the median
    blocked count of with, for load time, quiet time (ms) and bytes (KiB); then quartiles over sites. Sites where
    `with` blocked nothing are left out, and so are load errors and challenge pages."""
    out = {}
    for a, b in PAIRS:
        med = {(n, k): site_medians(rows, n, k, usable_only=True) for n in (a, b)
               for k in ("load_ms", "quiet_ms", "mb", "blocked", "requests")}
        per_site = []
        for site in sorted(med[(b, "blocked")], key=lambda x: list(groups).index(x)):
            blocked = med[(b, "blocked")][site]
            if site not in med[(a, "load_ms")] or not blocked:
                continue
            r = {"site": site, "group": groups[site], "blocked": blocked}
            for k, unit in (("load_ms", 1), ("quiet_ms", 1), ("mb", 1e6 / 1024)):
                x, y = med[(a, k)].get(site), med[(b, k)].get(site)
                r[k] = (x, y)
                r[k + "_per_blocked"] = round((x - y) * unit / blocked, 2) if x is not None and y is not None else None
            ra, rb = med[(a, "requests")].get(site), med[(b, "requests")].get(site)
            r["requests"] = (ra, rb)
            # Bytes per request that was not made at all: blocked requests and everything they would have loaded.
            r["mb_per_avoided"] = round((r["mb"][0] - r["mb"][1]) * 1e6 / 1024 / (ra - rb), 2) \
                if ra is not None and rb is not None and ra > rb and None not in r["mb"] else None
            per_site.append(r)
        e = {"sites": per_site}
        for g in ("all", "international", "arabic"):
            e[f"mb_avoided_{g}"] = quartiles([r["mb_per_avoided"] for r in per_site if r["mb_per_avoided"] is not None
                                              and g in ("all", r["group"])])
        for k in ("load_ms", "quiet_ms", "mb"):
            for g in ("all", "international", "arabic"):
                xs = [r[k + "_per_blocked"] for r in per_site if r[k + "_per_blocked"] is not None
                      and g in ("all", r["group"])]
                e[f"{k}_{g}"] = quartiles(xs)
            # One pooled ratio: the summed difference over the summed blocked count.
            pairs = [r for r in per_site if r[k][0] is not None and r[k][1] is not None]
            unit = 1e6 / 1024 if k == "mb" else 1
            e[k + "_pooled"] = round(sum((r[k][0] - r[k][1]) * unit for r in pairs) /
                                     sum(r["blocked"] for r in pairs), 2) if pairs else None
        e["skipped_no_blocks"] = sorted(s for s, v in med[(b, "blocked")].items() if not v)
        out[f"{a} vs {b}"] = e
    return out


def report(res, notes=""):
    """summary.md: run facts, the tables, the savings estimate, YouTube, breakage, run health."""
    s, L = res["summary"], []
    names = [n for n in res["browsers"]]
    skip = res.get("excluded_rounds", [])
    rounds = [r for r in res["rounds"] if r["round"] not in skip]

    def f(x, scale=1, nd=0):
        return "n/a" if x is None else f"{x / scale:.{nd}f}"

    L += ["# SShield benchmark: results", "",
          f"Run {res['started']} to {res.get('ended', '(running)')}. Machine: {res['machine']['nproc']} cores "
          f"({res['machine']['cpu']}), {res['machine']['ram_gb']} GB RAM, Linux {res['machine']['kernel']}, Xvfb, "
          f"no GPU, a US datacenter address. {len(rounds)} round(s) used"
          + (f" (rounds {', '.join(map(str, skip))} excluded, see the notes)" if skip else "") +
          f"; {len({x['id'] for x in res['sites'] if x['group'] != 'video'})} sites and one video. "
          f"Battery: {res['battery']}.", "", "| Setup | Version | Blocking at the start of round 1 |",
          "| --- | --- | --- |"]
    for n in names:
        b, ready = res["browsers"][n], (res["rounds"][0]["ready"].get(n, {}) if res["rounds"] else {})
        st = ready.get("state", {})
        prot = (f"ETP {st.get('browser.contentblocking.category')}, HTTPS-Only {st.get('dom.security.https_only_mode')}, "
                f"DoH mode {st.get('network.trr.mode')}" + (", uBlock Origin active" if (st.get("addon") or {}).get(
                    "active") else "")) if b["kind"] == "gecko" else "Shields Standard; lists " + ", ".join(
            f"{c['name'].replace('Brave ', '')} {c['version']}" for c in ready.get("components", []))
        L.append(f"| {n} | {b['version']} | {prot}; ad probe blocked: {ready.get('ad_blocked')} |")

    for g, title in (("all", "All 50 sites"), ("international", "25 international sites"), ("arabic", "25 Arabic sites")):
        L += ["", f"## {title}", "",
              "Median over sites of each site's median over rounds; in brackets the lowest to the highest site median.",
              "", "| Setup | Load s | Quiet s | Data MB | Requests | Blocked | CPU s | Memory MB | Flagged loads |",
              "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
        for n in names:
            e = s.get(n, {}).get(g)
            if not e:
                continue
            cells = []
            for k, scale, nd in (("load_ms", 1000, 2), ("quiet_ms", 1000, 1), ("mb", 1, 2), ("requests", 1, 0),
                                 ("blocked", 1, 0), ("cpu_ms", 1000, 2), ("pss_mb", 1, 0)):
                v = e[k]
                cells.append(f"{f(v['median'], scale, nd)} ({f(v['site_min'], scale, nd)} to {f(v['site_max'], scale, nd)})")
            L.append(f"| {n} | " + " | ".join(cells) + f" | {e['breakage']} of {e['measurements']} |")
    L += ["", "Run to run spread, all sites: the median over sites in each round, lowest to highest round.", "",
          "| Setup | Load s | Quiet s | Data MB | CPU s | Memory MB |", "| --- | --- | --- | --- | --- | --- |"]
    for n in names:
        e = s.get(n, {}).get("all")
        if e:
            L.append(f"| {n} | " + " | ".join(
                f"{f(e[k]['rounds']['min'], sc, nd)} to {f(e[k]['rounds']['max'], sc, nd)}" if e[k]["rounds"] else "n/a"
                for k, sc, nd in (("load_ms", 1000, 2), ("quiet_ms", 1000, 1), ("mb", 1, 2), ("cpu_ms", 1000, 2),
                                  ("pss_mb", 1, 0))) + " |")

    cl = s["_clean"]
    L += ["", f"Like for like: the {cl['all']['sites']} sites every setup loaded without a flag in at least one round "
          f"({cl['all']['international']} international, {cl['arabic']['sites']} Arabic), each site's median over its "
          "unflagged rounds; median over sites. Left out: " + ", ".join(cl["excluded_sites"]) + ".", "",
          "| Setup | Sites | Load s | Quiet s | Data MB | Requests | Blocked | CPU s | Memory MB |",
          "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"] if False else [
          "", f"Like for like: the {cl['all']['sites']} sites every setup loaded without a flag in at least one round "
          f"({cl['international']['sites']} international, {cl['arabic']['sites']} Arabic), each site's median over "
          "its unflagged rounds; median over sites. Left out: " + ", ".join(cl["excluded_sites"]) + ".", "",
          "| Setup | Group | Load s | Quiet s | Data MB | Requests | Blocked | CPU s | Memory MB |",
          "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for g in ("all", "international", "arabic"):
        for n in names:
            e = cl[g].get(n)
            if e:
                L.append(f"| {n} | {g} | {f(e['load_ms'], 1000, 2)} | {f(e['quiet_ms'], 1000, 1)} | {f(e['mb'], 1, 2)} | "
                         f"{f(e['requests'])} | {f(e['blocked'])} | {f(e['cpu_ms'], 1000, 2)} | {f(e['pss_mb'])} |")
    sv = s["_savings"]
    L += ["", "## Lab cost per blocked request", "",
          "Per site: (median of the setup without minus median of the setup with protection) divided by the median "
          "number of requests the protected setup blocked on that site. Sites where it blocked nothing, load errors "
          "and challenge pages are left out. Then the median and the 25th to 75th percentile over sites, and a pooled "
          "ratio (summed differences over summed blocked counts). A negative value means the protected setup was "
          "slower or heavier on that site.", "",
          "| Comparison | Measure | Sites | Median | 25th to 75th | Min to max | Negative sites | Pooled |",
          "| --- | --- | --- | --- | --- | --- | --- | --- |"]
    for pair, e in sv.items():
        for k, label in (("load_ms", "load time, ms per blocked"), ("quiet_ms", "quiet time, ms per blocked"),
                         ("mb", "data, KiB per blocked")):
            for g in ("all", "international", "arabic"):
                q = e[f"{k}_{g}"]
                if q:
                    L.append(f"| {pair} | {label} ({g}) | {q['n']} | {q['median']} | {q['p25']} to {q['p75']} | "
                             f"{q['min']} to {q['max']} | {q['negative']} | {e[k + '_pooled'] if g == 'all' else ''} |")
        for g in ("all", "international", "arabic"):
            q = e[f"mb_avoided_{g}"]
            if q:
                L.append(f"| {pair} | data, KiB per avoided request ({g}) | {q['n']} | {q['median']} | "
                         f"{q['p25']} to {q['p75']} | {q['min']} to {q['max']} | {q['negative']} | |")
    L += ["", "HTTP Archive per-request medians for comparison (KiB): " +
          ", ".join(f"{k} {v}" for k, v in HTTP_ARCHIVE_KIB.items()) + ". \"Avoided requests\" is the difference in "
          "the number of requests made, so it counts what blocked scripts would have loaded in turn; \"blocked\" counts "
          "only the requests the protection stopped.", "",
          "Per site (load ms, quiet ms, requests and MB as without / with; per blocked request in ms or KiB):", "",
          "| Comparison | Site | Blocked | Load | ms per blocked | Quiet | ms per blocked | Requests | MB | KiB per blocked "
          "| KiB per avoided |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for pair, e in sv.items():
        for r in e["sites"]:
            lo, qu, mb = r["load_ms"], r["quiet_ms"], r["mb"]
            rq = r["requests"]
            L.append(f"| {pair} | {r['site']} | {r['blocked']:g} | {f(lo[0])} / {f(lo[1])} | {r['load_ms_per_blocked']} | "
                     f"{f(qu[0])} / {f(qu[1])} | {r['quiet_ms_per_blocked']} | {f(rq[0])} / {f(rq[1])} | "
                     f"{f(mb[0], 1, 2)} / {f(mb[1], 1, 2)} | {r['mb_per_blocked']} | {r['mb_per_avoided']} |")
        if e["skipped_no_blocks"]:
            L.append(f"| {pair} | no blocks: {', '.join(e['skipped_no_blocks'])} | | | | | | | | | |")

    video_url = next((x["url"] for x in res["sites"] if x["group"] == "video"), "(not in this run)")
    L += ["", "## YouTube", "", f"{video_url}, one row per round. Playback started by play() or a click, "
          f"then {res['args'].get('play_seconds', 60)} s; frames, CPU and data (play) are over that window.", "",
          "| Setup | Round | Played s | Player error | Autoplayed | Ad seen | Sign-in prompt | Ad-blocker wall | "
          "Data MB (play / all) | CPU s (play / all) | Dropped / total frames | Blocked | Screenshot |",
          "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for n in names:
        for v in s["_video"].get(n, []):
            wall = "not checked (see notes)" if v.get("adblock_wall") is None else v["adblock_wall"]
            played, frames, err = v["played_s"], f"{v['dropped_frames']} / {v['total_frames']}", "no"
            ts = v.get("currentTime_samples") or []
            if v.get("player_error"):
                start = (v.get("state_at_play") or {}).get("t") or 0
                # Rows from before the video fix kept every 10th one-second sample and the state after the error.
                step = 10 if len(ts) <= 6 else 1
                zero = next((i for i, t in enumerate(ts) if not t), None)
                at = v.get("player_error_at_s") or (zero * step + 1 if zero is not None else None)
                err = f"yes, by {at} s" if at else "yes"
                if played is None or played <= 0:
                    played = f"about {round(max(ts) - start)}" if ts else "n/a"
                if (v["total_frames"] or 0) <= 0:
                    frames = "n/a (player reset)"
            L.append(f"| {n} | {v['round']} | {played} | {err} | {v['autoplayed']} | {v['ad_shown']} | "
                     f"{v['signin_wall']} | {wall} | {v['mb_play']} / {v['mb']} | "
                     f"{f(v['cpu_play_ms'], 1000, 1)} / {f(v['cpu_ms'], 1000, 1)} | {frames} | {v['blocked']} | "
                     f"{(v.get('shot') or {}).get('file')} |")

    L += ["", "## Breakage flags", "", "Flags: load error (an error page or no load event in 30 s), under 500 characters "
          "of text, or a challenge or \"access denied\" title. One row per site and setup; screenshots are in out/shots/. "
          "\"Every setup\" means all setups were flagged on that site in some round, which points at the site "
          "refusing this machine rather than at a blocker.", "",
          "| Site | Group | Setup | Rounds | Flags | Title | Screenshots | Flagged in |",
          "| --- | --- | --- | --- | --- | --- | --- | --- |"]
    by, setups_flagged = {}, {}
    for x in s["_breakage"]:
        k = (x["site"], x["browser"])
        e = by.setdefault(k, {"group": x["group"], "rounds": [], "flags": [], "titles": [], "shots": []})
        e["rounds"].append(x["round"])
        e["flags"] += [fl for fl in x["flags"] if fl not in e["flags"]]
        t = (x["title"] or "").replace("|", "/")[:50]
        if t not in e["titles"]:
            e["titles"].append(t)
        e["shots"].append(x["shot"])
        setups_flagged.setdefault(x["site"], set()).add(x["browser"])
    order = {x["id"]: i for i, x in enumerate(res["sites"])}
    for (site, n), e in sorted(by.items(), key=lambda kv: (order.get(kv[0][0], 99), names.index(kv[0][1]))):
        who = setups_flagged[site]
        scope = "every setup" if len(who) == len(names) else ", ".join(x for x in names if x in who)
        L.append(f"| {site} | {e['group']} | {n} | {', '.join(map(str, sorted(e['rounds'])))} | {', '.join(e['flags'])} | "
                 f"{' / '.join(e['titles'])} | {', '.join(e['shots'])} | {scope} |")

    L += ["", "## Run health", "", "| Round | Started | Ended | Load average before | DNS ms (example, bbc, aljazeera) | "
          f"Browser start s ({', '.join(names)}) | Failed starts |",
          "| --- | --- | --- | --- | --- | --- | --- |"]
    for r in res["rounds"]:
        starts = ", ".join(f(r["ready"].get(n, {}).get("start_s"), 1, 1) for n in names)
        fails = sum(len(x.get("attempts", [])) for x in r["ready"].values())
        L.append(f"| {r['round']}{' (excluded)' if r['round'] in skip else ''} | {r['started']} | {r.get('ended')} | "
                 f"{r['loadavg_before'][0]:.2f} | {', '.join(str(v) for v in (r.get('dns_ms') or {}).values())} | "
                 f"{starts} | {fails} |")
    if s["_errors"]:
        L += ["", "Measurements that failed:", ""] + [f"- round {e['round']} {e['site']} {e['browser']} at {e['time']}: "
                                                       f"{e['error']}" for e in s["_errors"]]
    if notes:
        L += ["", notes.strip()]
    return "\n".join(L) + "\n"


# --- Main -------------------------------------------------------------------------------------------------
def dns_ms(host):
    """The system resolver's time for a host, a sign of network trouble on the machine."""
    t0 = time.monotonic()
    try:
        socket.getaddrinfo(host, 443)
    except OSError as e:
        return f"error {e}"
    return round((time.monotonic() - t0) * 1000, 1)


def start_ready(b, n, tries=3):
    """Start a browser and check it is ready (lists, the ad probe); up to three tries, each one recorded."""
    out = {"attempts": []}
    for attempt in range(tries):
        t0 = time.monotonic()
        try:
            b.start()
            if b.kind == "gecko":
                b.wait_lists()
            probe = ready_probe(b)
            if b.kind == "gecko" and b.addon:
                while not probe["ad_blocked"] and time.monotonic() - t0 < 120:
                    time.sleep(5)
                    probe = ready_probe(b)
            out.update(probe, start_s=round(time.monotonic() - t0, 1), state=b.state(), time=time.strftime("%H:%M:%S"))
            if b.kind == "chromium" and n.startswith("brave"):
                out["components"] = b.components()
            out.pop("start_error", None)
            return out
        except Exception as e:  # noqa: BLE001
            msg = f"{type(e).__name__}: {str(e).splitlines()[0][:160] if str(e) else ''}"
            out["attempts"].append({"time": time.strftime("%H:%M:%S"), "s": round(time.monotonic() - t0, 1),
                                    "error": msg})
            out["start_error"] = msg
            print(f"start {n} attempt {attempt + 1} failed: {msg}", flush=True)
            try:
                b.quit()
            except Exception:  # noqa: BLE001
                pass
    return out


def load_sites(path, only):
    s = json.loads(Path(path).read_text())
    sites = [dict(x, group="international") for x in s["international"]] + \
            [dict(x, group="arabic") for x in s["arabic"]] + [dict(s["video"], group="video")]
    if only:
        want = only.split(",")
        missing = set(want) - {x["id"] for x in sites}
        if missing:
            raise SystemExit(f"unknown site ids: {sorted(missing)}")
        sites = [x for x in sites if x["id"] in want]
    return sites


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--display", default=":86")
    ap.add_argument("--out", default=str(HERE / "out"), help="directory for results.json, summary.md, shots/")
    ap.add_argument("--profiles", default=str(HERE / "profiles"))
    ap.add_argument("--sites", default="", help="comma-separated ids from sites.json (default: all and the video)")
    ap.add_argument("--sites-file", default=str(HERE / "sites.json"))
    ap.add_argument("--browsers", default=",".join(DEFAULT_BROWSERS),
                    help="names from BROWSERS, or name=path / name=chromium:path")
    ap.add_argument("--rounds", type=int, default=3)
    ap.add_argument("--play-seconds", type=int, default=60)
    ap.add_argument("--geckodriver", default=str(HERE / "geckodriver"))
    ap.add_argument("--no-automation-flag", action="store_true",
                    help="leave navigator.webdriver false in Chromium (Gecko under Marionette always reports true)")
    ap.add_argument("--reset-profiles", action="store_true", help="delete the profiles first (setup runs again)")
    ap.add_argument("--summarize", action="store_true",
                    help="only rebuild summary.md and chart.png from <out>/results.json (and <out>/notes.md)")
    ap.add_argument("--exclude-rounds", default="", help="with --summarize: rounds to leave out, e.g. 2")
    ap.add_argument("--shield-bundle", default="",
                    help="for shield: a folder with shield/manifest.json, built and signed with the TEST key "
                         "(docs/SHIELD.md section 9); served over HTTPS on this machine")
    ap.add_argument("--shield-live", action="store_true",
                    help="for shield: no local bundle; the browser downloads the bundle SShield's server publishes, "
                         "signed by a pinned key, as a user's browser does")
    a = ap.parse_args()
    out = Path(a.out)
    if a.summarize:
        res = json.loads((out / "results.json").read_text())
        res["excluded_rounds"] = [int(x) for x in a.exclude_rounds.split(",") if x]
        res["summary"] = summarize(res)
        (out / "results.json").write_text(json.dumps(res, indent=1, ensure_ascii=False))
        return finish(res, out)
    shots = out / "shots"
    for p in (shots, out / "logs"):
        p.mkdir(parents=True, exist_ok=True)
    chosen = {}
    for item in a.browsers.split(","):
        name, _, path = item.partition("=")
        chosen[name] = path or BROWSERS[name]
    if a.reset_profiles:
        for name in chosen:
            shutil.rmtree(profile_dir(name, a), ignore_errors=True)
    a.shield_url = ""
    if any(SHIELD.get(n) == "on" for n in chosen):
        if a.shield_bundle:
            a.shield_url = serve_shield(a.shield_bundle, out / "logs")
        elif not a.shield_live:
            raise SystemExit("shield needs --shield-bundle or --shield-live")
    sites = load_sites(a.sites_file, a.sites)
    res_path = out / "results.json"
    res = {"started": time.strftime("%Y-%m-%d %H:%M:%S %Z"), "args": vars(a), "machine": machine(),
           "battery": "needs a real laptop; CPU time is the proxy", "browsers": {}, "sites": sites,
           "rounds": [], "measurements": []}

    def save():
        res["summary"] = summarize(res)
        tmp = res_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(res, indent=1, ensure_ascii=False))
        tmp.replace(res_path)

    browsers = {n: make(n, p, a) for n, p in chosen.items()}
    for n, b in browsers.items():
        if not Path(b.path).exists():
            raise SystemExit(f"{n}: {b.path} not found")
        ver = subprocess.run([b.path, "--version"], capture_output=True, text=True, env=env(a.display)).stdout.strip()
        res["browsers"][n] = {"kind": b.kind, "path": b.path, "version": ver, "addon": str(UBO.get(n) or ""),
                              "setup": setup(b, a)}
        save()
    names = list(browsers)
    for rnd in range(1, a.rounds + 1):
        rinfo = {"round": rnd, "started": time.strftime("%H:%M:%S"), "loadavg_before": os.getloadavg(),
                 "ready": {}}
        res["rounds"].append(rinfo)
        rinfo["dns_ms"] = {h: dns_ms(h) for h in ("example.com", "www.bbc.com", "www.aljazeera.net")}
        running = {}
        for n, b in browsers.items():
            rinfo["ready"][n] = start_ready(b, n)
            running[n] = "start_error" not in rinfo["ready"][n]
        own = {p for n, b in browsers.items() if running[n] for p in tree(b.pid)}
        rinfo["foreign_browser_processes"] = foreign_browsers(own)
        save()
        for i, site in enumerate(sites):
            k = (i + rnd - 1) % len(names)
            site_dns = dns_ms(urllib.parse.urlsplit(site["url"]).hostname)
            for n in names[k:] + names[:k]:
                b = browsers[n]
                tag = f"r{rnd}-{site['id']}-{n}"
                t0 = time.monotonic()
                row = {"round": rnd, "site": site["id"], "group": site["group"], "browser": n,
                       "time": time.strftime("%H:%M:%S"), "loadavg": os.getloadavg()[0], "dns_ms": site_dns}
                if not running[n]:
                    rinfo["ready"][n]["retry_" + site["id"]] = r = start_ready(b, n)
                    running[n] = "start_error" not in r
                try:
                    if not running[n]:
                        raise RuntimeError("browser not running: " + rinfo["ready"][n]["start_error"])
                    if site["group"] == "video":
                        row.update(measure_video(b, site, shots, tag, a.play_seconds))
                    else:
                        row.update(measure_site(b, site, shots, tag))
                    # Close the measured tab, so the next page of this browser starts with only the blank tab.
                    b.close_tab()
                    row["open_tabs_after"] = b.open_tabs()
                    if row["open_tabs_after"] != 1:
                        print(f"warning: {n} has {row['open_tabs_after']} tabs open after {site['id']}", flush=True)
                except Exception as e:  # noqa: BLE001
                    row["error"] = f"{type(e).__name__}: {str(e).splitlines()[0][:200] if str(e) else ''}"
                    try:
                        b.close_tab()
                    except Exception:  # noqa: BLE001
                        pass
                    if running[n] and not b.alive():
                        row["restarted"] = True
                        b.quit()
                        r = start_ready(b, n)
                        running[n] = "start_error" not in r
                        row["restart"] = r
                row["wall_s"] = round(time.monotonic() - t0, 1)
                res["measurements"].append(row)
                save()
                print(f"r{rnd} {site['id']:<18} {n:<14} " + (row.get("error") or
                      f"load {row.get('load_ms')} ms, quiet {row.get('quiet_ms')} ms, {row.get('mb')} MB, "
                      f"{row.get('requests')} req, {row.get('blocked')} blocked, cpu {row.get('cpu_ms')} ms, "
                      f"pss {row.get('pss_mb')} MB, {row.get('breakage')}, {row['wall_s']} s"), flush=True)
        for n, b in browsers.items():
            if running[n]:
                b.quit()
        rinfo["ended"] = time.strftime("%H:%M:%S")
        save()
    res["ended"] = time.strftime("%Y-%m-%d %H:%M:%S %Z")
    save()
    finish(res, out)


def finish(res, out):
    notes = out / "notes.md"
    text = report(res, notes.read_text() if notes.exists() else "")
    (out / "summary.md").write_text(text)
    print(text)
    try:
        import protection_chart as chart
        chart.render(out / "results.json", out / "chart.png")
    except ImportError as e:
        print("chart skipped:", e)


if __name__ == "__main__":
    main()
