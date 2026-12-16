// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The move from sadimbrowser.sqr.workers.dev to sadim.saqrcorp.tech (owner,
// 2026-12-16; docs/LAUNCH-RUNBOOK.md, section 6). A page asked for on the old
// host answers 301 to the same path and query on CANONICAL_ORIGIN
// (wrangler.toml [vars]); an empty CANONICAL_ORIGIN moves nothing, which is
// the rollback. Only the old host moves, so a request on sadim.saqrcorp.tech
// never does and nothing can loop.
//
// What installed builds and other services call keeps answering on the old
// host exactly as before, on any method:
//   /crash/            crash summaries (builds made before 2026-12-15 post
//                      to /crash/submit here; a redirected POST is not resent)
//   /waitlist/join, /waitlist/confirm, /waitlist/leave
//                      the form, and the links in emails already sent
//   /waitlist/api/     the signed API Wasl's waitlist hub calls
//   /.well-known/      security.txt
//   /assets/           the files the pages load
//   any file           a last segment with a dot: robots.txt, sitemap.xml,
//                      the icons, the manifests
// and every method but GET and HEAD. Update checks and downloads never reach
// this Worker: they are static files on GitHub Releases.
export const FORMER_HOST = "sadimbrowser.sqr.workers.dev";

// An hour: a move that turns out wrong is undone for every browser within it.
export const MOVED_CACHE = "public, max-age=3600";

const KEEP = ["/crash/", "/waitlist/join", "/waitlist/confirm", "/waitlist/leave", "/waitlist/api/", "/.well-known/", "/assets/"];

// The path itself, or under it when the entry ends with a slash.
const kept = (path) => KEEP.some((entry) => path === entry || (entry.endsWith("/") && path.startsWith(entry)));

const isFile = (path) => path.slice(path.lastIndexOf("/") + 1).includes(".");

// The https origin in CANONICAL_ORIGIN, or "" when it is empty or not one.
function canonicalOf(value) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
}

// The 301 for a page on the old host, or null to answer the request here.
export function moved(request, env = {}) {
  const target = canonicalOf(env.CANONICAL_ORIGIN);
  const url = new URL(request.url);
  if (!target || url.hostname !== FORMER_HOST || url.origin === target) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (isFile(url.pathname) || kept(url.pathname)) return null;
  return new Response(null, {
    status: 301,
    headers: { location: `${target}${url.pathname}${url.search}`, "cache-control": MOVED_CACHE },
  });
}
