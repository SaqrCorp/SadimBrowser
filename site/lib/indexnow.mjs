// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// IndexNow (https://www.indexnow.org/documentation, read 2026-12-16): one
// POST tells the search engines that take part (Bing, Yandex, Naver, Seznam
// and others) which addresses changed, so they crawl them sooner. Google does
// not use IndexNow; it reads sitemap.xml and its <lastmod> (pages.mjs
// sitemap). Free, with no account and no secret: the key is public by design,
// and an engine checks a ping by fetching the key from the site, at
// /<key>.txt (written by build.mjs). deploy-site.yml pings after a deploy on
// main whose live check passed (site/scripts/indexnow.mjs), and a failed
// ping never fails the deploy.
import { SITE } from "./pages.mjs";

export const INDEXNOW_KEY = "bd1e59cac5fc9d93379232b6bc4c7e71";
export const INDEXNOW_KEY_FILE = `${INDEXNOW_KEY}.txt`;

// Each address in a sitemap.xml as pages.mjs writes it, with its <lastmod>
// ("" without one), as a Map.
export function sitemapDays(xml) {
  const days = new Map();
  for (const block of String(xml ?? "").split("</url>")) {
    const loc = /<loc>([^<]+)<\/loc>/.exec(block)?.[1];
    if (loc) days.set(loc.replaceAll("&amp;", "&"), /<lastmod>([^<]+)<\/lastmod>/.exec(block)?.[1] ?? "");
  }
  return days;
}

// The ping's JSON body for the sitemap this deploy built, or null when no
// address changed. Only addresses that are new, or whose <lastmod> differs
// from the sitemap served before the deploy (`before`), are sent: the
// engines ask for changed addresses only, and the site is rebuilt every day.
// Every address goes when the old sitemap could not be read (no address in
// it), as on the first ping.
export function indexNowBody(built, before = "") {
  const now = sitemapDays(built);
  const was = sitemapDays(before);
  const urlList = [...now].filter(([url, day]) => !was.size || was.get(url) !== day).map(([url]) => url);
  if (!urlList.length) return null;
  return { host: new URL(SITE).host, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY_FILE}`, urlList };
}
