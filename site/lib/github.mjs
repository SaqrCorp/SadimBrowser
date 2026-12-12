// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Sadim's published releases, read from GitHub's releases API when the site is
// built (deploy-site.yml sets SITE_LIVE_DATA and hands over the job's
// read-only token). release.yml stages a draft per beta or release build
// (tag v153.9.0.1b2 or v153.9.0.1, scripts/sadim-version.py); once the owner
// publishes it, the next deploy offers its installers and lists it in the
// update log, with no edit here.
//
// What the update log says comes from the release's notes: the bullet lines
// under "## English" and "## العربية" (release.yml writes both headings into
// every draft). Nothing else in the body is shown, so the internal line above
// them stays internal. A release whose notes lack either language gets the
// line the site writes itself (COPY.autoSecurity).

import { compareVersions } from "./releases.mjs";

// v<esr>.<build>[b<n>]: a beta is a prerelease named with b<n>.
const TAG = /^v((\d+\.\d+\.\d+)\.(\d+))(?:b(\d+))?$/;
const DATE = /^\d{4}-\d{2}-\d{2}/;
const SHA256 = /^sha256:([0-9a-f]{64})$/;
const MAX_ITEMS = 8;
const MAX_ITEM_CHARS = 280;
const HEADINGS = { en: /^#{2,3}\s*English\s*$/i, ar: /^#{2,3}\s*العربية\s*$/ };

// Markdown to plain text for one line: links keep their words, emphasis and
// code marks go, HTML tags go. The page escapes whatever is left.
function plain(line) {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// { en: [lines], ar: [lines] } from a release body, or null unless both
// languages have at least one line.
export function parseNotes(body) {
  const notes = { en: [], ar: [] };
  let lang = null;
  for (const raw of String(body ?? "").replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (/^#/.test(line)) {
      lang = Object.keys(HEADINGS).find((l) => HEADINGS[l].test(line)) ?? null;
      continue;
    }
    const item = /^[-*+]\s+(.+)$/.exec(line);
    if (!lang || !item) continue;
    const text = plain(item[1]).slice(0, MAX_ITEM_CHARS);
    if (text && notes[lang].length < MAX_ITEMS) notes[lang].push(text);
  }
  return notes.en.length && notes.ar.length ? notes : null;
}

// One API release to what the site uses, or null when it is not a published
// beta or release build (drafts, the rolling dev build, the update files).
export function normalizeRelease(raw) {
  const match = TAG.exec(raw?.tag_name ?? "");
  if (!match || raw.draft || !DATE.test(raw.published_at ?? "")) return null;
  const [, core, esr, , beta] = match;
  return {
    version: raw.tag_name.slice(1),
    core,
    esr,
    channel: beta ? "beta" : "release",
    date: raw.published_at.slice(0, 10),
    url: typeof raw.html_url === "string" && raw.html_url.startsWith("https://github.com/") ? raw.html_url : null,
    notes: parseNotes(raw.body),
    assets: (raw.assets ?? [])
      .filter((a) => typeof a?.browser_download_url === "string" && a.browser_download_url.startsWith("https://github.com/"))
      .map((a) => ({
        name: a.name,
        url: a.browser_download_url,
        size: a.size,
        sha256: SHA256.exec(a.digest ?? "")?.[1] ?? null,
      })),
  };
}

// Published betas and releases, newest first.
export function publishedReleases(raws) {
  return raws
    .map(normalizeRelease)
    .filter(Boolean)
    .sort((a, b) => compareVersions(b.version, a.version));
}

// Every release of `repo` through the API, at most `pages` pages of 100. A
// failure stops the build, so a deploy never drops a published release.
export async function fetchReleases({ repo, token, fetchImpl = fetch, pages = 3 }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) throw new Error(`releases: no repository name (got "${repo}")`);
  const headers = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "sadim-site-build",
  };
  if (token) headers.authorization = `Bearer ${token}`;
  const all = [];
  for (let page = 1; page <= pages; page++) {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error(`releases: GitHub answered ${res.status} for ${repo}`);
    const batch = await res.json();
    if (!Array.isArray(batch)) throw new Error("releases: GitHub did not answer with a list");
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return publishedReleases(all);
}
