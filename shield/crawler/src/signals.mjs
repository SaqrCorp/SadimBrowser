/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The detection signals (SaqrCorp/SShield-Extended's docs/DETECTION.md section 5). Each takes a
// capture (browser.mjs) and returns null or
//
//   { id, strength, score, blocking, evidence: string[] }
//
// strength: "decisive" (enough alone), "strong", "medium" or "weak".
// blocking: false for privacy signals, which can raise "suspicious" and never
// "malicious". Pure functions: no network, no clock, no browser.

import { PRIVACY, SCORING } from "./config.mjs";
import { bestLookalike, hostOf, isIp, registrableDomain } from "./domain.mjs";
import { analyzeScript } from "./obfuscation.mjs";

// A copied Windows command: Microsoft's ClickFix list (2025-08-21) and its
// hunting query (forfiles), finger piped into cmd (BleepingComputer,
// 2025-11-15; CrashFix renames finger.exe, Microsoft 2026-02-05) and a DNS
// answer piped on (nslookup, 2026-02-15).
const COMMAND_WINDOWS =
  /\b(powershell|pwsh|mshta|rundll32|regsvr32|certutil|bitsadmin|msiexec|wscript|cscript|forfiles|cmd(?:\.exe)?\s*\/[ck])\b|\binvoke-expression\b|\biex\s*[(\s]|-enc(?:odedcommand)?\s|-w(?:indowstyle)?\s+hidden|\bfrombase64string\b|\b(?:iwr|irm)\s+(?:-\w+\s+)*['"]?https?:\/\/|\bfinger(?:\.exe)?\s+[^\s@]{1,64}@\S|(?<![^\s"'`;&(|>])[^\s@"'`]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}\s*\|\s*cmd\b|\bnslookup\b[^\n|]{0,200}\|/i;
// cmd's caret escapes, which break up a command's name (p^o^w^e^r^s^h^e^l^l).
// Letters only, and read in copied and decoded text only: sums and minified
// code chain carets too (2^3^4^5, n^r^i^o), and a script is read whole.
const CARETS = /(?:[a-z]\^){3,}[a-z]/i;
// A copied shell command: a download piped or handed to a shell, AppleScript,
// and the steps of the macOS stealers' lures (Microsoft, 2025-08-21 and
// 2026-05-06): a "System Password:" prompt checked with dscl, quarantine
// removed with xattr.
const COMMAND_UNIX =
  /\b(?:curl|wget)\b[^|;\n]{0,200}\|\s*(?:sudo\s+)?(?:ba|z)?sh\b|\bbase64\s+(?:-d|--decode)\b[^|\n]{0,80}\|\s*(?:ba|z)?sh\b|\bosascript\b|\b(?:ba|z)?sh\s+-c\s+["']?\$\(\s*(?:curl|wget)\b|\bxattr\s+-c|\bdscl\s+\.\s+-authonly\b|system\s+password\s*:/i;
// What a lure tells the visitor to do with the keyboard: Win+R or, since
// 2026, Win+X for Windows Terminal (Microsoft, 2026-03-05), and the same words
// in Arabic (an inference: no Arabic ClickFix page was found in the reports;
// Microsoft's query looks for Arabic beside the command). File Explorer is not
// one of them: how-to pages say "open File Explorer and click the address
// bar" too, and FileFix gives itself away by its decoy and its file picker.
const LURE_KEYS =
  /win(?:dows)?\s*(?:key)?\s*\+\s*[rx]\b|press\s+(?:the\s+)?(?:win|windows)\b|run\s+dialog|\u229e\s*\+\s*[rx]|cmd\s*\+\s*space|open\s+(?:the\s+)?terminal|ctrl\s*\+\s*v|paste\s+(?:it\s+)?(?:in|into)|مفتاح\s+(?:windows|ويندوز)|(?:مربع|نافذة)\s+(?:حوار\s+)?التشغيل|افتح\s+(?:الطرفية|terminal|powershell)|الصق(?:ه|ها)?\s+(?:في|داخل)/i;
// How a lure dresses the paste up: a check that the visitor is human.
const LURE_VERIFY =
  /verification\s+steps|verify\s+you\s+are\s+(?:a\s+)?human|i(?:['\u2019]?m|\s+am)\s+not\s+a\s+robot|(?:تحقق|تحقّق|أثبت|اثبت)\s+(?:من\s+)?(?:أنك|انك)\s+(?:إنسان|انسان)|لست\s+روبوت|خطوات\s+التحقق/i;
// After the command, what the Run box or the address bar shows: a comment that
// reads as a check (a check mark, "reCAPTCHA Verification ID", "Cloud
// identificator") or, after a run of spaces, a file path (FileFix). Both boxes
// take one line, so only a payload with no line break is read for it: a script
// copied whole has comments and indents of its own.
const DECOY = /\S[^\S\r\n]{20,}#|#[^\n]{0,40}(?:\u2705|not\s+a\s+robot|verification\s+u?id|captcha|cloud\s+identificator)/i;
const CLIPBOARD_API = /clipboard\s*\.\s*writeText|execCommand\s*\(\s*['"](?:copy|cut)['"]/i;
const EXFIL_ENDPOINT = /api\.telegram\.org\/bot|discord(?:app)?\.com\/api\/webhooks|hooks\.slack\.com\/services|webhook\.site|pipedream\.net|script\.google\.com\/macros|formspree\.io|requestbin/i;
const FAKE_UPDATE = /(?:your\s+)?(?:web\s+)?browser\s+(?:is\s+)?out\s*of\s*date|(?:update|upgrade)\s+(?:your\s+)?(?:chrome|firefox|browser|flash|java|windows|edge)|critical\s+(?:security\s+)?update|urgent\s+update/i;
const SHORTENERS = new Set("bit.ly t.co tinyurl.com goo.gl is.gd cutt.ly rebrand.ly ow.ly shorturl.at buff.ly t.me lnkd.in".split(" "));
const TDS_PATH = /\/(?:click|go|out|redirect|r|track)\.php\b|[?&](?:sub_?id\d?|clickid|click_id|keyword|campaign_?id|visitor_?id)=|keitaro|\/tds\//i;
const STAGING_HOSTS = /(?:^|\.)(?:pastebin\.com|paste\.ee|ghostbin\.\w+|raw\.githubusercontent\.com|gist\.githubusercontent\.com|ipfs\.io|dweb\.link|cdn\.discordapp\.com|api\.telegram\.org)$/;
const EXECUTABLE_EXT = /\.(?:exe|msi|scr|bat|cmd|ps1|vbs|vbe|jse?|wsf|hta|lnk|jar|apk|dmg|pkg|iso|img|dll|cpl|appx|msix|com|pif|reg|ocx)$/i;
const DOUBLE_EXT = /\.(?:pdf|docx?|xlsx?|jpe?g|png|txt|mp4)\.(?:exe|scr|js|vbs|lnk|bat|cmd|com|hta)$/i;
const ARCHIVE_EXT = /\.(?:zip|rar|7z|gz|tar|cab)$/i;
// First bytes of a file: Windows PE, ELF, OLE (old MSI and Office), Mach-O, LNK.
const MAGIC = [
  ["4d5a", "a Windows program (MZ)"],
  ["7f454c46", "a Linux program (ELF)"],
  ["d0cf11e0", "an OLE file (MSI or old Office)"],
  ["cffaedfe", "a macOS program (Mach-O)"],
  ["cafebabe", "a macOS or Java program"],
  ["4c000000", "a Windows shortcut (LNK)"],
];

const known = (host, ctx) => Boolean(host) && (ctx.guard.allowlisted(host) || (ctx.tracker?.(host) ?? false));
const signal = (id, strength, score, evidence, blocking = true) => ({ id, strength, score: Math.min(100, Math.round(score)), blocking, evidence });
const domainOf = url => registrableDomain(hostOf(url) ?? "");
const scriptsOf = cap => cap.scripts ?? [];
const hasCredentialFields = cap => credentialKinds(cap).length > 0;

function credentialKinds(cap) {
  const kinds = new Set();
  for (const i of cap.inputs) {
    if (!i.visible) {
      continue;
    }
    if (i.type == "password") {
      kinds.add("password");
    }
    if (/^cc-(number|csc|exp)/.test(i.autocomplete) || /card.?num|cardnumber|cc-?num|cvv|cvc|security.?code/i.test(`${i.name} ${i.id} ${i.placeholder}`)) {
      kinds.add("card");
    }
    if (i.autocomplete == "one-time-code" || /\botp\b|one.?time|verification.?code/i.test(`${i.name} ${i.id} ${i.placeholder}`)) {
      kinds.add("one-time code");
    }
  }
  return [...kinds];
}

// ---- Domain ----------------------------------------------------------------

export function lookalikeDomain(cap, ctx) {
  const hosts = [...new Set([cap.finalHost, cap.host].filter(Boolean))];
  let best = null;
  for (const h of hosts) {
    const hit = bestLookalike(h, ctx.brands);
    if (hit && (!best || hit.score > best.score)) {
      best = { ...hit, host: h };
    }
  }
  if (!best) {
    return null;
  }
  return signal("lookalike-domain", "medium", Math.min(55, best.score), [`${best.host}: ${best.kind} of ${best.brand} (${best.detail})`]);
}

// ---- Impersonation and credentials ----------------------------------------

function nameHit(text, brand) {
  const lower = text.toLowerCase();
  return brand.names.some(n => {
    const name = n.toLowerCase();
    if (name.length < 3) {
      return false;
    }
    if (/^[a-z0-9 &.+-]+$/.test(name)) {
      return new RegExp(`(?:^|[^a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z0-9])`).test(lower);
    }
    return lower.includes(name);
  });
}

export function brandImpersonation(cap, ctx) {
  const creds = credentialKinds(cap);
  if (!creds.length) {
    return null;
  }
  const hosts = [cap.finalHost, cap.host].filter(Boolean);
  const lead = cap.text.slice(0, 250);
  let best = null;
  for (const brand of ctx.brands) {
    if (hosts.some(h => ctx.isOfficial(h, brand))) {
      continue;
    }
    const titleHit = nameHit(cap.title, brand);
    // A payment network's name is on every checkout page; only the title counts for those.
    const leadHit = !titleHit && brand.category != "payments" && nameHit(lead, brand);
    const official = brand.domains.map(d => d.toLowerCase());
    const logos = [...cap.images.map(i => `${i.src} ${i.alt}`), ...cap.icons].map(s => s.toLowerCase());
    const logoHit = logos.some(s => brand.tokens.some(t => t.length >= 5 && s.includes(t)) || official.some(d => s.includes(`//${d}`) || s.includes(`.${d}/`)));
    const assetHit = (cap.assets ?? []).some(a => (brand.assetSha256 ?? []).includes(a.sha256));
    const score = (titleHit ? 40 : leadHit ? 25 : logoHit || assetHit ? 15 : 0) + ((logoHit || assetHit) && (titleHit || leadHit) ? 15 : 0) + (assetHit ? 10 : 0);
    if (score >= 25 && (!best || score > best.score)) {
      const why = [titleHit ? `the title names ${brand.name}` : leadHit ? `the first lines name ${brand.name}` : "", logoHit ? `an image or icon carries ${brand.name}'s name or comes from its site` : "", assetHit ? "an image matches a known brand asset by hash" : ""].filter(Boolean);
      best = { score, brand, why };
    }
  }
  if (!best) {
    return null;
  }
  return signal("brand-impersonation", best.score >= 40 ? "strong" : "medium", best.score + 5, [`asks for ${creds.join(", ")} on ${cap.finalHost}, not a ${best.brand.name} site`, ...best.why]);
}

export function credentialExfiltration(cap, ctx) {
  if (!hasCredentialFields(cap)) {
    return null;
  }
  const evidence = [];
  let score = 0;
  let strong = false;
  for (const f of cap.forms) {
    const to = hostOf(f.resolved);
    if (!to) {
      continue;
    }
    if (EXFIL_ENDPOINT.test(f.resolved)) {
      score = Math.max(score, 45);
      strong = true;
      evidence.push(`a form posts to a message or webhook service: ${f.resolved.slice(0, 120)}`);
    } else if (domainOf(f.resolved) != cap.pageDomain && !ctx.guard.allowlisted(to)) {
      score = Math.max(score, 25);
      evidence.push(`a form posts to another site: ${to}`);
    } else if (/(?:^|\/)(?:post|login|next|submit|send|mail|verify|save|process)\.php$/i.test(new URL(f.resolved).pathname)) {
      score = Math.max(score, 10);
      evidence.push(`a form posts to ${new URL(f.resolved).pathname}, a name phishing kits reuse`);
    }
  }
  for (const s of scriptsOf(cap)) {
    const m = s.text.match(EXFIL_ENDPOINT);
    if (m) {
      score = Math.max(score, 45);
      strong = true;
      evidence.push(`a script names ${m[0]}, where kits send what they collect`);
      break;
    }
  }
  return evidence.length ? signal("credential-exfiltration", strong ? "strong" : "medium", score, evidence) : null;
}

export function inputLeak(cap, ctx) {
  const hits = (cap.probe?.hits ?? []).filter(h => h.host && registrableDomain(h.host) != cap.pageDomain);
  if (!hits.length) {
    return null;
  }
  const unknown = hits.filter(h => !known(h.host, ctx));
  if (!unknown.length) {
    return null;
  }
  const what = cap.probe.kind == "card" ? "a test card number" : "a marker text";
  return signal(
    "input-leak",
    "decisive",
    85,
    unknown.slice(0, 3).map(h => `${what} typed into a field (never submitted) was sent to ${h.host} by ${h.method} (${h.where})`)
  );
}

export function browserInBrowser(cap, ctx) {
  const evidence = [];
  let score = 0;
  for (const b of cap.bitb ?? []) {
    const shownHost = hostOf(/^https?:/i.test(b.text) ? b.text : `https://${b.text}`);
    const shown = registrableDomain(shownHost ?? "");
    if (!shown || shown == cap.pageDomain) {
      continue;
    }
    const base = b.hasPassword || b.hasField ? 50 : b.hasIframe ? 30 : 0;
    if (base) {
      const s = base + (ctx.brands.some(br => ctx.isOfficial(shownHost, br)) ? 10 : 0);
      score = Math.max(score, s);
      evidence.push(`a drawn window on ${cap.finalHost} shows the address ${b.text} above ${b.hasPassword ? "a password field" : b.hasField ? "an input" : "an embedded frame"}`);
    }
  }
  return evidence.length ? signal("browser-in-browser", score >= 50 ? "strong" : "medium", score, evidence) : null;
}

// ---- Scripts ---------------------------------------------------------------

export function obfuscatedScript(cap) {
  let best = null;
  for (const s of scriptsOf(cap).slice(0, 60)) {
    const r = analyzeScript(s.text);
    if (r.score > (best?.score ?? 0)) {
      best = { ...r, script: s };
    }
  }
  if (!best || best.score < 25) {
    return null;
  }
  const where = best.script.inline ? "an inline script" : `${best.script.host}${best.script.thirdParty ? " (third party)" : ""}`;
  return signal("obfuscated-script", best.features.length >= 2 ? "medium" : "weak", Math.min(30, best.score) + (best.script.dynamic ? 5 : 0), best.features.map(f => `${where}: ${f}`));
}

export function injectedScript(cap, ctx) {
  const evidence = [];
  let score = 0;
  const dynamic = (cap.hooks?.dynamicScripts ?? []).filter(s => s.dynamic && s.src);
  const foreign = dynamic.filter(s => {
    const h = hostOf(s.src);
    return h && registrableDomain(h) != cap.pageDomain && !known(h, ctx);
  });
  for (const s of foreign.slice(0, 4)) {
    const h = hostOf(s.src);
    const odd = isIp(h) || STAGING_HOSTS.test(h);
    score += odd ? 25 : 8;
    evidence.push(`a script adds <script src> from ${h}${odd ? ", a host for staging code (IP address or paste site)" : ""}`);
  }
  const domains = new Set(foreign.map(s => registrableDomain(hostOf(s.src))));
  if (domains.size >= 2) {
    score += 10;
    evidence.push(`${domains.size} unknown domains are loaded by scripts at run time`);
  }
  for (const w of cap.hooks?.writes ?? []) {
    const src = w.text.match(/src\s*=\s*["']?(https?:)?\/\/([^\s"'>/]+)/i);
    if (src && registrableDomain(src[2]) != cap.pageDomain && !known(src[2], ctx)) {
      score += 12;
      evidence.push(`document.write adds a script from ${src[2]}`);
    }
  }
  return evidence.length ? signal("injected-script", score >= 25 ? "medium" : "weak", Math.min(35, score), evidence) : null;
}

export function skimmer(cap, ctx) {
  if (!credentialKinds(cap).includes("card")) {
    return null;
  }
  const evidence = [];
  for (const s of scriptsOf(cap)) {
    if (s.inline && !s.dynamic) {
      continue;
    }
    if (s.host && known(s.host, ctx)) {
      continue;
    }
    const readsCard = /(?:cc-?num|card.?number|cardnumber|cvv|cvc|cc_number|security.?code)/i.test(s.text);
    const sends = /(?:fetch\s*\(|XMLHttpRequest|sendBeacon|new\s+Image\s*\(|WebSocket\s*\()/.test(s.text);
    if (readsCard && sends) {
      const obf = analyzeScript(s.text).score >= 15;
      evidence.push(`${s.src ? s.host : "an injected script"} reads card fields and sends data${obf ? ", and its code is obfuscated" : ""}`);
    }
  }
  return evidence.length ? signal("skimmer-script", "strong", 55, evidence.slice(0, 3)) : null;
}

// ---- Navigation ------------------------------------------------------------

export function redirects(cap, ctx) {
  const urls = (cap.chain ?? []).map(s => s.url).filter(u => /^https?:/i.test(u));
  const hops = urls.map(u => domainOf(u)).filter(Boolean);
  const unknownHops = [];
  for (let i = 0; i < hops.length; i++) {
    if (hops[i] != hops[i - 1] && !ctx.guard.allowlisted(hops[i]) && !SHORTENERS.has(hops[i])) {
      unknownHops.push(hops[i]);
    }
  }
  const evidence = [];
  let score = 0;
  if (unknownHops.length >= 3) {
    score += 25;
    evidence.push(`the visit passed through ${unknownHops.length} unfamiliar domains: ${unknownHops.slice(0, 4).join(" > ")}`);
  } else if (unknownHops.length == 2) {
    score += 12;
    evidence.push(`the visit passed through 2 unfamiliar domains: ${unknownHops.join(" > ")}`);
  }
  if (urls.some(u => TDS_PATH.test(u)) && hops.length > 1) {
    score += 8;
    evidence.push("a redirect address has the shape of a traffic distribution system (click.php, subid=, clickid=)");
  }
  if (cap.metaRefresh && /url\s*=\s*https?:\/\//i.test(cap.metaRefresh)) {
    score += 5;
    evidence.push("a meta refresh sends the page on");
  }
  return score ? signal("redirect-chain", score >= 25 ? "medium" : "weak", Math.min(35, score), evidence) : null;
}

function shingles(text) {
  const words = text.toLowerCase().split(/\W+/).filter(Boolean);
  const out = new Set();
  for (let i = 0; i + 3 <= words.length; i++) {
    out.add(words.slice(i, i + 3).join(" "));
  }
  return out;
}

export function cloaking(cap, ctx) {
  const bot = cap.botView;
  if (!bot || cap.error || ctx.guard.allowlisted(cap.finalHost)) {
    return null;
  }
  const evidence = [];
  if (bot.finalHost && bot.pageDomain != cap.pageDomain) {
    evidence.push(`a visitor stays on ${cap.pageDomain} but the crawler is sent to ${bot.pageDomain}`);
  }
  if (!bot.hasPassword && cap.inputs.some(i => i.type == "password" && i.visible)) {
    evidence.push("a visitor gets a password form, the crawler does not");
  }
  if (cap.downloads.length && !bot.downloads) {
    evidence.push("a visitor's page starts a download, the crawler's does not");
  }
  if (cap.text.length >= 200 && bot.textLength < cap.text.length * 0.2 && !(bot.status >= 400)) {
    evidence.push(`the crawler gets ${bot.textLength} characters of text, a visitor ${cap.text.length}`);
  }
  if (cap.text.length >= 200 && bot.textLength >= 200) {
    const a = shingles(cap.text.slice(0, 3000));
    const b = shingles(bot.text);
    const overlap = [...a].filter(s => b.has(s)).length / Math.max(1, Math.min(a.size, b.size));
    if (overlap < 0.25) {
      evidence.push(`the two pages share ${Math.round(overlap * 100)}% of their wording`);
    }
  }
  return evidence.length ? signal("cloaking", evidence.length >= 2 ? "medium" : "weak", Math.min(40, evidence.length * 18), evidence) : null;
}

// ---- Lures and downloads ---------------------------------------------------

/**
 * ClickFix and its kin (SaqrCorp/SShield-Extended's docs/DETECTION.md 5.9). A copied Windows command with
 * the lure's words, a file picker opened by script (FileFix) or a decoy
 * comment on its one line is decisive; alone it is strong. A shell command is
 * decisive only with the "verify you are human" dressing or a decoy, since
 * real install pages also say "open the terminal and paste"; with those words
 * alone it is strong, with none weak.
 */
export function clipboardLure(cap) {
  const keys = LURE_KEYS.test(cap.text);
  const verify = LURE_VERIFY.test(cap.text);
  const picker = (cap.hooks?.filePicker ?? 0) > 0;
  const payloads = [...(cap.hooks?.clipboard ?? []).map(c => ({ text: c.text, from: "the page copied it to the clipboard" })), ...(cap.hooks?.decoded ?? []).map(text => ({ text, from: "the page decoded it from base64" }))];
  const evidence = [];
  let windows = false;
  let unix = false;
  let decoy = false;
  for (const p of payloads) {
    const kind = COMMAND_WINDOWS.test(p.text) || CARETS.test(p.text) ? "a Windows command" : COMMAND_UNIX.test(p.text) ? "a shell command" : null;
    if (!kind) {
      continue;
    }
    windows ||= kind == "a Windows command";
    unix ||= kind == "a shell command";
    evidence.push(`${p.from}: ${kind} (${p.text.replace(/\s+/g, " ").slice(0, 80)}...)`);
    const line = p.text.trim();
    if (!decoy && !/[\r\n]/.test(line) && DECOY.test(line)) {
      decoy = true;
      evidence.push("a comment after the command shows only harmless words (a check mark, a verification ID or a file path), so the box it is pasted into hides the command");
    }
  }
  for (const s of scriptsOf(cap)) {
    if (CLIPBOARD_API.test(s.text) && COMMAND_WINDOWS.test(s.text)) {
      windows = true;
      evidence.push("a script writes to the clipboard and contains a Windows command");
      break;
    }
  }
  if (!windows && !unix) {
    return (keys || verify) && (cap.hooks?.clipboard ?? []).length ? signal("clipboard-lure", "medium", 35, ["the page asks for a paste and copies text to the clipboard"]) : null;
  }
  if (windows ? keys || verify || picker || decoy : verify || decoy) {
    if (keys || verify) {
      evidence.push("the page tells the visitor to press keys and paste (Win+R, Win+X, Ctrl+V, verify you are human)");
    }
    if (picker) {
      evidence.push("the page opened a file picker by script, as FileFix does to bring up File Explorer's address bar");
    }
    return signal("clipboard-lure", "decisive", 90, evidence);
  }
  if (windows || keys) {
    if (keys) {
      evidence.push("the page tells the visitor to open a terminal and paste");
    }
    return signal("clipboard-lure", "strong", 60, evidence);
  }
  return signal("clipboard-lure", "weak", 10, evidence);
}

// Where a person types a device code: Microsoft, Google and GitHub. Storm-2372
// sent such codes as meeting IDs (Microsoft, 2025-02-13); kits now make a fresh
// code on each visit and poll for the sign-in (Volexity, 2025-02-13; EvilTokens,
// Microsoft, 2026-04-06).
const DEVICE_LOGIN = /microsoft\.com\/devicelogin|aka\.ms\/devicelogin|login\.microsoftonline\.com\/[\w.-]+\/oauth2\/(?:v2\.0\/)?deviceauth|google\.com\/device\b|github\.com\/login\/device/i;
// A code as the three show it: eight or nine capitals and digits, with at least
// one of each, or XXXX-XXXX with at least one letter. Their codes all carry
// letters; a year range in a footer ("2024-2026") does not.
const DEVICE_CODE = /\b(?=[A-Z0-9]{0,8}\d)(?=[A-Z0-9]{0,8}[A-Z])[A-Z0-9]{8,9}\b|\b(?=[A-Z0-9-]{0,8}[A-Z])[A-Z0-9]{4}-[A-Z0-9]{4}\b/;
// Polling, as a kit does while it waits for the sign-in: one address fetched
// at least `times` times, each at least `gapMs` after the last, so a burst of
// calls on load counts once.
const POLL = { times: 3, gapMs: 1_000 };
// ConsentFix (Push Security, 2025-12-11): the visitor signs in to the Azure
// CLI's application and pastes back the localhost address that holds the code.
const AZURE_CLI = /04b07795-8ddb-461a-bbee-02f9e1bf7b46/i;
const LOCAL_REDIRECT = /redirect_uri=http(?::|%3a)(?:\/\/|%2f%2f)(?:localhost|127\.0\.0\.1)/i;
const LOCALHOST_PASTE = /(?:paste|الصق)[^.]{0,80}(?:localhost|127\.0\.0\.1)|(?:localhost|127\.0\.0\.1)[^.]{0,80}(?:paste|الصق)/i;

/**
 * The host a page polls (POLL), or null. Only GET requests by fetch or XHR to
 * a host that is neither a known tracker nor on the allowlist count: telemetry
 * and analytics send the same address again and again too, and the crawler
 * answers every POST itself with an empty 204, which an app may retry.
 */
function polledHost(cap, ctx) {
  const byUrl = new Map();
  for (const r of cap.requests) {
    if ((r.type == "fetch" || r.type == "xhr") && r.method == "GET" && Number.isFinite(r.at) && r.host && !known(r.host, ctx)) {
      const seen = byUrl.get(r.url) ?? { host: r.host, ats: [] };
      seen.ats.push(r.at);
      byUrl.set(r.url, seen);
    }
  }
  for (const { host, ats } of byUrl.values()) {
    let count = 0;
    let last = -Infinity;
    for (const at of ats.sort((a, b) => a - b)) {
      if (at - last >= POLL.gapMs) {
        count++;
        last = at;
      }
    }
    if (count >= POLL.times) {
      return host;
    }
  }
  return null;
}

/**
 * A page that hands the visitor a device code to type at Microsoft, Google or
 * GitHub, or asks for the localhost address of an Azure CLI sign-in. Either
 * gives the attacker the account without a password. Naming the address
 * beside a code is medium (guides do it too); copying the code, opening the
 * sign-in page by script or polling a server while the code shows is strong.
 */
export function deviceCodeLure(cap, ctx) {
  if ([cap.finalHost, cap.host].some(h => h && ctx.guard.allowlisted(h))) {
    return null;
  }
  const opened = [...(cap.hooks?.opens ?? []).map(o => o.url), ...(cap.popups ?? []).map(p => p.url)];
  const places = [cap.text, ...cap.links.map(l => l.href), ...opened];
  const evidence = [];
  let score = 0;
  if (places.some(t => DEVICE_LOGIN.test(t)) && DEVICE_CODE.test(cap.text)) {
    score = 30;
    evidence.push(`${cap.finalHost} shows a sign-in code beside the device sign-in address of Microsoft, Google or GitHub`);
    const copied = (cap.hooks?.clipboard ?? []).some(c => c.text.trim().length <= 12 && DEVICE_CODE.test(c.text));
    const opens = opened.some(u => DEVICE_LOGIN.test(u));
    const polled = polledHost(cap, ctx);
    if (copied || opens || polled) {
      score = 60;
      evidence.push(
        [
          copied ? "it copies the code to the clipboard" : "",
          opens ? "it opens the sign-in page by script" : "",
          polled ? `it asks ${polled} for the same address ${POLL.times} times or more, a second or more apart, as a page does while it waits for the sign-in` : "",
        ]
          .filter(Boolean)
          .join("; ")
      );
    }
  }
  // The application's ID counts in a link, a page the script opens or a
  // script, where a lure carries it, and not in the page's text, which an
  // article about ConsentFix quotes.
  const cli = [...cap.links.map(l => l.href), ...opened, ...scriptsOf(cap).map(s => s.text)].filter(t => AZURE_CLI.test(t));
  if (cli.length) {
    const local = cli.some(t => LOCAL_REDIRECT.test(t));
    const asks = LOCALHOST_PASTE.test(cap.text) && cap.inputs.some(i => i.visible && i.type != "hidden");
    if (local || asks) {
      score = Math.max(score, asks ? 60 : 30);
      evidence.push(`the page sends the visitor to sign in to the Azure CLI's application${local ? " with a localhost return address" : ""}${asks ? ", then asks for the localhost address to be pasted into a field" : ""}`);
    }
  }
  return evidence.length ? signal("device-code-lure", score >= 60 ? "strong" : "medium", score, evidence) : null;
}

// What a scareware page says, in English and Arabic (Netskope, 2026-09-14;
// Microsoft Edge, 2025-01-27; the Arabic is an inference), and a number to call.
const SCARE_TEXT =
  /(?:microsoft|windows)\s+defender|(?:windows|microsoft|apple)\s+security\s+(?:cent(?:er|re)|alert|warning)|(?:virus|trojan|spyware|malware)(?:es)?\s+(?:(?:has|have)\s+been\s+|was\s+|were\s+)?(?:detected|found)|(?:your\s+)?(?:computer|pc|device|system)\s+(?:has\s+been\s+|is\s+)?(?:infected|blocked|locked|compromised)|access\s+to\s+this\s+(?:pc|computer|device)\s+has\s+been\s+blocked|do\s+not\s+(?:restart|shut\s*down|turn\s+off)|call\s+(?:microsoft|apple|windows|immediately)|(?:جهازك|حاسوبك)\s+(?:مصاب|محظور|مقفل)|تم\s+(?:حظر|قفل)\s+(?:جهازك|حاسوبك)|لا\s+تقم\s+بإعادة\s+تشغيل|اتصل\s+(?:بالدعم|بمايكروسوفت|فورا|فوراً)/i;
const PHONE = /(?<!\d)(?:\+?1[\s.-]?)?\(?8(?:00|33|44|55|66|77|88)\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|(?<![\w+])\+\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{2,4}){2,3}\b/;

/**
 * Tech support scams: a page that says the computer is infected or locked,
 * shows a number to call and holds the screen with full screen, keyboard lock
 * or pointer lock, the triggers Chrome (2025-05-08) and Edge (2025-01-27) start
 * their own scam checks on. The words and the number alone are medium (an
 * article about these scams has both); holding the screen makes it strong,
 * full screen with a lock decisive.
 */
export function techSupportScam(cap, ctx) {
  if ([cap.finalHost, cap.host].some(h => h && ctx.guard.allowlisted(h))) {
    return null;
  }
  const scare = SCARE_TEXT.exec(`${cap.title} ${cap.text}`);
  const phone = PHONE.exec(cap.text);
  if (!scare || !phone) {
    return null;
  }
  const h = cap.hooks ?? {};
  const evidence = [`the page says "${scare[0]}" and shows a number to call, ${phone[0].trim()}`];
  let score = 25;
  const nagging = (cap.dialogs ?? []).length >= 2 || (h.notifications ?? 0) > 0;
  if (nagging) {
    score += 10;
    evidence.push([(cap.dialogs ?? []).length >= 2 ? `it opened ${cap.dialogs.length} dialogs` : "", (h.notifications ?? 0) > 0 ? "it asked to show notifications" : ""].filter(Boolean).join(" and "));
  }
  const held = [h.fullscreen ? "full screen" : "", h.keyboardLock ? "a keyboard lock" : "", h.pointerLock ? "a pointer lock" : ""].filter(Boolean);
  if (!held.length) {
    return signal("tech-support-scam", "medium", score, evidence);
  }
  const granted = held.length > 1 ? `${held.slice(0, -1).join(", ")} and ${held[held.length - 1]}` : held[0];
  evidence.push(`the browser gave it ${granted}, which keeps the visitor from leaving the page`);
  if (h.fullscreen && (h.keyboardLock || h.pointerLock)) {
    return signal("tech-support-scam", "decisive", 85, evidence);
  }
  return signal("tech-support-scam", "strong", Math.max(60, score), evidence);
}

function classifyDownload(d) {
  const kinds = [];
  const magic = MAGIC.find(([hex]) => (d.magic ?? "").startsWith(hex));
  if (magic) {
    kinds.push(magic[1]);
  }
  if (EXECUTABLE_EXT.test(d.filename)) {
    kinds.push(`a file named like a program (${d.filename.slice(-40)})`);
  }
  const mismatch = Boolean(magic) && /\.(?:pdf|docx?|xlsx?|jpe?g|png|txt|mp4|mp3)$/i.test(d.filename);
  return { executable: kinds.length > 0, kinds, mismatch, double: DOUBLE_EXT.test(d.filename), archive: ARCHIVE_EXT.test(d.filename) };
}

export function executableDownload(cap, ctx) {
  const evidence = [];
  let score = 0;
  for (const d of cap.downloads ?? []) {
    const c = classifyDownload(d);
    const direct = d.url == cap.url;
    if (direct || (ctx.guard.allowlisted(hostOf(d.url)) && ctx.guard.allowlisted(cap.finalHost))) {
      continue;
    }
    if (c.executable) {
      let s = d.afterClick ? 60 : 65;
      s += c.mismatch ? 15 : 0;
      s += c.double ? 15 : 0;
      s += FAKE_UPDATE.test(cap.text) ? 10 : 0;
      score = Math.max(score, s);
      evidence.push(`${d.afterClick ? "after a click on the page's own button" : "with no click"}, the page started a download of ${c.kinds.join(" and ")}${d.sha256 ? ` (sha256 ${String(d.sha256).slice(0, 16)}...)` : ""}`);
      if (c.mismatch) {
        evidence.push(`the file name says a document but the first bytes say a program`);
      }
      if (FAKE_UPDATE.test(cap.text)) {
        evidence.push("the page says the browser or a plug-in must be updated");
      }
    } else if (c.archive && !d.afterClick) {
      score = Math.max(score, 35);
      evidence.push(`with no click, the page started a download of an archive (${d.filename.slice(-40)})`);
    }
  }
  return evidence.length ? signal("executable-download", score >= 65 ? "strong" : "medium", score, evidence) : null;
}

export function miner(cap, ctx) {
  const evidence = [];
  let score = 0;
  let pool = false;
  const strings = ctx.miners.strings.filter(w => scriptsOf(cap).some(s => s.text.toLowerCase().includes(w)));
  if (strings.length) {
    score += 40;
    evidence.push(`script text names ${strings.slice(0, 3).join(", ")}`);
  }
  const poolHit = cap.requests.find(r => r.host && ctx.miners.poolHosts.some(p => r.host == p || r.host.endsWith(`.${p}`)));
  if (poolHit) {
    pool = true;
    score += 50;
    evidence.push(`a request went to a mining pool or proxy host: ${poolHit.host}`);
  }
  const stratum = new RegExp(ctx.miners.stratumLogin, "i");
  if (scriptsOf(cap).some(s => stratum.test(s.text) && /pass|worker|agent/i.test(s.text))) {
    pool = true;
    score += 30;
    evidence.push("script text builds a pool login message (method: login or mining.subscribe)");
  }
  const wasm = cap.hooks?.wasm ?? [];
  const inlineWorkers = (cap.hooks?.workers ?? []).filter(w => w.inline);
  if (wasm.length && (cap.hooks?.workers ?? []).length >= 2 && cap.hooks.hardwareReads) {
    score += 25;
    evidence.push(`WebAssembly was loaded, ${cap.hooks.workers.length} workers were started (${inlineWorkers.length} from inline code) and the page read the CPU count`);
  }
  if (!evidence.length) {
    return null;
  }
  const decisive = pool && (strings.length > 0 || (wasm.length > 0 && cap.hooks.workers.length > 0));
  return signal("cryptominer", decisive ? "decisive" : score >= 50 ? "strong" : "medium", decisive ? Math.max(85, score) : score, evidence);
}

// ---- Privacy ---------------------------------------------------------------

/** Fingerprinting techniques seen, by the features Englehardt and Narayanan used. */
export function fingerprinting(cap) {
  const h = cap.hooks ?? {};
  const found = [];
  const canvas = (h.canvas ?? []).find(c => c.w >= 16 && c.h >= 16 && (c.colors >= 2 || c.chars >= 10) && !c.saved);
  if (canvas) {
    found.push({ technique: "canvas", script: canvas.script });
  }
  if ((h.fontsUsed ?? 0) >= 50) {
    found.push({ technique: "font list", script: "" });
  }
  if ((h.rtc ?? 0) >= 1) {
    found.push({ technique: "WebRTC", script: "" });
  }
  if ((h.audio ?? 0) >= 1) {
    found.push({ technique: "audio", script: "" });
  }
  if ((h.battery ?? 0) >= 1) {
    found.push({ technique: "battery", script: "" });
  }
  return found;
}

export function privacy(cap, ctx) {
  const trackers = new Map();
  if (ctx.tracker) {
    for (const r of cap.requests) {
      if (r.thirdParty && r.host && ctx.tracker(r.host)) {
        trackers.set(registrableDomain(r.host), r.host);
      }
    }
  }
  const fp = fingerprinting(cap);
  const level = trackers.size >= PRIVACY.heavyTrackers || (trackers.size >= PRIVACY.elevatedTrackers && fp.length >= 2) ? "heavy" : trackers.size >= PRIVACY.elevatedTrackers || fp.length >= 2 ? "elevated" : "normal";
  const leaks = (cap.probe?.hits ?? []).filter(h => h.host && registrableDomain(h.host) != cap.pageDomain && known(h.host, ctx));
  return {
    level,
    trackers: trackers.size,
    trackerHosts: [...trackers.values()].slice(0, 12),
    fingerprinting: fp,
    typedTextToTrackers: leaks.map(l => l.host).slice(0, 5),
  };
}

export function privacySignal(cap, ctx) {
  const p = privacy(cap, ctx);
  if (p.level == "normal" && !p.typedTextToTrackers.length) {
    return null;
  }
  const evidence = [];
  if (p.trackers) {
    evidence.push(`${p.trackers} different tracker domains from SShield's lists were contacted`);
  }
  for (const f of p.fingerprinting) {
    evidence.push(`${f.technique} fingerprinting${f.script ? ` by ${f.script.slice(0, 100)}` : ""}`);
  }
  for (const h of p.typedTextToTrackers) {
    evidence.push(`text typed into a field was sent to ${h}, a tracker (session recording)`);
  }
  const score = (p.level == "heavy" ? 25 : p.level == "elevated" ? 15 : 8) + (p.typedTextToTrackers.length ? 10 : 0);
  return signal("tracking-density", p.level == "heavy" ? "medium" : "weak", Math.min(SCORING.privacyCap, score), evidence, false);
}

// ---- Weak hints ------------------------------------------------------------

export function freshCertificate(cap, now) {
  const t = Date.parse(cap.meta?.certNotBefore ?? "");
  if (!Number.isFinite(t) || now - t > 3 * 86_400_000 || now < t) {
    return null;
  }
  return signal("fresh-certificate", "weak", 5, [`the site's certificate was issued ${Math.max(0, Math.round((now - t) / 3_600_000))} hours ago`]);
}

export const ALL_SIGNALS = [
  lookalikeDomain,
  brandImpersonation,
  credentialExfiltration,
  inputLeak,
  browserInBrowser,
  obfuscatedScript,
  injectedScript,
  skimmer,
  redirects,
  cloaking,
  clipboardLure,
  deviceCodeLure,
  techSupportScam,
  executableDownload,
  miner,
  privacySignal,
];
