import re
from pathlib import Path

ROOT = Path("/tmp/proto")
src = (ROOT / "en/index.html").read_text()

SWITCHER = """
<div class="proto-switch" role="navigation" aria-label="Prototype variants">
  <span class="proto-switch-k">Prototype</span>
  <a href="proto-a.html" data-v="a">A · Cinema</a>
  <a href="proto-b.html" data-v="b">B · Editorial</a>
  <a href="proto-c.html" data-v="c">C · Window</a>
</div>
"""

BASE_CSS = """
/* Prototype only: variants of the first screen, ?variant via separate files. */
[data-reveal]{opacity:1 !important;transform:none !important;transition:none !important}
.proto-switch{position:fixed;inset-block-end:18px;inset-inline:0;margin-inline:auto;width:fit-content;
  z-index:9999;display:flex;gap:4px;align-items:center;padding:6px;border-radius:12px;
  background:#0b0716;border:1px solid rgb(255 255 255 / .14);font:500 13px/1 Sora,system-ui,sans-serif}
.proto-switch-k{color:#9d95b4;font:400 11px/1 "IBM Plex Mono",monospace;letter-spacing:.08em;
  text-transform:uppercase;padding:0 10px}
.proto-switch a{color:#efeaf7;text-decoration:none;padding:9px 14px;border-radius:8px;background:rgb(255 255 255 / .06)}
.proto-switch a[aria-current]{background:#efeaf7;color:#0b0716}
"""

A = """
/* A — Cinema: the window fills the frame and runs off the bottom of the screen. */
body.home-a .a-hero{min-height:52svh;display:flex;align-items:flex-end;padding-block:120px 0}
body.home-a .a-hero-inner{max-width:1360px;margin-inline:auto;width:100%;padding-inline:var(--gutter);
  padding-block-end:clamp(28px,3vw,44px)}
body.home-a .a-hero h1{font-size:clamp(46px,7.2vw,124px);line-height:.94;letter-spacing:-.04em;max-width:12ch}
body.home-a .a-hero .a-note{margin-block-start:18px}
body.home-a .a-hero-plate{max-width:none;padding:0;margin:0}
body.home-a .a-hero-plate img{width:100%;height:auto;display:block}
body.home-a .a-hero-media,body.home-a .a-hero-frame{border-radius:0;overflow:hidden;border:0}
"""

B = """
/* B — Editorial: a printed page about a browser. Cream, two columns, no night hero. */
body.home-a,body.home-a .a-stage{background:#f6f2ec}
body.home-a .a-hero{background:#f6f2ec;color:#16130f;min-height:auto;padding-block:140px 0}
body.home-a .a-hero-inner{max-width:1360px;margin-inline:auto;padding-inline:var(--gutter);
  display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:clamp(32px,4vw,72px)}
body.home-a .a-hero h1{color:#16130f;font-size:clamp(38px,4.4vw,68px);line-height:1.02;letter-spacing:-.03em;max-width:16ch}
body.home-a .a-hero .a-accent{color:#4b2f8f}
body.home-a .a-hero .a-note{color:#5d554b}
body.home-a .a-hero .button-big{background:#16130f;color:#f6f2ec;border-color:#16130f}
body.home-a .a-hero-plate{max-width:none;padding:0;margin-block:clamp(32px,4vw,56px) 0}
body.home-a .a-hero-media{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,4vw,72px);
  max-width:1360px;margin-inline:auto;padding-inline:var(--gutter);align-items:start}
body.home-a .a-hero-media::before{content:"The Sadim window, 1:1. Windows and Linux, 1.0 opens soon.";font:400 13px/1.6 "IBM Plex Mono",monospace;color:#5d554b;grid-column:1;grid-row:1;max-width:22ch}
body.home-a .a-hero-frame{grid-column:2;grid-row:1;border-radius:12px;overflow:hidden;border:1px solid rgb(22 19 15 / .12)}
body.home-a .a-hero-plate img{width:100%;height:auto;display:block}
body.home-a:not(.past-hero) .bar{background:rgb(246 242 236 / .9);border-color:rgb(22 19 15 / .1);box-shadow:none}
body.home-a:not(.past-hero) .bar .brand,body.home-a:not(.past-hero) .bar-nav a{color:#16130f}
body.home-a:not(.past-hero) .bar .nav-cta{background:#16130f;color:#f6f2ec}
body.home-a:not(.past-hero) .bar .mark{background:url("sadim-mark.svg") center / contain no-repeat}
"""

C_CHROME = """
<div class="proto-chrome">
  <div class="proto-tab"><span class="proto-tab-dot"></span>Sadim — a browser that does the heavy lifting<span class="proto-tab-x">×</span></div>
  <div class="proto-bar">
    <span class="proto-back">‹</span><span class="proto-fwd">›</span>
    <span class="proto-addr">sadim.saqrcorp.tech/en/</span>
    <span class="proto-nav"><a href="/en/features/">Features</a><a href="/en/privacy/">Privacy</a><a href="/en/waitlist/">Join the waitlist</a></span>
  </div>
</div>
"""

C = """
/* C — Window: the page is a page inside the browser, chrome and all. */
body.home-a .bar{display:none}
.proto-chrome{position:sticky;top:0;z-index:70;background:#efeaf7;border-block-end:1px solid rgb(22 19 15 / .12);
  font:500 13px/1 Sora,system-ui,sans-serif;color:#2a241d}
.proto-tab{display:flex;align-items:center;gap:10px;padding:10px 14px 0;max-width:16rem;
  background:#f6f2ec;border:1px solid rgb(22 19 15 / .12);border-block-end:0;border-radius:10px 10px 0 0;
  margin-inline-start:14px;font-size:12.5px}
.proto-tab-dot{width:14px;height:14px;border-radius:4px;background:#5b4bb0}
.proto-tab-x{margin-inline-start:auto;color:#7a7268}
.proto-bar{display:flex;align-items:center;gap:12px;padding:8px 14px 10px}
.proto-back,.proto-fwd{color:#7a7268}
.proto-addr{flex:1;background:#f6f2ec;border:1px solid rgb(22 19 15 / .1);border-radius:8px;
  padding:7px 12px;font:400 12.5px/1 "IBM Plex Mono",monospace;color:#4b443c}
.proto-nav{display:flex;gap:16px}
.proto-nav a{color:#2a241d;text-decoration:none;font-size:13px}
body.home-a .a-hero{padding-block-start:clamp(56px,7vw,104px)}
"""

variants = {
    "a": ("A · Cinema", A, ""),
    "b": ("B · Editorial", B, ""),
    "c": ("C · Window", C, C_CHROME),
}

for key, (label, css, chrome) in variants.items():
    page = src
    page = page.replace("<head>", '<head>\n<base href="/">', 1)
    page = re.sub(r'<link rel="canonical"[^>]*>', "", page)
    style = f"<style>{BASE_CSS}\n{css}</style>\n</head>"
    page = page.replace("</head>", style, 1)
    page = page.replace("</body>", SWITCHER + "\n</body>", 1)
    if chrome:
        page = page.replace("<body", "<body", 1)
        page = re.sub(r"(<body[^>]*>)", r"\1" + chrome.replace("\\", "\\\\"), page, count=1)
    for k in variants:
        page = page.replace(
            f'<a href="proto-{k}.html"',
            f'<a href="proto-{k}.html"' + (' aria-current="page"' if k == key else ""),
            1,
        )
    (ROOT / f"proto-{key}.html").write_text(page)
    print(key, len(page))
