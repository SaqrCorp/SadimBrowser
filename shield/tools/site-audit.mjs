#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's daily watch over Saqr Tech's own websites, mail domain and
// dashboards (SaqrCorp/SShield-Extended's docs/SECURITY-BASELINE.md, "The watcher"). Run by
// SaqrCorp/SShield-Extended's .github/workflows/site-audit.yml; no model, no packages, Node only.
//
//   node tools/site-audit.mjs                    print the findings
//   node tools/site-audit.mjs --out DIR          also write DIR/latest.json, DIR/latest.md, DIR/reports/<date>.json
//   node tools/site-audit.mjs --out DIR --issues also open, edit and close GitHub issues (GITHUB_TOKEN, GITHUB_REPOSITORY)
//
// What it checks, per baseline.json's "audit":
//   - each page answers and sends the security headers (HSTS, CSP, nosniff,
//     framing, referrer, permissions, opener policy);
//   - each certificate has more than certDays left;
//   - files that hold secrets (.git/config, .env, wrangler.toml, .DS_Store)
//     are not served, read by their content because single-page apps answer
//     200 for any path;
//   - sign-in and redirect paths do not send a visitor to an address in the
//     query (an open redirect), Saqr ID's /connect included;
//   - the mail domain's MX, SPF, DMARC, MTA-STS, TLS-RPT, CAA and DNSSEC, read
//     through DNS over HTTPS (informational until the zone's name servers are
//     Cloudflare's);
//   - new certificates whose names look like Saqr Tech (crt.sh), and the
//     crawler's verdicts when SHIELD_CRAWLER_TOKEN is set.
//
// Exit 1 only for a regression: a high or medium finding that the previous
// latest.json did not have. Known findings live in issues, not in red runs.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import tls from "node:tls";
import { fileURLToPath } from "node:url";
import { candidatesFromNames, queryCrtSh } from "../crawler/src/ct.mjs";
import { bestLookalike, normalizeHost, splitHost } from "../crawler/src/domain.mjs";
import { CRAWLER_WORKER, SETTINGS } from "../lib/hosts.mjs";
import { POLICY_PATH } from "../mail/mta-sts/policy.mjs";
import { BASELINE } from "./zone-baseline.mjs";

const AUDIT = BASELINE.audit;
/** The mail checks read the zone's name and the hosts that get a null SPF from baseline.json's zone and email parts. */
export const MAIL = Object.freeze({ domain: BASELINE.zone.name, hosts: BASELINE.email.nullSpf });
const DOH = "https://cloudflare-dns.com/dns-query";
const UA = "SShield-site-audit/1 (+https://github.com/SaqrCorp/SShield-Extended)";
/** A host that cannot exist (RFC 6761): a redirect to it can only come from the query. */
export const CANARY = "sshield-canary.invalid";
const REDIRECT_PARAMS = ["next", "redirect", "redirect_uri", "redirect_url", "return", "return_to", "returnTo", "url", "continue", "dest", "to", "goto"];
// Top-level domains on the browsers' HSTS preload list as a whole: no browser
// ever asks for http:// there, so a plain-HTTP answer cannot be reached.
const PRELOADED_TLDS = new Set(["dev", "app", "page"]);
const HSTS_MIN = 15_552_000; // six months
const SERIOUS = new Set(["high", "medium"]);

// ---- Sites -----------------------------------------------------------------

/** The sites to check: baseline.json's list, addresses read from server.json by key (a dotted key reads a nested one). */
export function sites(audit = AUDIT, settings = SETTINGS) {
  return audit.sites.map(s => {
    const address = s.url ?? s.from?.split(".").reduce((value, key) => value?.[key], settings);
    if (!address) {
      throw new Error(`site-audit: ${s.name} has no address (from ${s.from})`);
    }
    return { ...s, origin: new URL(address).origin, headers: s.headers ?? audit.headers, paths: s.paths ?? ["/"], redirects: s.redirects ?? [] };
  });
}

const finding = (key, site, check, severity, message) => ({ key, site, check, severity, message });

/** Header findings for one response. */
export function headerFindings(site, path, headers) {
  const out = [];
  const h = name => headers.get(name);
  for (const name of site.headers) {
    if (!h(name)) {
      out.push(finding(`${site.name}:header:${name}`, site.name, "headers", name == "strict-transport-security" || name == "content-security-policy" ? "medium" : "low", `${path} sends no ${name}`));
    }
  }
  const sts = h("strict-transport-security");
  const age = Number(/max-age=(\d+)/i.exec(sts ?? "")?.[1] ?? 0);
  if (sts && age < HSTS_MIN) {
    out.push(finding(`${site.name}:hsts-short`, site.name, "headers", "low", `${path} HSTS max-age is ${age} seconds, under six months`));
  }
  const csp = h("content-security-policy") ?? "";
  if (site.headers.includes("content-security-policy") && !h("x-frame-options") && !/frame-ancestors/i.test(csp)) {
    out.push(finding(`${site.name}:header:framing`, site.name, "headers", "medium", `${path} can be framed by any site (no frame-ancestors, no X-Frame-Options)`));
  }
  const script = /(?:^|;)\s*script-src([^;]*)/i.exec(csp)?.[1] ?? /(?:^|;)\s*default-src([^;]*)/i.exec(csp)?.[1] ?? "";
  if (/'unsafe-inline'|'unsafe-eval'/.test(script) && !/'nonce-|'sha(256|384|512)-|'strict-dynamic'/.test(script)) {
    out.push(finding(`${site.name}:csp-unsafe`, site.name, "headers", "low", `${path} CSP lets inline or eval'd script run`));
  }
  return out;
}

const SIGNATURES = {
  "/.git/config": t => /^\s*\[core\]/m.test(t),
  "/.DS_Store": (t, b) => b.length >= 8 && b.subarray(4, 8).toString("latin1") == "Bud1",
  "/wrangler.toml": t => !looksHtml(t) && /^\s*(name|main|compatibility_date)\s*=/m.test(t),
};
const looksHtml = t => /^\s*</.test(t);
const envFile = t => !looksHtml(t) && /^[A-Z][A-Z0-9_]*=\S/m.test(t);

/** Is this body the secrets file the path names, rather than an app shell or a 404 page? */
export function servesSecret(path, status, bytes) {
  if (status != 200) {
    return false;
  }
  const text = bytes.toString("utf8");
  const sig = SIGNATURES[path] ?? (/\.env$|\.dev\.vars$/.test(path) ? envFile : null);
  return sig ? sig(text, bytes) : false;
}

/** A URL that offers the canary in every common redirect parameter. */
export function canaryUrl(origin, path) {
  const u = new URL(path, origin);
  for (const p of REDIRECT_PARAMS) {
    u.searchParams.set(p, `https://${CANARY}/x`);
  }
  return u.href;
}

/** Does a Location header send the visitor to the canary? Scheme-relative and backslash forms count. */
export function toCanary(location, base) {
  if (!location) {
    return false;
  }
  try {
    return new URL(location.replace(/\\/g, "/"), base).hostname == CANARY;
  } catch {
    return false;
  }
}

// ---- Mail domain -----------------------------------------------------------

const unquote = data => (String(data).match(/"((?:[^"\\]|\\.)*)"/g) ?? [String(data)]).map(s => s.replace(/^"|"$/g, "")).join("");

/**
 * Mail findings from DNS answers: { ns: string[], mx, txt: {name: string[]}, caa, ad }.
 * Before the zone's name servers are Cloudflare's, every finding is info.
 */
export function mailFindings(mail, dns, { stsId = null, policyOk = null } = {}) {
  const d = mail.domain;
  const active = dns.ns.length > 0 && dns.ns.every(n => /\.ns\.cloudflare\.com\.?$/i.test(n));
  const sev = s => (active ? s : "info");
  const out = [];
  const add = (key, s, message) => out.push(finding(`mail:${key}`, d, "mail", sev(s), message));
  const txt = name => dns.txt[name] ?? [];
  if (!active) {
    out.push(finding("mail:zone", d, "mail", "info", `${d} is not on Cloudflare's name servers yet (${dns.ns.join(", ") || "no NS answer"}); mail checks are informational`));
  }
  if (!dns.mx.length) {
    add("mx", "medium", `${d} has no MX: mail to hello@ and security@ cannot arrive`);
  }
  if (!txt(d).some(t => /^v=spf1\s/i.test(t))) {
    add("spf", "medium", `${d} has no SPF record`);
  }
  const dmarc = txt(`_dmarc.${d}`).find(t => /^v=DMARC1/i.test(t));
  if (!dmarc) {
    add("dmarc", "high", `${d} has no DMARC record: anyone can send mail as the domain and receivers are told nothing`);
  } else {
    const p = /(?:^|;)\s*p=([a-z]+)/i.exec(dmarc)?.[1]?.toLowerCase();
    const sp = /(?:^|;)\s*sp=([a-z]+)/i.exec(dmarc)?.[1]?.toLowerCase() ?? p;
    if (p == "none") {
      add("dmarc-none", "info", `${d} DMARC is p=none (reports only); raise it per SaqrCorp/SShield-Extended's docs/SECURITY-BASELINE.md once reports are clean`);
    }
    if (sp != "reject") {
      add("dmarc-sp", "low", `${d} DMARC does not reject mail from subdomains (sp=${sp})`);
    }
  }
  for (const label of mail.hosts) {
    const host = `${label}.${d}`;
    if (!txt(host).some(t => /^v=spf1\s+-all$/i.test(t.trim()))) {
      add(`null-spf:${label}`, "low", `${host} has no null SPF (v=spf1 -all)`);
    }
  }
  const sts = txt(`_mta-sts.${d}`).find(t => /^v=STSv1/i.test(t));
  if (!sts) {
    add("mta-sts", "low", `${d} has no MTA-STS record`);
  } else {
    if (policyOk === false) {
      add("mta-sts-policy", "medium", `${d} announces MTA-STS but https://mta-sts.${d}${POLICY_PATH} does not answer the policy`);
    }
    if (stsId && !sts.includes(`id=${stsId}`)) {
      add("mta-sts-id", "low", `${d} MTA-STS id does not match mail/mta-sts/policy.mjs; run tools/zone-baseline.mjs`);
    }
  }
  if (!txt(`_smtp._tls.${d}`).some(t => /^v=TLSRPTv1/i.test(t))) {
    add("tls-rpt", "low", `${d} has no TLS-RPT record`);
  }
  if (!dns.caa.length) {
    add("caa", "low", `${d} has no CAA record: any certificate authority may issue for it`);
  }
  if (!dns.ad) {
    add("dnssec", "medium", `${d} answers are not DNSSEC-validated`);
  }
  return out;
}

async function doh(fetchFn, name, type) {
  const f = fetchFn;
  const res = await f(`${DOH}?name=${encodeURIComponent(name)}&type=${type}&do=1`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(10_000) });
  const b = await res.json();
  return { ad: Boolean(b.AD), answers: (b.Answer ?? []).filter(a => a.name.replace(/\.$/, "") == name.replace(/\.$/, "")).map(a => ({ type: a.type, data: a.data })) };
}

async function readMailDns(fetchFn, mail) {
  const d = mail.domain;
  const typed = (r, t) => r.answers.filter(a => a.type == t).map(a => a.data);
  const ns = await doh(fetchFn, d, "NS");
  const mx = await doh(fetchFn, d, "MX");
  const caa = await doh(fetchFn, d, "CAA");
  const soa = await doh(fetchFn, d, "SOA");
  const txt = {};
  for (const name of [d, `_dmarc.${d}`, `_mta-sts.${d}`, `_smtp._tls.${d}`, ...mail.hosts.map(h => `${h}.${d}`)]) {
    txt[name] = typed(await doh(fetchFn, name, "TXT"), 16).map(unquote);
  }
  return { ns: typed(ns, 2), mx: typed(mx, 15), caa: typed(caa, 257), txt, ad: soa.ad };
}

// ---- Network ---------------------------------------------------------------

/** Days left on the certificate a host presents. */
export function certDaysLeft(host, { now = Date.now(), connect = tls.connect } = {}) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port: 443, servername: host, timeout: 10_000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(Math.floor((Date.parse(cert.valid_to) - now) / 86_400_000));
    });
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("timeout"));
    });
    socket.on("error", reject);
  });
}

async function get(fetchFn, url, { redirect = "manual" } = {}) {
  const f = fetchFn;
  const res = await f(url, { redirect, headers: { "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
  const reader = res.body?.getReader();
  const chunks = [];
  let size = 0;
  // Read at most 256 KiB: enough for any signature, never a whole download.
  while (reader && size < 262_144) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader?.cancel().catch(() => {});
  return { status: res.status, headers: res.headers, body: Buffer.concat(chunks) };
}

/**
 * A redirect to Cloudflare Access's sign-in (a team's *.cloudflareaccess.com):
 * the page is behind Access, so no visitor reads its headers until they have
 * signed in, and Access's own redirect is not the site's to fix.
 */
export function behindAccess(r) {
  const loc = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
  try {
    return !!loc && new URL(loc).protocol == "https:" && new URL(loc).hostname.endsWith(".cloudflareaccess.com");
  } catch {
    return false;
  }
}

/** Follow same-host redirects (at most 3) to the page a visitor ends on. */
async function page(fetchFn, origin, path) {
  let url = new URL(path, origin).href;
  for (let i = 0; i < 4; i++) {
    const r = await get(fetchFn, url);
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc && new URL(loc, url).origin == origin && i < 3) {
      url = new URL(loc, url).href;
      continue;
    }
    return { ...r, url };
  }
}

// ---- The run ---------------------------------------------------------------

/**
 * Run every check. Network calls go through the injected functions, so tests
 * run with none.
 */
export async function audit({ fetchFn = fetch, certDays = certDaysLeft, crtSh = queryCrtSh, now = Date.now(), env = {}, audit: cfg = AUDIT, mail = MAIL, settings = SETTINGS, stsId = null, brands = null } = {}) {
  const findings = [];
  const errors = [];
  const seen = new Set();
  const push = list => {
    for (const f of list) {
      if (!seen.has(f.key)) {
        seen.add(f.key);
        findings.push(f);
      }
    }
  };
  const attempt = async (what, fn) => {
    try {
      await fn();
    } catch (err) {
      errors.push(`${what}: ${err.message}`);
    }
  };
  const list = sites(cfg, settings);
  for (const site of list) {
    const host = new URL(site.origin).hostname;
    for (const path of site.paths) {
      await attempt(`${site.name} ${path}`, async () => {
        const r = await page(fetchFn, site.origin, path);
        if (r.status >= 400) {
          push([finding(`${site.name}:status:${path}`, site.name, "status", "high", `${path} answers HTTP ${r.status}`)]);
        }
        if (!behindAccess(r)) {
          push(headerFindings(site, path, r.headers));
        }
      });
    }
    if (!PRELOADED_TLDS.has(host.split(".").pop())) {
      await attempt(`${site.name} http`, async () => {
        const r = await get(fetchFn, `http://${host}/`);
        const loc = r.headers.get("location") ?? "";
        if (!(r.status >= 300 && r.status < 400 && loc.startsWith("https://"))) {
          push([finding(`${site.name}:http`, site.name, "tls", "medium", `http://${host}/ answers ${r.status} instead of redirecting to https`)]);
        }
      });
    }
    await attempt(`${site.name} certificate`, async () => {
      const days = await certDays(host, { now });
      if (days < cfg.certDays) {
        push([finding(`${site.name}:cert`, site.name, "tls", "high", `${host}'s certificate expires in ${days} days`)]);
      }
    });
    for (const path of cfg.secretPaths) {
      await attempt(`${site.name} ${path}`, async () => {
        const r = await get(fetchFn, new URL(path, site.origin).href);
        if (servesSecret(path, r.status, r.body)) {
          push([finding(`${site.name}:secret:${path}`, site.name, "secrets", "high", `${path} is served with its contents`)]);
        }
      });
    }
    for (const path of site.redirects) {
      await attempt(`${site.name} redirect ${path}`, async () => {
        const url = canaryUrl(site.origin, path);
        const r = await get(fetchFn, url);
        if (toCanary(r.headers.get("location"), url)) {
          push([finding(`${site.name}:open-redirect:${path}`, site.name, "redirects", "high", `${path} redirects to an address given in the query`)]);
        }
      });
    }
    if (site.connect) {
      await attempt(`${site.name} connect`, async () => {
        const u = new URL(site.connect, site.origin);
        for (const [k, v] of Object.entries({ client_id: "nour", response_type: "code", redirect_uri: `https://${CANARY}/auth/callback`, state: "sshield-audit", code_challenge: "A".repeat(43), code_challenge_method: "S256", prompt: "none" })) {
          u.searchParams.set(k, v);
        }
        const r = await get(fetchFn, u.href);
        if (toCanary(r.headers.get("location"), u.href)) {
          push([finding(`${site.name}:open-redirect:connect`, site.name, "redirects", "high", `${site.connect} sends a sign-in answer to a redirect_uri it was not registered with`)]);
        }
      });
    }
  }

  await attempt("mail dns", async () => {
    const dns = await readMailDns(fetchFn, mail);
    let policyOk = null;
    if ((dns.txt[`_mta-sts.${mail.domain}`] ?? []).some(t => /^v=STSv1/i.test(t))) {
      policyOk = await get(fetchFn, `https://mta-sts.${mail.domain}${POLICY_PATH}`).then(
        r => r.status == 200 && /^version: STSv1/m.test(r.body.toString("utf8")),
        () => false,
      );
    }
    push(mailFindings(mail, dns, { stsId, policyOk }));
  });

  const brandDoc = brands ?? JSON.parse(readFileSync(new URL("../crawler/data/brands.json", import.meta.url), "utf8"));
  const brand = brandDoc.brands.find(b => b.id == cfg.lookalikes.brand);
  if (brand) {
    const names = [];
    for (const token of brand.tokens) {
      await attempt(`crt.sh ${token}`, async () => names.push(...(await crtSh(token, { days: cfg.lookalikes.days, now }))));
    }
    push(
      candidatesFromNames(names, [brand]).map(c =>
        finding(`lookalike:${splitHost(c.host).registrable}`, c.host, "lookalikes", "medium", `a new certificate for ${c.host} looks like Saqr Tech (score ${c.lookalike.score})`),
      ),
    );
    if (env.SHIELD_CRAWLER_TOKEN) {
      await attempt("crawler verdicts", async () => {
        const f = fetchFn;
        const res = await f(`${CRAWLER_WORKER}/verdicts.json`, { headers: { authorization: `Bearer ${env.SHIELD_CRAWLER_TOKEN}`, "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        for (const e of (await res.json()).entries ?? []) {
          const host = normalizeHost(e.host);
          const hit = host && bestLookalike(host, [brand]);
          if (hit) {
            push([finding(`verdict:${splitHost(host).registrable}`, host, "lookalikes", "high", `the crawler confirmed ${host} as dangerous, and it looks like Saqr Tech`)]);
          }
        }
      });
    }
  }

  const order = { high: 0, medium: 1, low: 2, info: 3 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.key.localeCompare(b.key));
  return { format: 1, generated: new Date(now).toISOString(), sites: list.map(s => s.name), findings, errors };
}

/** Serious findings this run has that the previous one did not, and findings that went away. */
export function compare(previous, current) {
  const before = new Set((previous?.findings ?? []).map(f => f.key));
  const now = new Set(current.findings.map(f => f.key));
  return {
    regressions: previous ? current.findings.filter(f => SERIOUS.has(f.severity) && !before.has(f.key)) : [],
    resolved: (previous?.findings ?? []).filter(f => !now.has(f.key)),
  };
}

/** The report as Markdown, for latest.md and the run's summary. */
export function markdown(report, diff) {
  const lines = [`# Site audit, ${report.generated.slice(0, 10)}`, "", `Sites: ${report.sites.join(", ")}.`, ""];
  const count = s => report.findings.filter(f => f.severity == s).length;
  lines.push(`Findings: ${count("high")} high, ${count("medium")} medium, ${count("low")} low, ${count("info")} info. New since the last run: ${diff.regressions.length}. Resolved: ${diff.resolved.length}.`, "");
  if (report.findings.length) {
    lines.push("| Severity | Where | Check | Finding |", "| --- | --- | --- | --- |");
    for (const f of report.findings) {
      lines.push(`| ${f.severity} | ${f.site} | ${f.check} | ${f.message.replace(/\|/g, "\\|")} |`);
    }
    lines.push("");
  }
  if (report.errors.length) {
    lines.push("Checks that could not run:", "", ...report.errors.map(e => `- ${e}`), "");
  }
  return lines.join("\n");
}

// ---- Issues ----------------------------------------------------------------

const marker = key => `<!-- site-audit:${key} -->`;

export function issueBody(f) {
  return `${marker(f.key)}\n${f.message}.\n\nWhere: ${f.site}. Check: ${f.check}. Severity: ${f.severity}.\n\nFound by tools/site-audit.mjs; SaqrCorp/SShield-Extended's docs/SECURITY-BASELINE.md says what each check means. This issue is edited by the daily run and closed when the finding goes away.`;
}

/**
 * Keep one issue per serious finding: open it, edit its body when the text
 * changes, close it when the finding is gone. Never comments.
 */
export async function syncIssues(report, { token, repo, fetchFn = fetch, label = "site-audit" }) {
  const f = fetchFn;
  const gh = async (method, path, body) => {
    const res = await f(`https://api.github.com/repos/${repo}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": UA, "x-github-api-version": "2022-11-28" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`GitHub ${method} ${path}: HTTP ${res.status}`);
    return res.status == 204 ? null : res.json();
  };
  const open = (await gh("GET", `/issues?labels=${label}&state=open&per_page=100`)).filter(i => !i.pull_request);
  const byKey = new Map(open.map(i => [/<!-- site-audit:(.+?) -->/.exec(i.body ?? "")?.[1], i]));
  const done = { opened: 0, edited: 0, closed: 0 };
  const wanted = report.findings.filter(x => SERIOUS.has(x.severity));
  for (const x of wanted) {
    const body = issueBody(x);
    const have = byKey.get(x.key);
    if (!have) {
      await gh("POST", "/issues", { title: `Site audit: ${x.message}`.slice(0, 200), body, labels: [label] });
      done.opened++;
    } else if (have.body != body) {
      await gh("PATCH", `/issues/${have.number}`, { body });
      done.edited++;
    }
  }
  const keys = new Set(wanted.map(x => x.key));
  for (const [key, issue] of byKey) {
    if (key && !keys.has(key)) {
      await gh("PATCH", `/issues/${issue.number}`, { state: "closed", state_reason: "completed", body: `${issue.body}\n\nResolved: not found on ${report.generated.slice(0, 10)}.` });
      done.closed++;
    }
  }
  return done;
}

// ---- Command line ----------------------------------------------------------

export async function main(argv = process.argv.slice(2), { env = process.env, log = console.log, run = audit } = {}) {
  const at = argv.indexOf("--out");
  const out = at >= 0 ? argv[at + 1] : null;
  let previous = null;
  if (out) {
    try {
      previous = JSON.parse(readFileSync(join(out, "latest.json"), "utf8"));
    } catch {
      previous = null;
    }
  }
  const { stsRecord } = await import("../mail/mta-sts/policy.mjs");
  const stsId = (await stsRecord()).split("id=")[1];
  const report = await run({ env, stsId });
  const diff = compare(previous, report);
  const md = markdown(report, diff);
  log(md);
  if (out) {
    mkdirSync(join(out, "reports"), { recursive: true });
    const json = `${JSON.stringify(report, null, 1)}\n`;
    writeFileSync(join(out, "latest.json"), json);
    writeFileSync(join(out, "latest.md"), `${md}\n`);
    writeFileSync(join(out, "reports", `${report.generated.slice(0, 10)}.json`), json);
  }
  if (env.GITHUB_STEP_SUMMARY) {
    writeFileSync(env.GITHUB_STEP_SUMMARY, `${md}\n`, { flag: "a" });
  }
  if (argv.includes("--issues")) {
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPOSITORY) {
      throw new Error("--issues needs GITHUB_TOKEN and GITHUB_REPOSITORY");
    }
    const done = await syncIssues(report, { token: env.GITHUB_TOKEN, repo: env.GITHUB_REPOSITORY });
    log(`Issues: ${done.opened} opened, ${done.edited} edited, ${done.closed} closed.`);
  }
  for (const r of diff.regressions) {
    log(`REGRESSION ${r.severity} ${r.key}: ${r.message}`);
  }
  return diff.regressions.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) == process.argv[1]) {
  main().then(
    code => process.exit(code),
    err => {
      console.error(`site-audit: ${err.message}`);
      process.exit(1);
    },
  );
}
