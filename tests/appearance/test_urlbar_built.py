# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The address bar and the loading band, as checks that can fail.

These are the two surfaces in the 20 December Zen comparison (docs/research/2026-12-20-source-audit.md,
rows 60 and 12 of the audit they came from) that are measured to a number and invisible in a diff. Everything
else that regresses shows up in a screenshot. These do not: a panel with the right radius and the wrong
contrast reads as fine to everyone but the person who cannot read it, and a band that blinks looks perfect in
whichever frame you happened to capture. So they are checks, not rows.

Twenty-one checks, ids stable, thresholds unchanged from the audit:

  1.1 - 1.10  the focused address bar panel: geometry, coverage, radius, outline, three contrasts, theme
              liveness, the narrow pass
  1.11, 1.12  shadow, and blur with its reduced-transparency gate. PENDING until their ledger rows land
              (N3 for the shadow, N4 and N5 for the blur and the gate). Pending is not pass: the run says
              "pending", the summary counts it separately, and nothing may read a green run as proof of a
              blur we have not built.
  2.1 - 2.9   the loading band: presence through the whole load, height stability, destination, info glyph,
              progress, reload as a stop, dismissal on land, both themes, and no band on an instant page

Rules this file holds itself to:
  - A build it cannot measure is a FAIL with the reason, never a skip. Window will not open, Marionette
    refuses, the selector matches nothing: each is a fail that names itself.
  - Contrast is computed from resolved colours with WCAG relative luminance, in Python, from what the
    engine reports. Never from a screenshot, and never from a stylesheet: a stylesheet says what we wrote,
    the resolved value says what shipped.
  - 1.11 and 1.12 are gated, and the gate is an argument, not a comment. The others are not gated: a missing
    loading band is a real failure and should be loud (it names the row that owes it).

Setup as tests/performance/test_performance.py: selenium from tests/bench/requirements.txt, geckodriver, an
X display. Run:

  .venv/bin/python tests/appearance/test_urlbar_built.py --binary /path/to/sadim/sadim \\
      --geckodriver /path/to/geckodriver --display :77

  # the pure half, no browser, no network: thresholds, verdicts, the gate, the contrast maths
  python3 tests/appearance/test_urlbar_built.py --selfcheck

  # once N3, N4 and N5 have landed, so 1.11 and 1.12 stop reporting pending
  ... --landed N3,N4,N5

Exit code 0 only when every check is PASS or PENDING and at least one check ran. A PENDING never counts as a
pass in the summary line. Exits 1 on any FAIL, and 2 when nothing could be measured at all.
"""
import argparse
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_FIXTURES = os.path.join(HERE, "fixtures", "urlbar-baselines.json")

PASS, FAIL, PENDING = "PASS", "FAIL", "PENDING"

# ---------------------------------------------------------------------------------------------------------
# Colour, computed. Nothing here reads a screenshot.
# ---------------------------------------------------------------------------------------------------------


def parse_color(value):
    """'rgb(59, 48, 87)' / 'rgba(26, 26, 26, 0.85)' / '#3b3057' -> (r, g, b, a). None when it is not a colour."""
    if not value:
        return None
    v = value.strip().lower()
    if v in ("transparent", "none"):
        return (0, 0, 0, 0.0)
    if v.startswith("#"):
        h = v[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        if len(h) not in (6, 8):
            return None
        r, g, b = (int(h[i : i + 2], 16) for i in (0, 2, 4))
        a = int(h[6:8], 16) / 255.0 if len(h) == 8 else 1.0
        return (float(r), float(g), float(b), a)
    if not v.startswith("rgb"):
        return None
    inner = v[v.index("(") + 1 : v.rindex(")")]
    parts = [p.strip() for p in inner.replace("/", ",").split(",") if p.strip()]
    if len(parts) < 3:
        return None
    nums = []
    for p in parts[:3]:
        nums.append(float(p[:-1]) * 2.55 if p.endswith("%") else float(p))
    a = 1.0
    if len(parts) > 3:
        a = float(parts[3][:-1]) / 100.0 if parts[3].endswith("%") else float(parts[3])
    return (nums[0], nums[1], nums[2], a)


def composite(fg, bg):
    """fg over bg, both (r, g, b, a). Returns an opaque colour."""
    if fg is None:
        return bg
    if bg is None:
        bg = (255.0, 255.0, 255.0, 1.0)
    a = fg[3]
    out = []
    for i in range(3):
        out.append(fg[i] * a + bg[i] * (1.0 - a))
    out.append(1.0)
    return tuple(out)


def luminance(rgb):
    def f(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2])


def contrast(a, b):
    """WCAG contrast ratio between two opaque colours."""
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def px(value):
    """'15px' -> 15.0; '0px' -> 0.0; '' or 'none' -> 0.0."""
    if not value:
        return 0.0
    v = str(value).strip()
    if v.endswith("px"):
        v = v[:-2]
    try:
        return float(v)
    except ValueError:
        return 0.0


def shadow_metrics(value):
    """box-shadow -> (blur_radius, alpha of the shadow colour). Only the first shadow is read."""
    if not value or value.strip() in ("none", ""):
        return (0.0, 0.0)
    first = value.split("),")[0]
    nums = []
    for token in first.replace("(", " ").replace(")", " ").replace(",", " ").split():
        if token.endswith("px"):
            try:
                nums.append(float(token[:-2]))
            except ValueError:
                pass
    colour = parse_color("rgba(" + first[first.index("(") + 1 :] if "rgb" in first else "")
    blur = nums[2] if len(nums) >= 3 else 0.0
    return (blur, colour[3] if colour else 0.0)


# ---------------------------------------------------------------------------------------------------------
# Results
# ---------------------------------------------------------------------------------------------------------


class Results:
    def __init__(self):
        self.rows = []

    def add(self, cid, state, detail=""):
        self.rows.append({"id": cid, "state": state, "detail": detail})
        print(f"{state:7s} {cid:5s} {detail}")

    def count(self, state):
        return sum(1 for r in self.rows if r["state"] == state)

    def summary(self):
        p, f, q = self.count(PASS), self.count(FAIL), self.count(PENDING)
        line = f"{p} pass, {f} fail, {q} pending"
        if q:
            line += "  (pending is not a pass)"
        print("\n" + line)
        return f, p + q


# ---------------------------------------------------------------------------------------------------------
# The fixture server: a load with a known length, so the band check needs no network and no live page.
# ---------------------------------------------------------------------------------------------------------

FIXTURE = b"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>fixture</title>
<style>body{font-family:system-ui;margin:0;padding:40px}</style></head><body>
<h1>fixture page</h1><p>served locally, one known delay.</p></body></html>"""


class _Fixture(BaseHTTPRequestHandler):
    delay_ms = 2500

    def do_GET(self):
        if self.path.startswith("/slow"):
            time.sleep(self.delay_ms / 1000.0)
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(FIXTURE)))
        self.end_headers()
        self.wfile.write(FIXTURE)

    def log_message(self, *args):
        pass


def serve(delay_ms):
    _Fixture.delay_ms = delay_ms
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Fixture)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}/"


# ---------------------------------------------------------------------------------------------------------
# The sampler: everything browser-facing, in one place.
# ---------------------------------------------------------------------------------------------------------

SURFACE_JS = """
const bg = document.querySelector("#urlbar .urlbar-background")
        || document.getElementById("urlbar-background");
if (!bg) return {error: "no .urlbar-background inside #urlbar"};
const r = bg.getBoundingClientRect();
const cs = getComputedStyle(bg);
const field = document.getElementById("urlbar-input") || document.querySelector("#urlbar-input");
const fcs = field ? getComputedStyle(field) : null;
const row = document.querySelector("#urlbar-results .urlbarView-row[selected]")
         || document.querySelector(".urlbarView-row[selected]");
const rowBg = row ? getComputedStyle(row).backgroundColor : null;
const rowTitle = row ? row.querySelector(".urlbarView-title") : null;
const rowText = rowTitle ? getComputedStyle(rowTitle).color : (row ? getComputedStyle(row).color : null);
const sec = document.querySelector("#urlbar-results .urlbarView-url");
const rootBg = getComputedStyle(document.documentElement).backgroundColor;
const samples = [];
for (const f of [0.25, 0.5, 0.75, 0.9]) {
  const y = r.y + r.height * f;
  const el = document.elementFromPoint(r.x + r.width / 2, y);
  samples.push(!!(el && (bg.contains(el) || el === bg || el.closest("#urlbar"))));
}
return {
  rect: {x: r.x, y: r.y, w: r.width, h: r.height},
  background: cs.backgroundColor,
  radius: cs.borderTopLeftRadius,
  outlineWidth: cs.outlineWidth,
  outlineStyle: cs.outlineStyle,
  shadow: cs.boxShadow,
  backdrop: cs.backdropFilter || cs.webkitBackdropFilter || "none",
  fieldColor: fcs ? fcs.color : null,
  rowBg: rowBg,
  rowText: rowText,
  secColor: sec ? getComputedStyle(sec).color : null,
  colorScheme: getComputedStyle(document.documentElement).colorScheme,
  rootBg: rootBg,
  coverage: samples,
};
"""

BAND_JS = """
const sel = arguments[0], psel = arguments[1], gsel = arguments[2];
const band = document.querySelector(sel);
const prog = psel ? document.querySelector(psel) : null;
const glyph = gsel ? document.querySelector(gsel) : null;
const reload = document.getElementById("reload-button");
let loading = null;
try { loading = gBrowser.selectedBrowser.webProgress.isLoadingDocument; } catch (e) { loading = null; }
const r = band ? band.getBoundingClientRect() : null;
const bcs = band ? getComputedStyle(band) : null;
return {
  loading: loading,
  band: band ? {h: r.height, w: r.width, text: (band.textContent || "").trim().slice(0, 160),
                bg: bcs.backgroundColor, color: bcs.color} : null,
  glyph: glyph ? glyph.getBoundingClientRect().width > 0 && glyph.getBoundingClientRect().height > 0 : null,
  progress: prog ? prog.getBoundingClientRect().width : null,
  stop: reload ? reload.hasAttribute("displaystop") : null,
};
"""


class Sampler:
    """Wraps a selenium driver. Chrome-context JS, as tests/performance/test_performance.py does it."""

    def __init__(self, driver):
        self.d = driver

    def chrome(self, js, *args):
        return self.d.execute_async_script(
            "const done = arguments[arguments.length - 1];"
            "const a = Array.from(arguments).slice(0, -1);"
            "(async () => {" + js + "})().then(done, e => done('ERROR ' + e + e.stack));",
            *args,
        )

    def surface(self):
        return self.chrome(SURFACE_JS)

    def focus(self):
        self.chrome(
            """
            document.getElementById("urlbar").focus();
            await new Promise(r => setTimeout(r, 300));
            return true;
            """
        )

    def set_dark(self, dark):
        # ui.systemUsesDarkTheme is what light-dark() follows for chrome. If a build resolves the theme
        # from somewhere else, pass --theme-pref and this reads the wrong thing: the liveness check 1.9
        # exists partly to catch exactly that.
        self.d.set_preference("ui.systemUsesDarkTheme", 1 if dark else 0)
        self.chrome("await new Promise(r => setTimeout(r, 400)); return true;")

    def band_sample(self, sel, psel, gsel):
        return self.chrome(BAND_JS, sel, psel, gsel)


# ---------------------------------------------------------------------------------------------------------
# Check 1: the focused panel
# ---------------------------------------------------------------------------------------------------------


def focus_verdicts(m, fx, landed, width):
    """m: one surface measurement. fx: fixtures. Returns {id: (state, detail)} - pure, so --selfcheck can drive it."""
    out = {}
    if m.get("error"):
        for cid in ("1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10"):
            out[cid] = (FAIL, f"cannot measure: {m['error']}")
        return out

    rect = m["rect"]
    h, w = rect["h"], rect["w"]
    lo, hi = fx["focus"]["height_range"]
    out["1.1"] = (
        (PASS, f"field height {h:.1f} CSS (range {lo}-{hi})")
        if lo <= h <= hi
        else (FAIL, f"field height {h:.1f} CSS, outside {lo}-{hi}" + (" (a collapsed surface: this is the 2 CSS failure)" if h < lo else ""))
    )
    out["1.2"] = (
        (PASS, f"field width {w:.1f} CSS (floor {fx['focus']['width_min']})")
        if w >= fx["focus"]["width_min"]
        else (FAIL, f"field width {w:.1f} CSS, below {fx['focus']['width_min']}")
    )

    bg = parse_color(m.get("background"))
    cov = m.get("coverage") or []
    if bg is None:
        out["1.3"] = (FAIL, f"background is not a colour: {m.get('background')!r}")
    elif not all(cov):
        out["1.3"] = (FAIL, f"the results show through the surface: {cov.count(False)} of {len(cov)} points are outside #urlbar")
    elif bg[3] < fx["focus"]["min_alpha"]:
        out["1.3"] = (FAIL, f"surface alpha {bg[3]:.2f}, below {fx['focus']['min_alpha']}")
    else:
        out["1.3"] = (PASS, f"surface alpha {bg[3]:.2f}, all {len(cov)} points inside #urlbar")

    rad = px(m.get("radius"))
    want = fx["focus"]["radius"]
    out["1.4"] = (
        (PASS, f"radius {rad:.1f} CSS")
        if abs(rad - want) <= fx["focus"]["radius_tolerance"]
        else (FAIL, f"radius {rad:.1f} CSS, expected {want} +/- {fx['focus']['radius_tolerance']}")
    )

    ow = px(m.get("outlineWidth"))
    ostyle = (m.get("outlineStyle") or "none").strip()
    out["1.5"] = (
        (PASS, f"outline {ow:.1f} CSS {ostyle}")
        if ow >= fx["focus"]["outline_min"] and ostyle != "none"
        else (FAIL, f"outline {ow:.1f} CSS {ostyle}: no edge on the panel")
    )

    base = parse_color(m.get("rootBg"))
    if base is None or base[3] < 1.0:
        base = (255.0, 255.0, 255.0, 1.0) if not fx["_dark"] else (28.0, 27.0, 34.0, 1.0)
    surface = composite(bg, base) if bg else base

    def ratio(fg_raw, bg_raw, label, floor):
        fg = parse_color(fg_raw)
        if fg is None:
            return (FAIL, f"{label}: colour not readable ({fg_raw!r})")
        back = composite(parse_color(bg_raw), surface) if bg_raw else surface
        c = contrast(composite(fg, back), back)
        return (PASS, f"{label} {c:.2f}:1 (floor {floor})") if c >= floor else (FAIL, f"{label} {c:.2f}:1, below {floor}")

    out["1.6"] = ratio(m.get("fieldColor"), None, "field text", fx["focus"]["min_contrast_field"])
    out["1.7"] = ratio(m.get("rowText"), m.get("rowBg"), "selected row text", fx["focus"]["min_contrast_row"])
    out["1.8"] = ratio(m.get("secColor"), None, "secondary URL / group label", fx["focus"]["min_contrast_secondary"])

    # 1.9 theme liveness is decided across the two runs, so it is filled in by run_focus.
    out["1.10"] = (
        (PASS, f"narrow: panel {w:.1f} CSS in a {width} CSS window")
        if w <= width
        else (FAIL, f"narrow: panel {w:.1f} CSS wider than the {width} CSS window")
    )

    blur = (m.get("backdrop") or "none").strip().lower()
    shadow_blur, shadow_alpha = shadow_metrics(m.get("shadow"))
    if "N3" in landed:
        need = fx["focus"]["shadow_blur_min"]
        if shadow_blur >= need and shadow_alpha >= fx["focus"]["shadow_alpha_min"]:
            out["1.11"] = (PASS, f"shadow blur {shadow_blur:.0f} CSS at alpha {shadow_alpha:.2f}")
        else:
            out["1.11"] = (FAIL, f"shadow blur {shadow_blur:.0f} CSS at alpha {shadow_alpha:.2f}, N3 landed and the shadow is missing or thin")
    else:
        out["1.11"] = (PENDING, "gated on N3 (shadow): not landed, so there is nothing to measure")

    if "N4" in landed and "N5" in landed:
        need = fx["focus"]["blur_min"]
        if "blur" not in blur:
            out["1.12"] = (FAIL, f"backdrop-filter {blur!r}, N4 landed and no blur is applied")
        elif not m.get("reduced_transparency_ok", True):
            out["1.12"] = (FAIL, "blur survives prefers-reduced-transparency: the gate (N5) is missing")
        else:
            out["1.12"] = (PASS, f"blur {blur} with the reduced-transparency gate")
    elif "N4" in landed or "N5" in landed:
        out["1.12"] = (PENDING, "gated on N4 and N5 together: one landed, one has not")
    else:
        out["1.12"] = (PENDING, "gated on N4 and N5 (blur and its reduced-transparency gate): not landed")
    return out


def run_focus(s: Sampler, res: Results, fx, landed, width, themes):
    """Runs the group at one window size and one or two themes; fills 1.9 from the pair."""
    measured = {}
    for theme in themes:
        s.set_dark(theme == "dark")
        s.focus()
        m = s.surface()
        if isinstance(m, str) and m.startswith("ERROR"):
            res.add("1.1", FAIL, f"chrome script failed: {m[:160]}")
            continue
        fx["_dark"] = theme == "dark"
        measured[theme] = m
        for cid, (state, detail) in sorted(focus_verdicts(m, fx, landed, width).items()):
            if cid == "1.9":
                continue
            res.add(cid, state, f"[{theme}] {detail}")

    if len(measured) == 2:
        a = parse_color(measured["light"].get("background"))
        b = parse_color(measured["dark"].get("background"))
        tok = fx["tokens"]
        ok = False
        detail = ""
        if a and b:
            same = all(abs(a[i] - b[i]) < 2 for i in range(3))
            for got, name in ((a, "light"), (b, "dark")):
                want = parse_color(tok[name])
                if want and not all(abs(got[i] - want[i]) <= 1 for i in range(3)):
                    detail += f"{name} resolves rgb({got[0]:.0f},{got[1]:.0f},{got[2]:.0f}) not {tok[name]}; "
            ok = (not same) and not detail
            detail = detail or f"light rgb({a[0]:.0f},{a[1]:.0f},{a[2]:.0f}) vs dark rgb({b[0]:.0f},{b[1]:.0f},{b[2]:.0f})"
        else:
            detail = "a theme produced no surface colour"
        res.add("1.9", PASS if ok else FAIL, detail + ("" if ok else " (a frozen hex, or a colour matching no token)"))
    elif measured and len(themes) == 1:
        res.add("1.9", PENDING, f"single-theme run ({themes[0]}): liveness needs both, so it is not proven either way")
    elif measured:
        res.add("1.9", FAIL, "only one theme could be measured, so liveness is unproven")


# ---------------------------------------------------------------------------------------------------------
# Check 2: the loading band
# ---------------------------------------------------------------------------------------------------------


def band_verdicts(samples, fx):
    """samples: list of band_sample dicts in time order. Pure, so --selfcheck can drive it."""
    out = {}
    flags = [x for x in samples if x.get("loading")]
    if not flags:
        for cid in ("2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8"):
            out[cid] = (FAIL, "no load was ever in progress: the fixture did not load, so nothing was measured")
        return out
    first = samples.index(flags[0])
    last = samples.index(flags[-1])
    window = samples[first : last + 1]

    iv = fx["band"]["interval_s"]
    absent = [i for i, x in enumerate(window) if not x.get("band")]
    if absent:
        out["2.1"] = (FAIL, f"the band is absent in {len(absent)} of {len(window)} samples during the load (first at sample {absent[0]})")
    else:
        out["2.1"] = (PASS, f"band present in {len(window)} of {len(window)} samples across a {len(window) * iv:.1f} s load")

    heights = [x["band"]["h"] for x in window if x.get("band")]
    spread = (max(heights) - min(heights)) if heights else 999.0
    out["2.2"] = (
        (PASS, f"height steady, spread {spread:.2f} CSS")
        if spread <= fx["band"]["height_spread_max"]
        else (FAIL, f"height moves {spread:.1f} CSS during the load (max {fx['band']['height_spread_max']})")
    )

    texts = [x["band"]["text"] for x in window if x.get("band")]
    host = fx["band"]["fixture_host"]
    out["2.3"] = (
        (PASS, f"band names the destination ({host})")
        if any(host.lower() in (t or "").lower() for t in texts)
        else (FAIL, f"band never names the destination: {texts[0]!r}" if texts else "band has no text")
    )

    glyphs = [x.get("glyph") for x in window if x.get("glyph") is not None]
    frac = (sum(1 for g in glyphs if g) / len(glyphs)) if glyphs else 0.0
    out["2.4"] = (
        (PASS, f"info glyph visible in {frac:.0%} of the window")
        if glyphs and frac >= fx["band"]["glyph_min_fraction"]
        else (FAIL, f"info glyph visible in {frac:.0%} of the window (floor {fx['band']['glyph_min_fraction']:.0%})")
    )

    widths = [x.get("progress") for x in window if x.get("progress") is not None]
    run = best = 0
    for i in range(1, len(widths)):
        if widths[i] >= widths[i - 1] and widths[i] > 0:
            run += 1
            best = max(best, run)
        else:
            run = 0
    # The band's own width, not the window's: at 390 CSS a 74 px band can never reach 25% of 1440.
    band_w = max([x["band"]["w"] for x in window if x.get("band")] or [0])
    peak = (max(widths) / band_w) if (widths and band_w) else 0.0
    ok = best >= 2 and peak >= fx["band"]["progress_min_fraction"] and widths and widths[0] <= widths[-1]
    out["2.5"] = (
        (PASS, f"progress advances over {best + 1} samples, peak {peak:.0%} of a {band_w:.0f} CSS band")
        if ok
        else (FAIL, f"progress: {best + 1} advancing samples, peak {peak:.0%} of a {band_w:.0f} CSS band (needs 3 samples and {fx['band']['progress_min_fraction']:.0%})")
    )

    stops = [x.get("stop") for x in window if x.get("stop") is not None]
    sfrac = (sum(1 for x in stops if x) / len(stops)) if stops else 0.0
    after = samples[last + 1] if last + 1 < len(samples) else None
    out["2.6"] = (
        (PASS, f"reload is a stop for {sfrac:.0%} of the load")
        if stops and sfrac >= fx["band"]["stop_min_fraction"] and not (after and after.get("stop"))
        else (FAIL, f"reload is a stop for {sfrac:.0%} of the load" + (" and still a stop after it" if after and after.get("stop") else " (the condition never fires: see ف10)"))
    )

    present_after = [i for i, x in enumerate(samples[last + 1 :], start=last + 1) if x.get("band")]
    linger = ((present_after[-1] - last) * iv) if present_after else 0.0
    out["2.7"] = (
        (PASS, "band gone in the first sample after landing")
        if not present_after
        else (FAIL, f"band still present {linger:.1f} s after the load ended (limit {fx['band']['dismiss_within_s']} s)")
        if linger > fx["band"]["dismiss_within_s"]
        else (PASS, f"band gone {linger:.1f} s after landing")
    )

    bands = [x["band"] for x in window if x.get("band")]
    fg = parse_color(bands[0].get("color")) if bands else None
    bgc = parse_color(bands[0].get("bg")) if bands else None
    if fg is None or bgc is None:
        out["2.8"] = (FAIL, "the band reports no text or background colour, so its contrast cannot be computed")
    else:
        base = (255.0, 255.0, 255.0, 1.0) if not fx.get("_dark") else (28.0, 27.0, 34.0, 1.0)
        back = composite(bgc, base)
        c = contrast(composite(fg, back), back)
        floor = fx["band"]["min_contrast_band"]
        out["2.8"] = (
            (PASS, f"band text {c:.2f}:1 (floor {floor})")
            if c >= floor
            else (FAIL, f"band text {c:.2f}:1, below {floor}")
        )
    return out


def fast_page_verdict(samples, fx):
    """2.9: the cheap way to pass 2.1 is to show the band always, which is worse than showing it late.

    The stop clause only looks at samples after the load. A reload button legitimately carries displaystop
    while a page is loading, including the single sample a 50 ms page gives it; that is 2.6's business, and
    failing a fast page for it would be failing a correct build.
    """
    shown = sum(1 for x in samples if x.get("band"))
    last_loading = -1
    for i, x in enumerate(samples):
        if x.get("loading"):
            last_loading = i
    stuck = [i for i, x in enumerate(samples[last_loading + 1 :], start=last_loading + 1) if x.get("stop")]
    if shown > fx["band"]["fast_max_band_samples"] or stuck:
        return (
            FAIL,
            f"on a {fx['band']['fast_delay_ms']} ms page the band showed in {shown} samples"
            + (f", and reload was still a stop at sample {stuck[0]} after the load ended" if stuck else ""),
        )
    return (
        PASS,
        f"on a {fx['band']['fast_delay_ms']} ms page the band showed in {shown} sample(s) and reload was not a stop after the load",
    )


def run_band(s: Sampler, res: Results, fx, themes, delay_ms):
    server, base = serve(delay_ms)
    sel = fx["band"]["selectors"]["band"]
    psel = fx["band"]["selectors"].get("progress")
    gsel = fx["band"]["selectors"].get("glyph")
    fx["band"]["fixture_host"] = f"127.0.0.1:{server.server_port}"
    for theme in themes:
        s.set_dark(theme == "dark")
        s.chrome(
            """
            const url = arguments[0];
            gBrowser.selectedBrowser.loadURI(Services.io.newURI(url), {triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()});
            return true;
            """,
            base + "slow",
        )
        samples = []
        for _ in range(fx["band"]["samples"]):
            samples.append(s.band_sample(sel, psel, gsel) or {})
            time.sleep(fx["band"]["interval_s"])
        v = band_verdicts(samples, fx)
        for cid, (state, detail) in sorted(v.items()):
            res.add(cid, state, f"[{theme}] {detail}")

        # 2.9: the same group on a page that lands at once
        s.chrome(
            """
            const url = arguments[0];
            gBrowser.selectedBrowser.loadURI(Services.io.newURI(url), {triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()});
            return true;
            """,
            base + "fast",
        )
        fast = []
        for _ in range(fx["band"]["fast_samples"]):
            fast.append(s.band_sample(sel, psel, gsel) or {})
            time.sleep(fx["band"]["interval_s"])
        state, detail = fast_page_verdict(fast, fx)
        res.add("2.9", state, f"[{theme}] {detail}")
    server.shutdown()


# ---------------------------------------------------------------------------------------------------------
# --selfcheck: the pure half, no browser. Proves the thresholds bite.
# ---------------------------------------------------------------------------------------------------------


def selfcheck():
    fx = json.load(open(DEFAULT_FIXTURES))
    failures = []

    def expect(label, got, want):
        if got != want:
            failures.append(f"{label}: expected {want}, got {got}")
            print(f"FAIL selfcheck {label}: expected {want}, got {got}")
        else:
            print(f"PASS selfcheck {label}")

    # contrast maths against numbers we already measured
    field = contrast(parse_color("#f1edf8"), parse_color("#3b3057"))
    expect("contrast field text 10.43", round(field, 2), 10.43)
    row = contrast(parse_color("#f1edf8"), parse_color("#41345f"))
    expect("contrast row 9.68", round(row, 2), 9.68)
    expect("contrast white on black", round(contrast((255, 255, 255, 1), (0, 0, 0, 1)), 2), 21.0)
    expect("parse rgba alpha", parse_color("rgba(26, 26, 26, 0.85)")[3], 0.85)
    expect("shadow blur", round(shadow_metrics("rgba(0, 0, 0, 0.41) 0px 24px 88px 0px")[0], 0), 88.0)

    good = {
        "rect": {"x": 415.0, "y": 44.0, "w": 610.0, "h": 97.38},
        "background": "rgb(59, 48, 87)",
        "radius": "15px",
        "outlineWidth": "1px",
        "outlineStyle": "solid",
        "shadow": "none",
        "backdrop": "none",
        "fieldColor": "rgb(241, 237, 248)",
        "rowBg": "rgb(65, 52, 95)",
        "rowText": "rgb(241, 237, 248)",
        "secColor": "rgb(169, 157, 192)",
        "rootBg": "rgb(59, 48, 87)",
        "coverage": [True, True, True, True],
        "colorScheme": "dark",
    }
    v = focus_verdicts(good, fx, set(), 1440)
    expect("1.1 on the measured build", v["1.1"][0], PASS)
    expect("1.6 on the measured build", v["1.6"][0], PASS)
    expect("1.8 on the measured build", v["1.8"][0], PASS)
    expect("1.11 pending without N3", v["1.11"][0], PENDING)
    expect("1.12 pending without N4/N5", v["1.12"][0], PENDING)
    expect("1.12 still pending with N4 alone", focus_verdicts(good, fx, {"N4"}, 1440)["1.12"][0], PENDING)

    collapsed = dict(good, rect={"x": 415.0, "y": 44.0, "w": 610.0, "h": 2.0})
    expect("1.1 catches the 2 CSS collapse", focus_verdicts(collapsed, fx, set(), 1440)["1.1"][0], FAIL)

    thin = dict(good, fieldColor="rgb(150, 140, 175)")
    expect("1.6 catches thin text", focus_verdicts(thin, fx, set(), 1440)["1.6"][0], FAIL)

    see_through = dict(good, coverage=[True, False, True, True])
    expect("1.3 catches results showing through", focus_verdicts(see_through, fx, set(), 1440)["1.3"][0], FAIL)

    faint = dict(good, background="rgba(59, 48, 87, 0.4)")
    expect("1.3 catches a faint surface", focus_verdicts(faint, fx, set(), 1440)["1.3"][0], FAIL)

    n3 = dict(good, shadow="rgba(0, 0, 0, 0.41) 0px 24px 88px 0px")
    expect("1.11 passes once N3 lands with a shadow", focus_verdicts(n3, fx, {"N3"}, 1440)["1.11"][0], PASS)
    expect("1.11 fails once N3 lands without one", focus_verdicts(good, fx, {"N3"}, 1440)["1.11"][0], FAIL)

    blurry = dict(good, backdrop="blur(40px)")
    expect("1.12 fails if blur ignores reduced-transparency", focus_verdicts(dict(blurry, reduced_transparency_ok=False), fx, {"N4", "N5"}, 1440)["1.12"][0], FAIL)
    expect("1.12 passes with the gate", focus_verdicts(blurry, fx, {"N4", "N5"}, 1440)["1.12"][0], PASS)

    # band
    def sample(i, band=True, h=32.0, text="127.0.0.1:8765/slow", glyph=True, prog=None, stop=True, loading=True):
        return {
            "loading": loading,
            "band": {"h": h, "w": 1440.0, "text": text} if band else None,
            "glyph": glyph,
            "progress": prog if prog is not None else 100.0 + i * 60.0,
            "stop": stop,
        }

    series = [sample(i) for i in range(24)] + [sample(24, band=False, glyph=False, stop=False, loading=False)]
    fx["band"]["fixture_host"] = "127.0.0.1:8765"
    v = band_verdicts(series, fx)
    for cid in ("2.1", "2.2", "2.3", "2.4", "2.5", "2.6"):
        expect(f"{cid} on a good band", v[cid][0], PASS)

    blink = [sample(i, band=(i != 12)) for i in range(24)] + [sample(24, band=False, glyph=False, stop=False, loading=False)]
    expect("2.1 catches the blink", band_verdicts(blink, fx)["2.1"][0], FAIL)

    jump = [sample(i, h=(32.0 if i < 10 else 44.0)) for i in range(24)] + [sample(24, band=False, glyph=False, stop=False, loading=False)]
    expect("2.2 catches the jump", band_verdicts(jump, fx)["2.2"][0], FAIL)

    generic = [sample(i, text="Loading") for i in range(24)] + [sample(24, band=False, glyph=False, stop=False, loading=False)]
    expect("2.3 catches a band with no destination", band_verdicts(generic, fx)["2.3"][0], FAIL)

    flat = [sample(i, prog=120.0) for i in range(24)] + [sample(24, band=False, glyph=False, stop=False, loading=False)]
    expect("2.5 catches a static bar", band_verdicts(flat, fx)["2.5"][0], FAIL)

    nostop = [sample(i, stop=False) for i in range(24)] + [sample(24, band=False, glyph=False, stop=False, loading=False)]
    expect("2.6 catches a reload that never becomes a stop", band_verdicts(nostop, fx)["2.6"][0], FAIL)

    linger = [sample(i) for i in range(24)] + [sample(24, band=True, glyph=False, stop=False, loading=False)] * 8
    expect("2.7 catches a band that lingers", band_verdicts(linger, fx)["2.7"][0], FAIL)

    fx["_dark"] = False
    dim = [dict(sample(i), band=dict(sample(i)["band"], color="rgb(90, 80, 110)", bg="rgb(59, 48, 87)")) for i in range(24)]
    dim.append(sample(24, band=False, glyph=False, stop=False, loading=False))
    expect("2.8 catches dim band text", band_verdicts(dim, fx)["2.8"][0], FAIL)
    bright = [dict(sample(i), band=dict(sample(i)["band"], color="rgb(241, 237, 248)", bg="rgb(59, 48, 87)")) for i in range(24)]
    bright.append(sample(24, band=False, glyph=False, stop=False, loading=False))
    expect("2.8 passes legible band text", band_verdicts(bright, fx)["2.8"][0], PASS)

    # 2.5 must not divide by the window: a 74 CSS band at 390, progress reaching 55% of it
    narrow = []
    for i in range(24):
        b = sample(i, prog=10.0 + i * 1.7)
        b["band"] = dict(b["band"], w=74.0)
        narrow.append(b)
    narrow.append(sample(24, band=False, glyph=False, stop=False, loading=False))
    expect("2.5 measures against the band's own width at 390", band_verdicts(narrow, fx)["2.5"][0], PASS)
    dead = []
    for i in range(24):
        b = sample(i, prog=0.0)
        b["band"] = dict(b["band"], w=74.0)
        dead.append(b)
    dead.append(sample(24, band=False, glyph=False, stop=False, loading=False))
    expect("2.5 still catches a dead bar at 390", band_verdicts(dead, fx)["2.5"][0], FAIL)

    # 2.9 must not fail a correct build for a stop that is legitimately there during the load
    legit = [sample(i, loading=(i == 0), band=(i == 0), glyph=False, stop=(i == 0)) for i in range(10)]
    expect("2.9 allows a stop during the one loading sample", fast_page_verdict(legit, fx)[0], PASS)
    stuck_after = [sample(i, loading=(i == 0), band=(i == 0), glyph=False, stop=(i >= 0)) for i in range(10)]
    expect("2.9 catches a stop that stays after the load", fast_page_verdict(stuck_after, fx)[0], FAIL)

    always = [sample(i, loading=(i < 5)) for i in range(10)]
    expect("2.9 catches a band that is always shown", fast_page_verdict(always, fx)[0], FAIL)
    quick = [sample(i, loading=(i == 0), band=(i == 0), stop=False, glyph=False) for i in range(10)]
    expect("2.9 passes a band that blinks once", fast_page_verdict(quick, fx)[0], PASS)

    noload = [sample(i, loading=False, band=False, glyph=False, stop=False) for i in range(10)]
    expect("a fixture that never loaded fails, not skips", band_verdicts(noload, fx)["2.1"][0], FAIL)

    print(f"\nselfcheck: {len(failures)} failure(s)")
    return 1 if failures else 0


# ---------------------------------------------------------------------------------------------------------


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--binary", help="path to the built sadim binary")
    ap.add_argument("--geckodriver", default="geckodriver")
    ap.add_argument("--display", default=os.environ.get("DISPLAY", ":99"))
    ap.add_argument("--group", choices=["focus", "band", "all"], default="all")
    ap.add_argument("--theme", choices=["light", "dark", "both"], default="both")
    ap.add_argument("--width", type=int, default=1440, help="CSS width for the wide pass")
    ap.add_argument("--narrow-width", type=int, default=390)
    ap.add_argument("--landed", default="", help="comma list of landed ledger rows that gate a check, e.g. N3,N4,N5")
    ap.add_argument("--fixtures", default=DEFAULT_FIXTURES)
    ap.add_argument("--delay-ms", type=int, default=2500, help="how long the fixture page takes to load")
    ap.add_argument("--out", help="write the per-check result as JSON here")
    ap.add_argument("--selfcheck", action="store_true", help="run the pure half only: no browser needed")
    a = ap.parse_args(argv)

    if a.selfcheck:
        return selfcheck()
    if not a.binary:
        print("FAIL 0.0 no --binary: a build it cannot measure is a failure, not a skip", file=sys.stderr)
        return 2

    fx = json.load(open(a.fixtures))
    landed = {x.strip() for x in a.landed.split(",") if x.strip()}
    themes = ["light", "dark"] if a.theme == "both" else [a.theme]
    res = Results()

    try:
        from selenium import webdriver
        from selenium.webdriver.firefox.options import Options
        from selenium.webdriver.firefox.service import Service
    except ImportError:
        print("FAIL 0.0 selenium is not installed (tests/bench/requirements.txt): a build it cannot measure is a failure", file=sys.stderr)
        return 2

    o = Options()
    o.binary_location = a.binary
    o.add_argument(f"--width={a.width}")
    o.add_argument("--height=900")
    env = dict(os.environ, DISPLAY=a.display)
    svc = Service(a.geckodriver, service_args=["--allow-system-access"], env=env)
    try:
        driver = webdriver.Firefox(options=o, service=svc)
    except Exception as e:  # noqa: BLE001 - the reason is the result
        print(f"FAIL 0.0 the browser would not open: {e}", file=sys.stderr)
        return 2

    try:
        s = Sampler(driver)
        if a.group in ("focus", "all"):
            run_focus(s, res, fx, landed, a.width, themes)
        if a.group in ("band", "all"):
            run_band(s, res, fx, themes, a.delay_ms)
    finally:
        try:
            driver.quit()
        except Exception:  # noqa: BLE001
            pass

    f, ran = res.summary()
    if a.out:
        with open(a.out, "w") as fh:
            json.dump({"checks": res.rows, "landed": sorted(landed)}, fh, indent=1)
    if f:
        return 1
    return 0 if ran else 2


if __name__ == "__main__":
    sys.exit(main())
