// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Cloudflare Worker entry point for sadim.saqrcorp.tech, and for
// sadimbrowser.sqr.workers.dev, which builds made before 2026-12-15 call
// (wrangler.toml workers_dev): crash summaries users choose to send
// (/crash/), the paid features waitlist (its form, confirm and leave links,
// and the signed API Wasl reads it through: src/waitlist.js), the website's
// pages, and the 404 page for paths no static asset matches. A page asked
// for on the old host moves to sadim.saqrcorp.tech first (src/moved.js);
// crash, waitlist and files never do. Updates are not here: Firefox's updater
// reads static files on GitHub Releases (patches/0030,
// docs/RELEASING-UPDATES.md).
import { crash } from "./crash.js";
import { withBaseline } from "./headers.js";
import { moved } from "./moved.js";
import { site } from "./site.js";
import { prune, tagged, waitlist } from "./waitlist.js";

// wrangler.toml runs this Worker first for every path but the static files,
// so a page can move; what it does not answer is the website's, as before.
async function page(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") return site(request, env);
  const asset = await env.ASSETS.fetch(request);
  // A page whose link names a channel carries that tag into its form
  // (src/waitlist.js tagged); every other page is handed on untouched.
  return asset.status === 404 ? site(request, env) : tagged(request, asset, env);
}

function route(request, env) {
  const path = new URL(request.url).pathname;
  if (path.startsWith("/crash/")) return crash(request, env);
  return waitlist(request, env) ?? moved(request, env) ?? page(request, env);
}

export default {
  // Every answer gets the security headers it does not set itself (headers.js).
  async fetch(request, env = {}) {
    return withBaseline(await route(request, env));
  },
  // The daily Cron Trigger in wrangler.toml: the waitlist's deletions.
  scheduled(controller, env, ctx) {
    ctx.waitUntil(prune(env, new Date(controller.scheduledTime)));
  },
};
