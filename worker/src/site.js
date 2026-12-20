// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every page of the website is a static asset (site/), including the bare
// site and the page Sadim opens after an update, which pick a language in the
// browser (site/assets/route.js). The Worker runs first for the pages so one
// asked for on the old host can move (src/moved.js), passes the rest to the
// assets (src/index.js), and answers with the 404 page when no asset matches.
// Static files (wrangler.toml's run_worker_first exclusions) never run it, so
// they do not count toward Workers Free's daily request limit.

// site/dist/<lang>/404.html, one per language; static assets serve them at
// /ar/404 and /en/404 (html_handling "auto-trailing-slash" drops the .html).
const LANGS = ["ar", "en"];
// As site/assets/route.js: English when nothing else decides.
const DEFAULT_LANG = "en";
// The site's _headers rules cover only responses served straight from the
// assets, so the Worker sets them on the 404 page it returns.
const PAGE_HEADERS = {
  // No script at all: the page is markup and styles, and a policy that does not
  // say so leaves script-src to default-src, which the audit (SAD-8) would not
  // count as a decision.
  "content-security-policy": "default-src 'none'; script-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  // A missing page stays missing; let browsers and Cloudflare keep the answer.
  "cache-control": "public, max-age=3600",
  // A path with no language gets the page the browser's languages pick.
  vary: "Accept-Language",
};

// The language of the missing page: the path's own (/ar/..., /en/..., the
// language the reader is reading the site in), else the first of Arabic and
// English in the browser's languages by weight, else English. Never both.
export function pageLang(request) {
  const first = new URL(request.url).pathname.split("/")[1];
  if (LANGS.includes(first)) return first;
  const asked = (request.headers.get("accept-language") ?? "")
    .split(",")
    .map((part, order) => {
      const [tag = "", ...params] = part.trim().toLowerCase().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q === undefined ? 1 : Number(q.slice(2));
      return { lang: tag.split(/[-_]/)[0], weight: Number.isFinite(weight) ? weight : 0, order };
    })
    .filter((a) => a.weight > 0 && LANGS.includes(a.lang))
    .sort((a, b) => b.weight - a.weight || a.order - b.order);
  return asked[0]?.lang ?? DEFAULT_LANG;
}

export async function site(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed\n", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const page = await env.ASSETS.fetch(new Request(new URL(`/${pageLang(request)}/404`, request.url)));
  const headers = new Headers(page.headers);
  for (const [name, value] of Object.entries(PAGE_HEADERS)) headers.set(name, value);
  return new Response(request.method === "HEAD" ? null : page.body, { status: 404, headers });
}
