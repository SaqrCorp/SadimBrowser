/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Saqr Tech's public addresses, contact and operator, read from server.json,
// the one place they are written (docs/LAUNCH-RUNBOOK.md). The page
// (site/), its Worker, the crawler Worker and the tools import them from here.
// Plain module, no packages.
//
// server.json keeps the workers.dev addresses in server, reportURL and site:
// the deploys check them and installed clients read them. canonical names a
// service's address on Saqr Tech's own domain; empty means the workers.dev
// address is the public one. With a canonical address set, links, canonical
// tags and emails name it, and lists, list files, the report form's posts and
// every token or API endpoint keep answering on the old host, with no
// redirect, because installed Sadim builds and Wasl call them there.
//
// The page's canonical address is answered by the forwarder (forwarder/), a
// Worker on the domain's account that passes every request to site. The page
// Worker serves the forwarder's request and calls canonicalRedirect only for a
// direct visit to a page on its workers.dev host (site/worker/moved.mjs), so
// nothing loops.

import SETTINGS from "../server.json" with { type: "json" };

export { SETTINGS };

/** Each service's public address: canonical when set, else today's workers.dev one. */
export function publicAddresses(settings = SETTINGS) {
  const canonical = settings.canonical ?? {};
  return Object.freeze({
    site: canonical.site || settings.site,
    server: canonical.server || settings.server,
    reportURL: canonical.reportURL || settings.reportURL,
  });
}

const PUBLIC = publicAddresses();

/** The SShield page, with a trailing slash. */
export const SITE = PUBLIC.site;
/** Where clients read the signed bundle, with a trailing slash. */
export const LIST_SERVER = PUBLIC.server;
/**
 * The manifest of the bundle that is live, as a link the reader can follow.
 * It names the server's own address and not canonical.server: the canonical
 * host has no DNS record yet, and a dead link under a figure is worse than a
 * working one on the Worker's host, because this link is the evidence for the
 * claim beside it. server.json's canonical.server is where it moves when the
 * record exists (docs/LAUNCH-RUNBOOK.md).
 */
export const LIVE_MANIFEST = new URL("manifest.json", SETTINGS.server).href;
/** The report form; a host is appended to it. */
export const REPORT_URL = PUBLIC.reportURL;
/** The crawler Worker's deploy address (workers.dev), for its token endpoints. */
export const CRAWLER_WORKER = new URL(SETTINGS.reportURL).origin;
/** Wasl's workers.dev address before the move, which keeps answering: a fallback. */
export const WASL_PREVIOUS = SETTINGS.previous.wasl;
/**
 * The Cloudflare zone of Saqr Tech's domain. Cloudflare adds CF-Worker: <zone>
 * to every subrequest of a Worker on it, and no Worker can set that header.
 */
export const ZONE = SETTINGS.zone;
/** Wasl, Saqr Tech's company site, Nour, Sadim and Saqr Icons, each with a trailing slash. */
export const WASL = SETTINGS.wasl;
export const COMPANY = SETTINGS.company;
export const NOUR = SETTINGS.nour;
export const SADIM = SETTINGS.sadim;
export const ICONS_SITE = SETTINGS.icons;
/** Saqr Tech Community, the forum and help centre, with a trailing slash. */
export const COMMUNITY = SETTINGS.community;
/** Saqr Tech's GitHub organisation, no trailing slash: the company's one sameAs (no social accounts). */
export const GITHUB_ORG = SETTINGS.github;
/**
 * The company's logo on its own site, as the company site's Organization node
 * names it, so every Saqr Tech site describes one company with one node.
 */
export const COMPANY_LOGO = Object.freeze({
  url: new URL(SETTINGS.companyLogo.path, COMPANY).href,
  width: SETTINGS.companyLogo.width,
  height: SETTINGS.companyLogo.height,
});
/** The company's Organization @id, shared by every Saqr Tech site. */
export const COMPANY_ORG_ID = new URL("#organization", COMPANY).href;
/** The IndexNow key of the page's canonical host; public by design. */
export const INDEXNOW_KEY = SETTINGS.indexNow.key;
/** The address people write to, and the one for security reports (SECURITY.md, security.txt). */
export const CONTACT = SETTINGS.contact;
export const SECURITY_CONTACT = SETTINGS.security;
/** Who runs the services, in English and Arabic: the trade name until the company is registered. */
export const OPERATOR = Object.freeze({ en: SETTINGS.operator.en, ar: SETTINGS.operator.ar });

/**
 * The canonical origin of a service ("site", "server" or "reportURL"), or ""
 * while it has none.
 */
export function canonicalOrigin(kind, settings = SETTINGS) {
  const address = settings.canonical?.[kind];
  return address ? new URL(address).origin : "";
}

/**
 * A 301 to the canonical host for a page asked for on another host, or null.
 * Only GET and HEAD, never a path in `keep` (endpoints that installed clients
 * or other services call), and never while the service has no canonical
 * address. Path and query are kept.
 *
 * `headers` are the calling page's own: a redirect stands in for that page, and
 * a Referrer-Policy on a redirect response governs the referrer of the request
 * that follows it (Fetch standard, "HTTP-redirect fetch"). A 301 that drops the
 * policy hands the next host a referrer the page itself promises not to send,
 * so the policy rides on the redirect too. Location and cache-control stay this
 * function's and cannot be replaced from outside.
 */
export function canonicalRedirect(request, kind, { keep = [], settings = SETTINGS, headers = {} } = {}) {
  const origin = canonicalOrigin(kind, settings);
  if (!origin || (request.method != "GET" && request.method != "HEAD")) return null;
  const url = new URL(request.url);
  if (url.origin == origin || keep.some(prefix => url.pathname.startsWith(prefix))) return null;
  return new Response(null, {
    status: 301,
    headers: { ...headers, location: `${origin}${url.pathname}${url.search}`, "cache-control": "public, max-age=3600" },
  });
}

/** The origin links should name: the canonical one when set, else the one asked for. */
export function linkOrigin(url, kind, settings = SETTINGS) {
  return canonicalOrigin(kind, settings) || new URL(url).origin;
}
