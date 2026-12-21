// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The bare site (/), every feature (/features/), the paid features waitlist (/waitlist/), the privacy
// policy (/privacy/), the update log (/update-log/, which Sadim opens once after an update with ?to= and
// ?from=, startup.homepage_override_url in settings/prefs.js) and a version's page (/update-log/<version>/,
// the update file's details address) pick a language and move on in the browser, so both are static assets: a
// static asset request does not count toward Workers Free's 100,000 requests
// a day, a Worker request does (docs/DEPLOYMENT.md, Request budget). Without
// script both pages are a link in each language.

export const LANGS = ["ar", "en"];
const DEFAULT_LANG = "en";
// A Sadim version: a notes file's 153.9.0-1, or release.yml's 153.9.0.1 and
// beta 153.9.0.1b2.
const RELEASE = /^\d+(\.\d+){1,3}(-\d+|b\d+)?$/;
// The version the reader updated from, %OLD_VERSION% in the address Sadim opens after an update: the Sadim
// version it ran before (153.9.0.1, or beta 153.9.0.1b2; patches/0032), or Firefox's platform version
// (153.9.0), which a build without that patch fills in.
const FROM = /^\d+(\.\d+){1,3}(b\d+)?$/;

// "ar", "ar-EG", "en-US" and the like to a site language, else null.
function siteLang(tag) {
  const primary = String(tag ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return LANGS.includes(primary) ? primary : null;
}

// The address decides the language, and nothing else (owner, app chat 2026-12-21 13:17 EET: the bare domain and
// /en are English in full, /ar is Arabic in full). ?lang= is how Sadim hands over its own interface language
// (patches/0032 fills it in the address it opens after an update); without it the answer is English, even for a
// browser set to Arabic, because the bare domain is the English site. No browser-language negotiation and no
// remembered choice: a reader who lands on English has one link to the Arabic page, the same one every route
// page carries.
export function pickLang(params) {
  return siteLang(params.get("lang")) ?? DEFAULT_LANG;
}

// Where /?…, /features/?…, /waitlist/?…, /privacy/?…, /update-log/?… and /update-log/<version>/?… go. `releases`
// lists the versions that have a page (for "release", the page's own
// version); an unknown `to` goes to the list of versions.
export function routeTarget(kind, search, releases) {
  const params = new URLSearchParams(search);
  const lang = pickLang(params);
  if (kind === "features" || kind === "waitlist" || kind === "privacy") return `/${lang}/${kind}/`;
  if (kind !== "update-log" && kind !== "release") return `/${lang}/`;
  const from = params.get("from") ?? "";
  const to = kind === "release" ? releases[0] ?? "" : params.get("to") ?? "";
  const query = FROM.test(from) ? `?from=${from}` : "";
  const page = RELEASE.test(to) && releases.includes(to) ? `${to}/` : "";
  return `/${lang}/update-log/${page}${query}`;
}

if (typeof document !== "undefined") {
  const root = document.documentElement;
  const releases = (root.dataset.releases ?? "").split(" ").filter(Boolean);
  // The fragment goes along, so the updater's /?lang=…#download lands on the download section.
  location.replace(routeTarget(root.dataset.route, location.search, releases) + location.hash);
}
