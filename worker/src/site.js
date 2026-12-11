// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every page of the website is a static asset (site/), including the bare
// site and the page Sadim opens after an update, which pick a language in the
// browser (site/assets/route.js). Static asset requests do not count toward
// Workers Free's daily request limit; a Worker request does. So the Worker
// runs for the website only when no asset matches the path, and answers with
// the 404 page.

// site/dist/404.html; static assets serve it at /404 (html_handling
// "auto-trailing-slash" redirects /404.html there).
// The site's _headers rules cover only responses served straight from the
// assets, so the Worker sets them on the 404 page it returns.
const PAGE_HEADERS = {
  "content-security-policy": "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  // A missing page stays missing; let browsers and Cloudflare keep the answer.
  "cache-control": "public, max-age=3600",
};

export async function site(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed\n", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const page = await env.ASSETS.fetch(new Request(new URL("/404", request.url)));
  const headers = new Headers(page.headers);
  for (const [name, value] of Object.entries(PAGE_HEADERS)) headers.set(name, value);
  return new Response(request.method === "HEAD" ? null : page.body, { status: 404, headers });
}
