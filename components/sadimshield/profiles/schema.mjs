/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// What a SShield profile can set, for the five surfaces SShield protects
// (docs/PROFILES.md): websites, apps, systems, accounts and services. This
// file is the catalogue: every key, its type, the three levels' values, and
// where the idea comes from. profiles/index.mjs validates, resolves and
// digests a profile; a settings screen draws this catalogue.
//
// A setting's value at a level is what a profile gets when it names only the
// level. Standard is what a product ships with, so a screen can say what a
// person changed. Every source is one a reader can check; docs/PROFILES.md
// repeats them beside the settings.

export const PROFILE_FORMAT = 1;

/** The levels a surface's settings can be taken at, weakest first. */
export const LEVELS = Object.freeze(["standard", "strict", "locked"]);

/**
 * The five surfaces, in the order a screen shows them: the page in front of a
 * person, the apps beside it, the machine under them, the account they sign
 * in to, and the service they run.
 */
export const SURFACES = Object.freeze({
  websites: Object.freeze({
    title: "Websites",
    covers: "Every page a browser opens: ads, trackers, cookie notices, fingerprinting, tracking parameters, phishing warnings.",
  }),
  apps: Object.freeze({
    title: "Apps",
    covers: "Programs on the device: what each one may reach, telemetry, ads inside apps, local network discovery.",
  }),
  systems: Object.freeze({
    title: "Systems",
    covers: "The operating system: telemetry, the advertising id, crash reports, name resolution, inbound connections.",
  }),
  accounts: Object.freeze({
    title: "Accounts",
    covers: "Sign-in on any service: password floor, second factors, breach checks, failed attempts, sessions, recovery.",
  }),
  services: Object.freeze({
    title: "Services",
    covers: "A website, API or Worker you run: headers, body caps, rate limits, proof of work, dangerous links, crawler rules.",
  }),
});

const setting = (surface, key, group, type, values, note, sources) =>
  Object.freeze({
    surface,
    key,
    group,
    type,
    standard: values.standard,
    strict: values.strict ?? values.standard,
    locked: values.locked ?? values.strict ?? values.standard,
    note,
    sources: Object.freeze(sources),
  });

const bool = (surface, key, group, standard, note, sources, strict = standard, locked = strict) =>
  setting(surface, key, group, "boolean", { standard, strict, locked }, note, sources);

const choice = (surface, key, group, choices, standard, note, sources, strict = standard, locked = strict) =>
  Object.freeze({
    ...setting(surface, key, group, "choice", { standard, strict, locked }, note, sources),
    choices: Object.freeze(choices),
  });

const number = (surface, key, group, min, max, standard, note, sources, strict = standard, locked = strict, unit) =>
  Object.freeze({
    ...setting(surface, key, group, "number", { standard, strict, locked }, note, sources),
    min,
    max,
    ...(unit === undefined ? {} : { unit }),
  });

const list = (surface, key, group, item, standard, note, sources, strict = standard, locked = strict) =>
  Object.freeze({
    ...setting(surface, key, group, "list", { standard, strict, locked }, note, sources),
    item,
  });

/** The website settings: what a page may load and what it may ask. */
const WEBSITES = [
  bool("websites", "blockAds", "content", true,
    "Compile the ads lists and stop the requests they name, first- and third-party.",
    ["uBlock Origin, dashboard and per-site switches"]),
  bool("websites", "blockTrackers", "content", true,
    "Compile the trackers lists.",
    ["docs/SHIELD.md section 4.2"]),
  bool("websites", "blockHarmful", "content", true,
    "Compile the harmful lists, badware risks and resource abuse.",
    ["docs/SHIELD.md section 4.2"]),
  bool("websites", "hideCookieNotices", "content", false,
    "Hide cookie notices and consent bars with the annoyances lists.",
    ["uBlock Origin, uAssets cookie notices"], true, true),
  bool("websites", "hideOtherAnnoyances", "content", false,
    "Hide newsletter boxes, chat widgets and pop-ups from the annoyances lists.",
    ["uBlock Origin, uAssets annoyances"], true, true),
  bool("websites", "warnDangerousSites", "danger", true,
    "Check each page load against the signed phishing lists and show the warning instead.",
    ["docs/SHIELD.md section 12"]),
  number("websites", "newDomainDays", "danger", 0, 365, 0,
    "Also warn when a page's name is younger than this many days; 0 is off. A new name is a phishing tell.",
    ["APWG phishing activity trend reports"], 30, 90, "days"),
  choice("websites", "cookies", "privacy", ["keep", "partition", "block"], "partition",
    "Third-party cookies: kept, held to the site that set them, or refused.",
    ["Brave, partitioning", "AdGuard, delete third-party cookies"], "block", "block"),
  number("websites", "cookieLifetimeMinutes", "privacy", 0, 525_600, 0,
    "Delete cookies this many minutes after they are set; 0 keeps the site's own lifetime. The third-party set is cut first.",
    ["AdGuard, delete third-party cookies"], 1440, 60, "minutes"),
  choice("websites", "fingerprinting", "privacy", ["off", "standard", "strict"], "standard",
    "Make the browser's fingerprint less distinct: canvas, fonts, screen and audio answers.",
    ["Brave, fingerprinting protection"], "standard", "strict"),
  bool("websites", "removeTrackingParameters", "privacy", true,
    "Strip click and campaign identifiers from addresses before they load, from SShield's own list and the lists' own rules.",
    ["docs/SHIELD.md section 4.2"]),
  choice("websites", "referrer", "privacy", ["full", "origin", "none"], "origin",
    "What a request tells the next site about where the person came from.",
    ["Brave, referrer policy improvements", "AdGuard, hide Referer from third parties"], "none", "none"),
  bool("websites", "hideUserAgent", "privacy", false,
    "Send a plain user agent instead of the build's own string.",
    ["AdGuard, hide User-Agent"], false, true),
  bool("websites", "blockWebRTC", "privacy", false,
    "Stop WebRTC from telling a page the local address behind a VPN or proxy.",
    ["AdGuard, block WebRTC"], false, true),
  bool("websites", "blockPushApi", "privacy", false,
    "Refuse push subscriptions from pages.",
    ["AdGuard, block Push API"], true, true),
  bool("websites", "blockLocation", "privacy", false,
    "Refuse the location request without asking.",
    ["AdGuard, block Location API"], false, true),
  bool("websites", "blockClipboardRead", "privacy", true,
    "Never let a page read the clipboard without a click.",
    ["AdGuard, browser API"]),
  bool("websites", "scriptlets", "fixes", true,
    "Run the lists' small fix-up scripts, so a page that waits for a blocked script keeps working.",
    ["docs/SHIELD.md section 1"]),
  bool("websites", "cnameUncloaking", "hardening", false,
    "Follow a first-party name that is a CNAME to a tracker and block what it reaches.",
    ["uBlock Origin, CNAME uncloaking"], true, true),
  number("websites", "largeMediaBytes", "hardening", 0, 104_857_600, 0,
    "Refuse a single media element larger than this; 0 is off. Saves bandwidth on a metered connection.",
    ["uBlock Origin, no large media elements"], 0, 0, "bytes"),
  bool("websites", "blockMixedContent", "hardening", true,
    "Refuse an http request from an https page, whatever the page asks.",
    ["W3C, mixed content"]),
  bool("websites", "blockNotifications", "hardening", false,
    "Answer the notification prompt with no, so a page cannot ask again this session.",
    ["AdGuard, block Push API"], true, true),
  bool("websites", "blockThirdPartyAuthorization", "hardening", false,
    "Drop an Authorization header a page sends to another site, which can be used to track.",
    ["AdGuard, block third-party Authorization header"], false, true),
];

/** The app settings: one policy per program, then what the agent does around it. */
const APPS = [
  choice("apps", "defaultPolicy", "policy", ["allow", "block", "ask"], "allow",
    "What an app that no rule names may do.",
    ["OpenSnitch, interactive outbound filtering", "Portmaster, global and per-app settings"], "ask", "ask"),
  bool("apps", "blockTelemetry", "content", true,
    "Block the analytics and crash endpoints the lists' app rules name.",
    ["AdGuard, Windows telemetry"], true, true),
  bool("apps", "blockInAppAds", "content", true,
    "Block ad requests made by an app's own web view.",
    ["AdGuard for Android and Windows"]),
  bool("apps", "blockStoreTracking", "content", true,
    "Block the store's own analytics calls.",
    ["AdGuard, turn off Advertising ID"]),
  bool("apps", "allowLocalNetwork", "network", false,
    "Let apps reach devices on the local network: printers, speakers, casting.",
    ["OpenSnitch, system rules"], false, false),
  bool("apps", "blockBackgroundConnections", "network", false,
    "Refuse connections from an app that is not in front.",
    ["Portmaster, full control: block anything"], false, true),
  bool("apps", "promptOnNewApp", "network", true,
    "Ask the first time a program that has no rule opens a connection.",
    ["OpenSnitch, interactive outbound filtering"], true, true),
  bool("apps", "killSwitch", "network", false,
    "When the agent stops, refuse every connection rather than let them through.",
    ["Portmaster, full control: block anything"], false, true),
  bool("apps", "blockUnknownPublishers", "hardening", false,
    "Refuse an app whose signature cannot be checked.",
    ["OpenSnitch, rules per process"], false, true),
  bool("apps", "logConnections", "records", true,
    "Keep a line per connection for the log, with the app, the host and the time.",
    ["OpenSnitch, SIEM integration", "Portmaster, monitor all network activity"]),
  number("apps", "logRetentionDays", "records", 0, 365, 30,
    "How long those lines are kept; 0 keeps none.",
    ["OpenSnitch, SIEM integration"], 14, 7, "days"),
  list("apps", "rules", "policy", "appRule", [],
    "One rule per program, written app-id:allow, app-id:block or app-id:ask. A rule here beats the default policy.",
    ["OpenSnitch, rules per process", "Portmaster, per-app settings"]),
];

/** The system settings: the operating system's own reporting and its network. */
const SYSTEMS = [
  bool("systems", "blockTelemetry", "reporting", true,
    "Block the operating system's usage and diagnostic endpoints.",
    ["AdGuard, disable Windows telemetry"], true, true),
  bool("systems", "blockAdvertisingId", "reporting", true,
    "Turn off the advertising identifier apps read.",
    ["AdGuard, turn off Advertising ID"], true, true),
  bool("systems", "blockCrashReports", "reporting", true,
    "Refuse automatic crash dumps and sample uploads.",
    ["AdGuard, disable automatic reporting by Microsoft Defender"], true, true),
  bool("systems", "blockUpdateTelemetry", "reporting", false,
    "Keep updates, drop the reporting that goes with them.",
    ["AdGuard, disable WAP Push message routing service"], true, true),
  bool("systems", "blockScreenRecall", "reporting", false,
    "Refuse the features that keep screenshots of the desktop for later search.",
    ["AdGuard, disable Windows Recall"], true, true),
  bool("systems", "blockInboundByDefault", "network", true,
    "Refuse inbound connections that no rule allows.",
    ["OpenSnitch, configure system firewall"], true, true),
  bool("systems", "allowLocalNetwork", "network", true,
    "Let this machine be found by devices on its own network.",
    ["OpenSnitch, system rules"], false, false),
  choice("systems", "dns", "network", ["off", "opportunistic", "required"], "opportunistic",
    "How names are resolved: by the network, by an encrypted resolver when one answers, or only by an encrypted resolver.",
    ["Portmaster, secure DNS over DoH and DoT"], "required", "required"),
  bool("systems", "dnssecRequired", "network", false,
    "Refuse an answer that fails its DNSSEC check.",
    ["Portmaster, secure DNS"], true, true),
  bool("systems", "hostsBaseline", "hardening", true,
    "Keep the local block list for names no app should reach.",
    ["OpenSnitch, block ads, trackers or malware domains system wide"]),
  number("systems", "logRetentionDays", "records", 0, 365, 30,
    "How long the system's own connection records are kept; 0 keeps none.",
    ["OpenSnitch, SIEM integration"], 14, 7, "days"),
];

/** The account settings: the rules accounts/password.mjs and attempts.mjs run. */
const ACCOUNTS = [
  number("accounts", "minPasswordLength", "passwords", 8, 128, 15,
    "The shortest password accepted when it is the only factor; 8 where a second factor is required.",
    ["NIST SP 800-63B-4 section 3.1.1.2", "docs/ACCOUNTS.md"], 20, 20, "characters"),
  number("accounts", "maxPasswordLength", "passwords", 64, 1024, 128,
    "The longest accepted, never below 64 (NIST).",
    ["NIST SP 800-63B-4 section 3.1.1.2"]),
  bool("accounts", "breachCheck", "passwords", true,
    "Ask Pwned Passwords whether a new password is in a breach, k-anonymised and padded.",
    ["docs/ACCOUNTS.md, breached passwords"]),
  bool("accounts", "blockBreachedPasswords", "passwords", true,
    "Refuse a password the breach check names. Off, the check only tells the person.",
    ["NIST SP 800-63B-4 section 3.1.1.2"], true, true),
  bool("accounts", "requireSecondFactor", "factors", true,
    "Require a second factor before the account is usable.",
    ["NIST SP 800-63B-4 section 3.1.3"]),
  bool("accounts", "allowPasskeys", "factors", true,
    "Offer a passkey beside the password.",
    ["docs/ACCOUNTS.md, passkeys"]),
  bool("accounts", "passkeysOnly", "factors", false,
    "Sign-in is a passkey and nothing else, the way advanced protection is offered.",
    ["Google Advanced Protection"], false, true),
  number("accounts", "freeAttempts", "attempts", 5, 100, 20,
    "Failed attempts from anywhere before a wait starts.",
    ["docs/ACCOUNTS.md, backoff", "Microsoft smart lockout"], 10, 5),
  number("accounts", "unlockAfter", "attempts", 10, 100, 100,
    "Consecutive failures before the account needs an emailed unlock; NIST's ceiling is 100.",
    ["NIST SP 800-63B-4 section 3.2.2"], 50, 20),
  number("accounts", "backoffBaseSeconds", "attempts", 5, 600, 30,
    "The wait after the last free attempt; it doubles up to the cap.",
    ["docs/ACCOUNTS.md, backoff"], 60, 120, "seconds"),
  bool("accounts", "stepUpOnNewDevice", "sessions", true,
    "Ask for a mailed code when a right password arrives from a new device with a risk signal.",
    ["docs/ROADMAP.md, sign-in step-up"]),
  bool("accounts", "notifyNewDevice", "sessions", true,
    "Tell the account's owner when a new device signs in.",
    ["Google, security alerts"], true, true),
  number("accounts", "sessionMinutes", "sessions", 15, 43_200, 720,
    "How long a session lasts before it must be proven again.",
    ["OWASP ASVS 5.0, session timeout"], 240, 60, "minutes"),
  number("accounts", "recoveryDelayHours", "recovery", 0, 168, 0,
    "A cooling-off wait before a new factor or a recovery address takes full effect.",
    ["docs/ROADMAP.md, cooling-off delays"], 24, 48, "hours"),
  number("accounts", "knownDeviceDays", "recovery", 0, 365, 30,
    "How long a device counts as known, so a stranger never locks the owner out.",
    ["Microsoft smart lockout", "docs/ACCOUNTS.md"], 14, 7, "days"),
  bool("accounts", "emailUnlock", "recovery", true,
    "At the failure ceiling, unlock with an emailed link or code rather than a timed lock.",
    ["NIST SP 800-63B-4 section 3.2.2"]),
];

/** The service settings: what edge/ runs in front of a Worker or API. */
const SERVICES = [
  bool("services", "securityHeaders", "headers", true,
    "Send the baseline headers: HSTS, nosniff, no-referrer, a permissions policy.",
    ["edge/README.md", "SaqrCorp/SShield-Extended's docs/SECURITY-BASELINE.md"]),
  choice("services", "csp", "headers", ["strict", "off"], "strict",
    "Send a Content-Security-Policy: own scripts, styles, fonts and images, no framing.",
    ["edge/headers.mjs", "OWASP CSP cheat sheet"]),
  list("services", "methods", "requests", "httpMethod", ["GET", "HEAD", "POST"],
    "The methods the service answers; everything else is 405 with an Allow header.",
    ["edge/guard.mjs"], ["GET", "HEAD"], ["GET", "HEAD"]),
  number("services", "maxBodyBytes", "requests", 1024, 10_485_760, 65_536,
    "The largest request body accepted.",
    ["edge/guard.mjs"], 16_384, 4096, "bytes"),
  bool("services", "secretPaths", "requests", true,
    "Answer 404 to dot files, backup copies and named secrets files, with escapes and dot segments read through.",
    ["edge/guard.mjs"], true, true),
  number("services", "rateLimitPerMinute", "requests", 0, 6000, 300,
    "Requests a minute from one address before 429; 0 turns the limit off.",
    ["edge/guard.mjs", "docs/ROADMAP.md, exact limits"], 120, 30, "requests"),
  bool("services", "exactLimits", "requests", false,
    "Count in Durable Objects where a limit must be exact: sign-in, sign-up, codes.",
    ["docs/ROADMAP.md, exact limits"], true, true),
  bool("services", "requireTurnstile", "forms", false,
    "Ask Cloudflare Turnstile before a form is accepted; a failure is a refusal.",
    ["crawler-worker/src/report.mjs"], true, true),
  bool("services", "proofOfWork", "forms", false,
    "Ask for a small proof of work before a form or API call a script would hammer.",
    ["docs/ROADMAP.md, proof of work"], false, true),
  bool("services", "honeypots", "forms", false,
    "Offer a field no person fills and paths only a crawler follows; a hit blocks the address for a while.",
    ["docs/ROADMAP.md, honeypots and trap paths"], true, true),
  bool("services", "dangerousLinks", "content", true,
    "Refuse to pass on a link to a phishing page on the signed lists.",
    ["edge/danger.mjs"]),
  choice("services", "aiCrawlers", "crawlers", ["allow", "limit", "block"], "allow",
    "What a known AI crawler, by user agent and verified address range, may do.",
    ["docs/ROADMAP.md, AI crawler rules"], "limit", "block"),
  number("services", "logRetentionDays", "records", 0, 365, 14,
    "How long a request's line is kept, without the address.",
    ["SaqrCorp/SShield-Extended's docs/SECURITY-BASELINE.md"], 7, 3, "days"),
  number("services", "hstsMaxAgeDays", "headers", 0, 730, 365,
    "The Strict-Transport-Security lifetime; 0 sends none.",
    ["edge/headers.mjs", "hstspreload.org"], 365, 730, "days"),
];

/** Every setting, by surface, in the order a screen shows it. */
export const SETTINGS = Object.freeze({
  websites: Object.freeze(WEBSITES),
  apps: Object.freeze(APPS),
  systems: Object.freeze(SYSTEMS),
  accounts: Object.freeze(ACCOUNTS),
  services: Object.freeze(SERVICES),
});

/** Every setting, flat, for lookup by key. */
export const ALL_SETTINGS = Object.freeze(Object.values(SETTINGS).flat());

/** The shape of one app rule: an id, a colon, one of three policies. */
export const APP_RULE = /^[a-z0-9][a-z0-9._+-]{0,63}:(allow|block|ask)$/;

/** The methods a service setting may name. */
export const HTTP_METHODS = Object.freeze(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

/** How a list setting's items are checked, by the name in `item`. */
export const ITEM_PATTERNS = Object.freeze({
  appRule: APP_RULE,
  httpMethod: /^[A-Z]{3,7}$/,
});

/** A copy of a setting's value, so a caller cannot change the catalogue through a profile. */
const copy = value => (Array.isArray(value) ? [...value] : value);

/** The value of every setting at a level, for one surface. */
export function presetFor(surface, level = "standard") {
  const settings = SETTINGS[surface];
  if (!settings) {
    throw new Error(`unknown surface ${JSON.stringify(surface)}`);
  }
  if (!LEVELS.includes(level)) {
    throw new Error(`unknown level ${JSON.stringify(level)}`);
  }
  return Object.fromEntries(settings.map(s => [s.key, copy(s[level])]));
}
