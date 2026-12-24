/**
 * Clean link: the parameters a link carries for someone else, dropped from a link copied out of Sadim.
 *
 * The rules are data, not code (dev2.5 row ذ1): `clean-link-rules.json` ships beside this file, and the shape is
 * checked here before anything is applied, the way Miniflux checks its rewrite rules before it rewrites a URL
 * (`IsValidURLRewriteRules` / `RewriteEntryURL`, internal/reader/rewrite/url_rewrite.go at 64a07c4). A file that does
 * not parse, or a rule that does not make sense, means nothing is stripped: a copied link that still carries a tag is
 * a small annoyance, and a copied link that lost the thing it pointed at is a broken link.
 *
 * The query is edited as text. It is never parsed and re-serialised, because `URLSearchParams` re-encodes what it
 * reads: an Arabic search term, a plus that means a space, a percent-escape someone else wrote, all come back in a
 * different spelling, and a link that changes when it was not asked to is not a clean link.
 */

/** Every rule is `{ match, params }`: a host to apply to, and the query parameters to drop from it. */
export function validateRules(rules) {
  if (!rules || !Array.isArray(rules.rules)) {
    return { ok: false, error: "the rules file has no rules array" };
  }
  for (const [index, rule] of rules.rules.entries()) {
    const at = `rule ${index + 1}`;
    if (!rule || typeof rule !== "object") {
      return { ok: false, error: `${at} is not an object` };
    }
    if (typeof rule.match !== "string" || !rule.match.trim()) {
      return { ok: false, error: `${at} has no match` };
    }
    if (rule.match !== "*" && !/^[a-z0-9.*-]+$/i.test(rule.match)) {
      return { ok: false, error: `${at} matches on something that is not a host` };
    }
    if (!Array.isArray(rule.params) || !rule.params.length) {
      return { ok: false, error: `${at} drops nothing` };
    }
    for (const param of rule.params) {
      if (typeof param !== "string" || !param.trim()) {
        return { ok: false, error: `${at} has a parameter that is not a name` };
      }
      // A parameter name is written as it appears in a query, and `=` or `&` in one would mean the rule is not a name.
      if (/[=&#?\s]/.test(param)) {
        return { ok: false, error: `${at} has a parameter name that is not one: ${param}` };
      }
    }
  }
  return { ok: true };
}

/** Does this rule apply to this host? `*` is every host; `*.example.com` is that domain and its subdomains. */
function applies(rule, host) {
  if (rule.match === "*") {
    return true;
  }
  const match = rule.match.toLowerCase().replace(/^\./, "");
  const name = host.toLowerCase();
  if (match.startsWith("*.")) {
    const tail = match.slice(1);
    return name.endsWith(tail);
  }
  return name === match || name.endsWith(`.${match}`);
}

/** The parameter names a link on this host loses: every rule that applies, in file order. */
function namesFor(host, rules) {
  const names = new Set();
  for (const rule of rules.rules) {
    if (applies(rule, host)) {
      for (const param of rule.params) {
        names.add(param.toLowerCase());
      }
    }
  }
  return names;
}

/**
 * The link without the parameters the rules name, or the link itself when nothing applies, when the rules do not
 * validate, or when the link is not one we can take apart with certainty. A fragment is never touched: it is part of
 * what the link points at.
 */
export function cleanLink(link, rules) {
  if (typeof link !== "string") {
    return link;
  }
  if (!validateRules(rules).ok) {
    return link;
  }
  const hash = link.indexOf("#");
  const beforeHash = hash === -1 ? link : link.slice(0, hash);
  const fragment = hash === -1 ? "" : link.slice(hash);
  const mark = beforeHash.indexOf("?");
  if (mark === -1) {
    return link;
  }
  const head = beforeHash.slice(0, mark);
  const query = beforeHash.slice(mark + 1);
  let host;
  try {
    host = new URL(head).hostname;
  } catch {
    return link;
  }
  if (!host) {
    return link;
  }
  const names = namesFor(host, rules);
  if (!names.size) {
    return link;
  }
  const kept = query.split("&").filter(part => {
    if (!part) {
      return false;
    }
    const key = part.split("=")[0];
    let decoded = key;
    try {
      decoded = decodeURIComponent(key);
    } catch {
      // A key we cannot read is a key we cannot match: keep it.
      return true;
    }
    return !names.has(decoded.toLowerCase());
  });
  if (kept.length === query.split("&").filter(Boolean).length) {
    return link;
  }
  return kept.length ? `${head}?${kept.join("&")}${fragment}` : `${head}${fragment}`;
}
