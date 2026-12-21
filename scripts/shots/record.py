#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Records a short clip of a built Sadim for the website, and the poster frame that stands in for it.

  python3 scripts/shots/record.py --binary <build>/sadim --clip hero --lang en --out /tmp/clips

Same machine and method as capture.py (Xvfb, xfwm4, a fresh profile, the fixture served as https://news.example/
through its own CA), with the screen recorded by ffmpeg instead of grabbed once. The clip shows the claim the
page's section makes, happening: the actions below are the browser's own, driven over Marionette, and the pointer
is never drawn.

Writes <clip>-<lang>.mp4 (H.264, no sound, faststart, 30 fps), <clip>-<lang>-poster.webp (the frame the page shows
before the clip arrives and instead of it under reduced motion) and <clip>-<lang>.json (what happened, and the
frame rect, for the record).

Needs Xvfb, xfwm4, xdotool, scrot, openssl, Pillow and ffmpeg.
"""

import argparse
import json
import re
import os
import subprocess
import sys
import tempfile
import time

import capture as C

FFMPEG = os.environ.get("FFMPEG", "/usr/bin/ffmpeg")
WIDTH, HEIGHT = C.WIDTH, C.HEIGHT  # 2732x1536 device pixels, dpr 2, so 1366x768 CSS in a maximized window


def ffmpeg_record(path, display, seconds):
    return subprocess.Popen(
        [FFMPEG, "-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0", "-framerate", "30",
         "-video_size", f"{WIDTH}x{HEIGHT}", "-i", f"{display.name}+0,0", "-t", str(seconds),
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", path],
        env=display.env(), stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def window_rect(mn):
    """The browser window's place on the screen and its size, in device pixels."""
    return mn.run("""
const win = Services.wm.getMostRecentWindow("navigator:browser");
if (!win) return null;
const dpr = win.devicePixelRatio;
const rect = win.document.getElementById("main-window").getBoundingClientRect();
return { x: Math.round(win.mozInnerScreenX * dpr), y: Math.round(win.mozInnerScreenY * dpr),
         width: Math.round(rect.width * dpr), height: Math.round(rect.height * dpr), dpr };
""")


# Each clip: what the page's section says the product does, in the browser's own actions.
def warm_hero(mn, display, lang):
    """The page is loaded and quiet before the recording starts: the clip opens on the product, not on a blank tab."""
    # The Arabic clip reads an Arabic page: a clip of the Arabic browser on an English news page undercuts the one
    # thing the page claims (owner via main, 2026-12-21). The fixture serves both, same two blocked requests.
    mn.command("WebDriver:Navigate", {"url": "https://news.example/ar/" if lang == "ar" else "https://news.example/"})
    time.sleep(5.0)


def play_hero(mn, display, lang):
    """The page, the shield's count beside the address, then the panel that says what it stopped, then the page again."""
    time.sleep(1.6)  # the page at rest with its count already in the toolbar
    where = mn.run("""
const r = document.getElementById("sadim-shield-button").getBoundingClientRect();
return [window.mozInnerScreenX + r.x + r.width / 2, window.mozInnerScreenY + r.y + r.height / 2, window.devicePixelRatio];
""")
    display.xdotool("mousemove", str(int(where[0] * where[2])), str(int(where[1] * where[2])), "click", "1")
    time.sleep(4.2)
    display.xdotool("key", "Escape")
    time.sleep(2.2)
    return mn.run(C.PANEL)


def play_shield(mn, display, lang):
    """The panel on a page with three blocked things, held long enough to read."""
    mn.command("WebDriver:Navigate", {"url": "https://news.example/three/"})
    time.sleep(4.0)
    where = mn.run("""
const r = document.getElementById("sadim-shield-button").getBoundingClientRect();
return [window.mozInnerScreenX + r.x + r.width / 2, window.mozInnerScreenY + r.y + r.height / 2, window.devicePixelRatio];
""")
    display.xdotool("mousemove", str(int(where[0] * where[2])), str(int(where[1] * where[2])), "click", "1")
    time.sleep(5.0)
    return mn.run(C.PANEL)


WARMUPS = {"hero": warm_hero, "shield": None}
CLIPS = {"hero": (play_hero, 8.0), "shield": (play_shield, 10.0)}


def binary_stamp(binary):
    """The build the clip is of, read from the binary itself: the version it reports and the commit it was built
    from. A clip that names its build is evidence; one that does not is a plausible video (2026-12-21)."""
    ini_path = os.path.join(os.path.dirname(os.path.abspath(binary)), "application.ini")
    ini = open(ini_path, encoding="utf-8").read()
    def pick(key):
        m = re.search(rf"^{key}=(.*)$", ini, re.M)
        return m.group(1).strip() if m else None
    version, commit, build_id = pick("Version"), pick("SourceStamp"), pick("BuildID")
    if not version or not commit:
        raise RuntimeError(f"{ini_path} has no Version or SourceStamp: the clip could not name its build")
    return {"build": version, "commit": commit, "buildId": build_id}


def record(args, display, fixture, lang):
    play, seconds = CLIPS[args.clip]
    theme = args.theme
    profile = tempfile.mkdtemp(prefix=f"rec-{lang}-{theme}-")
    port = C.free_port(args.port + abs(hash((lang, theme, args.clip))) % 40)
    C.user_js(profile, port, lang, theme, fixture.pac)
    env = display.env(MOZ_CRASHREPORTER_DISABLE="1", LANG="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LC_ALL="ar_EG.UTF-8" if lang == "ar" else "en_US.UTF-8",
                      LANGUAGE="ar" if lang == "ar" else "en_US")
    proc = subprocess.Popen([args.binary, "--profile", profile, "--marionette", "-remote-allow-system-access",
                             "--no-remote"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    mn = C.Marionette(port)
    raw = os.path.join(args.out, f"{args.clip}-{lang}.raw.mp4")
    try:
        if not C.trust(fixture, mn):
            raise RuntimeError("the fixture's CA was not trusted")
        for _ in range(45):
            if mn.run(C.SHIELD_ACTIVE):
                break
            time.sleep(2)
        else:
            raise RuntimeError("SShield never became active")
        mn.run("if (window.windowState !== window.STATE_MAXIMIZED) window.maximize();")
        time.sleep(2)
        mn.run(C.SETTLE)
        rect = window_rect(mn)
        mn.command("Marionette:SetContext", {"value": "content"})
        mn.context = "content"
        warm = WARMUPS[args.clip]
        if warm:
            warm(mn, display, lang)
            mn.run(C.SETTLE)
        rec = ffmpeg_record(raw, display, seconds)
        time.sleep(0.6)  # the first frame is the window at rest, not a half-drawn one
        panel = play(mn, display, lang)
        rec.wait(timeout=seconds + 30)
        if rec.returncode != 0:
            raise RuntimeError(rec.stderr.read().decode()[-800:])
        return raw, rect, panel
    finally:
        try:
            mn.close()
        except Exception:
            pass
        time.sleep(1)
        proc.kill()


def encode(raw, rect, out, lang, clip, width=1280):
    """Crops the recording to the window and scales it to the width the page draws it at."""
    mp4 = os.path.join(out, f"{clip}-{lang}.mp4")
    crop = f"crop={rect['width']}:{rect['height']}:{rect['x']}:{rect['y']},scale={width}:-2:flags=lanczos"
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", raw, "-vf", crop, "-an",
                    "-c:v", "libx264", "-preset", "slow", "-crf", "30", "-profile:v", "main", "-level", "3.1",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-g", "60", mp4], check=True)
    poster = os.path.join(out, f"{clip}-{lang}-poster.webp")
    frame = os.path.join(out, f"{clip}-{lang}-poster.png")
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-sseof", "-1.2", "-i", mp4, "-frames:v", "1", frame],
                   check=True)
    from PIL import Image
    Image.open(frame).save(poster, "WEBP", quality=82, method=6)
    os.remove(frame)
    return mp4, poster


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--binary", required=True)
    parser.add_argument("--clip", default="hero", choices=sorted(CLIPS))
    parser.add_argument("--lang", default="en,ar")
    parser.add_argument("--theme", default="light")
    parser.add_argument("--out", default="/tmp/clips")
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--port", type=int, default=2928)
    parser.add_argument("--display", default=":98")
    parser.add_argument("--keep-raw", action="store_true")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    display = C.Display(args.display)
    fixture = C.Fixture(display)
    try:
        for lang in args.lang.split(","):
            raw, rect, panel = record(args, display, fixture, lang)
            mp4, poster = encode(raw, rect, args.out, lang, args.clip, args.width)
            if not args.keep_raw:
                os.remove(raw)
            info = {"clip": args.clip, "lang": lang, "theme": args.theme, "rect": rect, "panel": panel,
                    **binary_stamp(args.binary),
                    "mp4_bytes": os.path.getsize(mp4), "poster_bytes": os.path.getsize(poster)}
            with open(os.path.join(args.out, f"{args.clip}-{lang}.json"), "w", encoding="utf-8") as f:
                json.dump(info, f, ensure_ascii=False, indent=1)
            print(json.dumps(info, ensure_ascii=False), flush=True)
    finally:
        fixture.close()
        display.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
