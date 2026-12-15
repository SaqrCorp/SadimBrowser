// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Cloudflare Worker entry point for sadim.saqrcorp.tech, and for
// sadimbrowser.sqr.workers.dev, which builds made before 2026-12-15 call and
// which answers the same (wrangler.toml workers_dev): crash
// summaries users choose to send (/crash/), the paid features waitlist (its
// form, confirm and leave links, and the signed API Wasl reads it through:
// src/waitlist.js), and the 404
// page for paths no static asset matches (every page of the website is a
// static asset). Updates are not here: Firefox's updater reads static files
// on GitHub Releases (patches/0030, docs/RELEASING-UPDATES.md).
import { crash } from "./crash.js";
import { withBaseline } from "./headers.js";
import { site } from "./site.js";
import { prune, waitlist } from "./waitlist.js";

function route(request, env) {
  const path = new URL(request.url).pathname;
  if (path.startsWith("/crash/")) return crash(request, env);
  return waitlist(request, env) ?? site(request, env);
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
