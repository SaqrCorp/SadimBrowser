// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Cloudflare Worker entry point for sadimbrowser.sqr.workers.dev: crash
// summaries users choose to send (/crash/), and the 404 page for paths no
// static asset matches (every page of the website is a static asset). Updates
// are not here: Firefox's updater reads static files on GitHub Releases
// (patches/0030, docs/RELEASING-UPDATES.md).
import { crash } from "./crash.js";
import { site } from "./site.js";

export default {
  fetch(request, env = {}) {
    if (new URL(request.url).pathname.startsWith("/crash/")) return crash(request, env);
    return site(request, env);
  },
};
