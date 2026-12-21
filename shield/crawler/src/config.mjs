/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Every number the crawler decides with, in one place (SaqrCorp/SShield-Extended's docs/DETECTION.md
// section 9). Nothing here is learned from data: each value is a starting
// point, chosen so that a bug or a surprise leans towards "clean".

export const CRAWLER_VERSION = "0.1.0";

/** The honest name the crawler gives itself in the cloaking comparison. */
export const BOT_USER_AGENT = `Mozilla/5.0 (compatible; SShieldBot/${CRAWLER_VERSION}; +https://github.com/SaqrCorp/SShield-Extended)`;

/** What one site visit may use. A visit stops at the first limit it reaches. */
export const LIMITS = Object.freeze({
  navigationMs: 20_000,
  settleMs: 3_000,
  probeMs: 1_500,
  siteBudgetMs: 60_000,
  // After a site's budget, how long the runner still waits for response bodies being read.
  drainMs: 3_000,
  maxRequests: 300,
  maxScripts: 60,
  maxScriptChars: 400_000,
  maxTextChars: 20_000,
  maxImages: 60,
  maxPostDataChars: 2_000,
  maxDownloadBytes: 25 * 1024 * 1024,
  maxRedirects: 10,
  maxClicks: 2,
  // A run visits at most this many sites; the workflow input cannot raise it.
  batchDefault: 20,
  batchMax: 100,
});

/**
 * What one visit may use in the Cloudflare Worker's browser (runner.mjs,
 * SaqrCorp/SShield-Extended's docs/DETECTION.md section 10.4): the same limits as above, with
 * shorter times, because a free account has 10 browser minutes a day.
 */
export const RUNNER = Object.freeze({
  ...LIMITS,
  navigationMs: 12_000,
  settleMs: 1_500,
  probeMs: 1_200,
  siteBudgetMs: 25_000,
  maxRequests: 200,
  maxScriptChars: 200_000,
});

/** How scores turn into a verdict (verdict.mjs). */
export const SCORING = Object.freeze({
  malicious: 80,
  suspicious: 35,
  // A malicious verdict needs this many different signals, or one decisive one.
  minSignals: 2,
  // Signals of this kind can raise "suspicious" but never "malicious".
  privacyCap: 30,
  // Lookalike distance: a label this short is compared exactly, never by distance.
  minDistanceLength: 5,
  longDistanceLength: 9,
});

/** The life of a list entry (store.mjs). */
export const LIFECYCLE = Object.freeze({
  // A malicious verdict waits this long for its second, independent check.
  pendingDays: 3,
  // The second check must come from another run, at least this long after the first.
  minGapMinutes: 30,
  // A confirmed entry expires unless a later run confirms it again.
  ttlDays: 14,
  // A report that a site is not dangerous removes it for this long.
  clearedDays: 7,
  // An entry cleared this many times is left to a person (never listed automatically).
  humanReviewAfterClears: 2,
  // Hard cap on the published list, newest confirmations first.
  maxListed: 20_000,
});

/** Features of script text (obfuscation.mjs). */
export const OBFUSCATION = Object.freeze({
  // Shannon entropy, in bits per character, of a long string literal or blob.
  // English text is near 4.1, base64 near 5.9, hex near 4.0: a long blob above
  // this is encoded data, not prose.
  blobEntropy: 5.2,
  blobMinChars: 800,
  hexIdentifiers: 25,
  packerSignature: /eval\(function\(p,a,c,k,e,[dr]\)/,
  maxLineChars: 20_000,
});

/** CT discovery (ct.mjs). */
export const CT = Object.freeze({
  // Logs answer 32 to 1024 entries per request (SaqrCorp/SShield-Extended's docs/DETECTION.md section 6.1).
  entriesPerLog: 2_000,
  logsPerRun: 3,
  requestTimeoutMs: 15_000,
  // The Worker's feed job runs on GitHub, where reading is cheap: more logs, more
  // entries, each log stopped after its time share.
  feedLogsPerRun: 6,
  feedEntriesPerLog: 20_000,
  feedMsPerLog: 40_000,
  // A log that answers 429 is left alone this long (or as long as its Retry-After says, if longer).
  rateLimitedMs: 3 * 3_600_000,
  crtShPerBrandTimeoutMs: 20_000,
  // A candidate must look at least this much like a brand to be crawled.
  minLookalikeScore: 25,
});

/** Tracker and fingerprinting density (signals.mjs): privacy, never malicious. */
export const PRIVACY = Object.freeze({
  elevatedTrackers: 15,
  heavyTrackers: 30,
});
