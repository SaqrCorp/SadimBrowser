/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The rules of Read later (SadimReadLater.sys.mjs) as plain functions of
 * plain values, so features/tests/readlater.test.mjs runs them under Node:
 * which pages can be saved, the reader view address a saved page opens at,
 * and what is kept of an article. Both the page's side
 * (SadimReadLaterChild.sys.mjs) and the browser's side use cleanArticle, so a
 * saved file holds only these fields, each within its limit, whichever side
 * wrote or read it.
 */

/** The reader view address of a page, as Firefox builds it (AboutReaderParent.sys.mjs). */
export const READER_PREFIX = "about:reader?url=";

/**
 * The most each field of an article may hold, in UTF-16 code units. A long
 * article is about 100,000 characters of HTML; content above the limit is
 * refused rather than cut, so a saved page is never half an article.
 */
export const LIMITS = Object.freeze({
  content: 2_000_000,
  title: 1000,
  byline: 500,
  excerpt: 2000,
  siteName: 200,
  publishedTime: 100,
});

/** The article fields Firefox's reader view reads (AboutReader._showContent and SadimDates), and only those. */
const TEXT_FIELDS = ["title", "byline", "excerpt", "siteName", "publishedTime"];
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,4}$/;

/**
 * The reader view address that opens a saved page.
 *
 * @param {string} url The page's own address.
 * @returns {string}
 */
export function readerURL(url) {
  return READER_PREFIX + encodeURIComponent(url);
}

/**
 * The page's own address inside a reader view address, or null for any other
 * address.
 *
 * @param {string} spec
 * @returns {string|null}
 */
export function originalURL(spec) {
  if (typeof spec != "string" || !spec.startsWith(READER_PREFIX)) {
    return null;
  }
  try {
    return decodeURIComponent(spec.slice(READER_PREFIX.length));
  } catch {
    return null;
  }
}

/**
 * The address to save for what a tab shows: a web page's own address, or the
 * page a reader view shows. Null when there is nothing to save (the new tab,
 * Sadim's own pages, files).
 *
 * @param {string} spec The tab's address.
 * @returns {string|null}
 */
export function pageToSave(spec) {
  let url = originalURL(spec) ?? spec;
  return typeof url == "string" && /^https?:\/\/[^/]/i.test(url) ? url : null;
}

/**
 * What is kept of an article from Firefox's reader parser (Readability): the
 * fields reader view shows, each clipped to its limit, a direction of "ltr"
 * or "rtl", a language tag, and the reading time. The address is the one the
 * caller passes, never one inside the article.
 *
 * @param {object} raw The parser's article, or a saved one.
 * @param {string} url The page's address.
 * @returns {{article: object}|{error: "none"|"too-long"}}
 */
export function cleanArticle(raw, url) {
  if (!raw || typeof raw != "object" || typeof raw.content != "string" || !raw.content.trim()) {
    return { error: "none" };
  }
  if (raw.content.length > LIMITS.content) {
    return { error: "too-long" };
  }
  let article = { url, content: raw.content };
  for (let field of TEXT_FIELDS) {
    if (typeof raw[field] == "string" && raw[field].trim()) {
      article[field] = raw[field].trim().slice(0, LIMITS[field]);
    }
  }
  article.title ??= url;
  if (raw.dir == "ltr" || raw.dir == "rtl") {
    article.dir = raw.dir;
  }
  for (let field of ["lang", "detectedLanguage"]) {
    if (typeof raw[field] == "string" && LANGUAGE.test(raw[field])) {
      article[field] = raw[field];
    }
  }
  for (let field of ["readingTimeMinsFast", "readingTimeMinsSlow", "length"]) {
    let value = raw[field];
    if (Number.isFinite(value) && value >= 0) {
      article[field] = Math.round(value);
    }
  }
  // Reader view prints both ends of the reading time; a missing one becomes the other.
  article.readingTimeMinsFast ??= article.readingTimeMinsSlow ?? 1;
  article.readingTimeMinsSlow ??= article.readingTimeMinsFast;
  return { article };
}

/**
 * The name of a saved page's file: the SHA-256 of its address in hex, so the
 * same page saved twice is one file, and a file name says nothing about the
 * page.
 *
 * @param {string} hexDigest
 * @returns {string}
 */
export function fileName(hexDigest) {
  if (!/^[0-9a-f]{64}$/.test(hexDigest)) {
    throw new Error("Read later: not a SHA-256 digest");
  }
  return `${hexDigest}.json`;
}
