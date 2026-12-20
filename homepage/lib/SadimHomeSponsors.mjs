/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The home page's sponsors, as a signed document (owner, dev2, 2026-12-20).
 *
 * A dashboard publishes a document; the browser draws a strip from it only when the document's signature checks out
 * against the public key that ships in the build. Three rules, in this order, and each one fails closed:
 *
 * 1. Nothing identifying leaves the browser. The fetch is the same shape as the weather's: https only, credentials
 *    omitted, no referrer, a deadline and a size ceiling, cached in the profile, and never in a private or Tor window.
 *    Nothing about the reader is added to the address, and there is no identifier to add.
 * 2. Nothing unsigned is drawn. A document that is missing, stale, badly shaped or badly signed draws nothing at all
 *    and leaves the page's static look in place. It is never a partial strip and never a placeholder: a person cannot
 *    tell an unverified sponsor from a verified one, so an unverified one must not be there.
 * 3. A campaign is drawn only while it is live, and only the shape below is read: an id, a title, an https address, a
 *    start and an end, and the sponsor's name for the label. Anything else in the document is ignored, so a change to
 *    the dashboard's format cannot reach the page by accident.
 *
 * The key: the private half is a secret on whichever Worker publishes the document and never appears in any tree; the
 * public half ships here, in the build, because a public key is public by definition. The signature is ECDSA P-256
 * over the SHA-256 of the document's exact bytes, base64 in the document's `signature` field, so a byte changed
 * anywhere in it invalidates the whole thing.
 */

/** The most sponsors the strip shows, whatever the document says. */
export const SPONSOR_MAX = 3;

/** The word the strip puts under a sponsor, in the interface's language (owner: plain muted text, never gold). */
export const SPONSOR_LABEL = { en: "Sponsored", ar: "إعلان" };

/** A campaign's title is cut here; a longer one is a dashboard mistake, not something to draw. */
export const SPONSOR_TITLE_MAX = 80;

/**
 * Verifies a signed document.
 *
 * @param {string} text the document's exact bytes, as a string
 * @param {string} signature the signature, base64
 * @param {object} jwk the public key, as a JWK (P-256)
 * @returns {Promise<boolean>} true only when the signature is this key's over these bytes
 */
export async function verifySigned(text, signature, jwk) {
  if (typeof text !== "string" || !text || typeof signature !== "string" || !signature || !jwk) {
    return false;
  }
  try {
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const bytes = Uint8Array.from(atob(signature), character => character.charCodeAt(0));
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, bytes, new TextEncoder().encode(text));
  } catch {
    return false;
  }
}

/**
 * The campaigns a document holds, validated and capped. Never throws: a document that is not JSON, or is JSON of the
 * wrong shape, is an empty list, which draws nothing.
 */
export function sponsorsFrom(text) {
  let document;
  try {
    document = JSON.parse(String(text ?? ""));
  } catch {
    return [];
  }
  if (!document || typeof document !== "object" || !Array.isArray(document.campaigns)) {
    return [];
  }
  const campaigns = [];
  for (const entry of document.campaigns) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const url = typeof entry.url === "string" ? entry.url.trim() : "";
    if (!/^https:\/\//i.test(url)) {
      continue;
    }
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    if (!title || title.length > SPONSOR_TITLE_MAX) {
      continue;
    }
    campaigns.push({
      id: String(entry.id ?? "").slice(0, 64),
      title,
      url,
      starts: Number.isFinite(Number(entry.starts)) ? Number(entry.starts) : 0,
      ends: Number.isFinite(Number(entry.ends)) ? Number(entry.ends) : Number.MAX_SAFE_INTEGER,
      sponsor: typeof entry.sponsor === "string" ? entry.sponsor.slice(0, 60) : "",
    });
    if (campaigns.length >= SPONSOR_MAX) {
      break;
    }
  }
  return campaigns;
}

/** The campaigns live at `now`, in the document's order. */
export function liveSponsors(campaigns, now = Date.now()) {
  return (campaigns ?? []).filter(campaign => now >= campaign.starts && now <= campaign.ends);
}

/**
 * Everything the page needs from one fetch: the campaigns to draw, or an empty list. `signature` and `key` come from
 * the document and the build; when either is missing or the signature does not check out, the answer is empty.
 */
export async function sponsorsToDraw(text, signature, jwk, now = Date.now()) {
  if (!(await verifySigned(text, signature, jwk))) {
    return [];
  }
  return liveSponsors(sponsorsFrom(text), now);
}
