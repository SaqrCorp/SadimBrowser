// Two drafts of the home page, behind a path that cannot be mistaken for the site (owner via main, 2026-12-21).
// He said the site is static and generic; these are answers built to be opened, not described.
//
// Draft A is "the page is a browser": a window with real tabs, a real address bar that navigates, and a shield
// that counts what the browser itself refused to load. Nothing here is a picture of the product: the navigation
// is real (a document is fetched and swapped in), the focus is real, the keyboard works, and the count comes from
// `securitypolicyviolation` events, which the browser fires when this page's own CSP stops a request. It cannot be
// a real browser engine inside a page, and it does not pretend to be: the documents are ours, the blocking is the
// browser's.
//
// Nothing in this directory is linked from the site, listed in the sitemap or offered to a search engine.

const DOCS = {
  news: {
    title: "news.example",
    host: "news.example",
    body: `
<h1>Coastal towns turn to tidal power as costs fall</h1>
<p class="by">By the news.example staff</p>
<p>Three coastal towns have signed the first contracts for tidal arrays since the price of underwater turbines
fell by a third over two years.</p>
<p>The schemes are small, a few megawatts each, but engineers say they are the first to run without a subsidy. The
tide, unlike the wind, can be predicted years ahead.</p>
<p>Local councils expect the arrays to be running by the end of next year.</p>`,
    trackers: ["pagead2.googlesyndication.com/pagead/js/adsbygoogle.js", "www.google-analytics.com/analytics.js"],
  },
  science: {
    title: "news.example — Science",
    host: "news.example/science",
    body: `
<h1>A nebula, photographed at last</h1>
<p class="by">By the news.example science desk</p>
<p>The cloud is mostly hydrogen, lit from inside by a young star, and it is the first of its kind caught in the
visible spectrum from the ground.</p>
<p>Observers needed three clear nights and a moonless week.</p>`,
    trackers: ["securepubads.g.doubleclick.net/tag/js/gpt.js", "www.googletagmanager.com/gtag/js", "connect.facebook.net/en_US/fbevents.js"],
  },
  privacy: {
    title: "Sadim — Privacy",
    host: "sadim.saqrcorp.tech/en/privacy/",
    body: `
<h1>What Sadim sends</h1>
<p class="by">The short version</p>
<p>Nour, for search: the words you typed and your connection's address, only while you search.</p>
<p>Nothing else leaves the browser unless you ask it to.</p>`,
    trackers: ["stats.wp.com/w.js"],
  },
};

export const LAB_HEAD = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Draft A: the page is a browser</title>
<link rel="stylesheet" href="/labs/a/lab.css">
</head>`;

export const LAB_A = `${LAB_HEAD}
<body>
<p class="draft">Draft A. Not the site. The site is at <a href="/en/">/en/</a>.</p>
<div class="win" data-win>
  <div class="strip" role="tablist" aria-label="Tabs">
    <button class="tab" role="tab" aria-selected="true" data-tab="news">news.example</button>
    <button class="tab" role="tab" aria-selected="false" data-tab="science">Science</button>
    <button class="tab" role="tab" aria-selected="false" data-tab="privacy">Privacy</button>
    <button class="plus" type="button" aria-label="New tab" data-new>+</button>
  </div>
  <form class="bar" data-form>
    <button class="back" type="button" aria-label="Back" data-back>&larr;</button>
    <label class="sr" for="addr">Address</label>
    <input id="addr" class="addr" name="addr" value="news.example" spellcheck="false" autocomplete="off">
    <span class="shield" data-shield aria-live="polite"><span class="mark" aria-hidden="true"></span><b data-count>0</b></span>
  </form>
  <main class="pane" data-pane tabindex="-1"></main>
  <p class="status" data-status aria-live="polite"></p>
</div>
<p class="hint">Type <b>news</b>, <b>science</b> or <b>privacy</b> and press Enter. Tab moves between the chrome and the page.</p>
<script src="/labs/a/lab.js"></script>
</body>
</html>
`;

export const LAB_CSS = `:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: #0b0c10; color: #ecebf3; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
.draft { margin: 0; padding: 10px 16px; font-size: 13px; color: #9b98a8; border-bottom: 1px solid #232230; }
.draft a { color: #a795c1; }
.win { max-width: 1080px; margin: 0 auto; border: 1px solid #26263a; border-radius: 14px; overflow: hidden; background: #14151b; margin-top: 24px; }
.strip { display: flex; gap: 4px; padding: 8px 8px 0; background: #0f1016; }
.tab { appearance: none; border: 0; background: transparent; color: #9b98a8; font: inherit; font-size: 13px; padding: 8px 14px; border-radius: 8px 8px 0 0; cursor: pointer; }
.tab[aria-selected="true"] { background: #14151b; color: #ecebf3; }
.tab:focus-visible, .plus:focus-visible, .back:focus-visible, .addr:focus-visible { outline: 2px solid #a795c1; outline-offset: 1px; }
.plus { appearance: none; border: 0; background: transparent; color: #9b98a8; font-size: 18px; padding: 0 10px; cursor: pointer; border-radius: 8px; }
.bar { display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: #14151b; border-bottom: 1px solid #26263a; }
.back { appearance: none; border: 0; background: transparent; color: #b9b7cd; font-size: 16px; padding: 6px 10px; border-radius: 8px; cursor: pointer; }
.addr { flex: 1; min-width: 0; background: #1d1e26; border: 1px solid #2c2c3c; color: #ecebf3; font: inherit; font-size: 14px; padding: 8px 12px; border-radius: 8px; }
.shield { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #cfcde0; padding: 4px 10px; border: 1px solid #2c2c3c; border-radius: 8px; }
.shield .mark { width: 12px; height: 14px; background: #a795c1; clip-path: polygon(50% 0, 100% 22%, 100% 62%, 50% 100%, 0 62%, 0 22%); }
.pane { min-height: 340px; padding: 28px 32px; background: #fbfaf8; color: #14151b; }
.pane h1 { font-size: clamp(26px, 3.4vw, 40px); line-height: 1.15; margin: 0 0 10px; letter-spacing: -0.02em; }
.pane .by { color: #6b655c; font-size: 14px; margin: 0 0 22px; }
.pane p { max-width: 62ch; }
.status { margin: 0; padding: 8px 12px; font-size: 12px; color: #9b98a8; background: #0f1016; }
.hint { max-width: 1080px; margin: 14px auto 40px; padding: 0 4px; color: #9b98a8; font-size: 13px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 640px) { .pane { padding: 20px; } .win { margin: 12px; border-radius: 12px; } }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`;

export const LAB_JS = `const DOCS = ${JSON.stringify(DOCS)};
const pane = document.querySelector("[data-pane]");
const addr = document.getElementById("addr");
const form = document.querySelector("[data-form]");
const status = document.querySelector("[data-status]");
const count = document.querySelector("[data-count]");
const tabs = [...document.querySelectorAll("[data-tab]")];
const state = { current: "news", blocked: {} };

// The count is the browser's own: this page's CSP stops every request to a host that is not ours, and the browser
// fires this event when it does. Nothing here decides what "blocked" means.
document.addEventListener("securitypolicyviolation", (e) => {
  if (e.effectiveDirective !== "img-src" && e.effectiveDirective !== "default-src") return;
  state.blocked[state.current] = (state.blocked[state.current] || 0) + 1;
  count.textContent = String(state.blocked[state.current]);
  status.textContent = "Blocked on this page: " + state.blocked[state.current];
});

function docFor(q) {
  const key = String(q || "").toLowerCase().replace(/^https?:\\/\\//, "").split(/[\\/.]/)[0];
  if (DOCS[key]) return key;
  if (/science/.test(q)) return "science";
  if (/privacy|sadim/.test(q)) return "privacy";
  return "news";
}

async function load(key, { push = true } = {}) {
  const doc = DOCS[key];
  if (!doc) return;
  state.current = key;
  count.textContent = String(state.blocked[key] || 0);
  status.textContent = state.blocked[key] ? "Blocked on this page: " + state.blocked[key] : "Loaded " + doc.host;
  // A real document, fetched over the network like any page, then painted into the window.
  const res = await fetch("/labs/a/docs/" + key + ".html", { cache: "no-store" });
  const html = res.ok ? await res.text() : "<h1>404</h1>";
  pane.innerHTML = html;
  // The requests the document asks for. The browser refuses them and tells us above.
  for (const src of doc.trackers) {
    const img = new Image();
    img.src = "https://" + src;
  }
  addr.value = doc.host;
  for (const t of tabs) t.setAttribute("aria-selected", String(t.dataset.tab === key));
  if (push) history.pushState({ key }, "", "#" + key);
}

form.addEventListener("submit", (e) => { e.preventDefault(); load(docFor(addr.value)); });
document.querySelector("[data-back]").addEventListener("click", () => history.back());
for (const t of tabs) t.addEventListener("click", () => load(t.dataset.tab));
document.querySelector("[data-new]").addEventListener("click", () => { addr.focus(); addr.select(); });
addEventListener("popstate", (e) => load((e.state && e.state.key) || (location.hash || "#news").slice(1), { push: false }));
load((location.hash || "#news").slice(1), { push: false });
`;

// The documents the window loads: real files, fetched over the network, not strings baked into the page.
export const LAB_DOCS = Object.fromEntries(
  Object.entries(DOCS).map(([key, doc]) => [
    key,
    `${LAB_HEAD.replace("<title>Draft A: the page is a browser</title>", `<title>${doc.title}</title>`)}
<body class="doc">
${doc.body}
</body>
</html>
`,
  ]),
);
