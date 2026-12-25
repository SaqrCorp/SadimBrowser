// A built page, read as data, so a test can say what a reader gets instead of
// matching the markup that happens to carry it. This parses the site's own
// generated markup with regular expressions, which is safe here and only here:
// the input is written by site/lib/pages.mjs, not by strangers. Anything that
// must survive arbitrary HTML belongs in the browser checks, not in this file.

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: "\u00a0" };

const decode = (s) => s.replace(/&(#?\w+);/g, (whole, name) => ENTITIES[name] ?? whole);

const text = (s) => decode(s.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

const attributes = (source) =>
  Object.fromEntries(
    [...source.matchAll(/([a-zA-Z-][\w:-]*)(?:="([^"]*)")?/g)].map(([, name, value]) => [name.toLowerCase(), decode(value ?? "")]),
  );

const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))].map(([, attrs]) => attributes(attrs));

export function page(html) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? html;
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  const root = attributes(html.match(/<html\b([^>]*)>/i)?.[1] ?? "");

  const metas = tags(head, "meta");
  const meta = Object.fromEntries(metas.filter((m) => m.name && m.content !== undefined).map((m) => [m.name, m.content]));
  const og = Object.fromEntries(metas.filter((m) => m.property && m.content !== undefined).map((m) => [m.property, m.content]));

  const links = tags(html, "link").map((l) => ({ href: l.href ?? "", rel: l.rel ?? "", hreflang: l.hreflang ?? "" }));
  const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(([, attrs, inner]) => {
    const a = attributes(attrs);
    return { href: a.href ?? "", hreflang: a.hreflang ?? "", rel: a.rel ?? "", text: text(inner) };
  });

  const headings = [...html.matchAll(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi)].map(([, level, attrs, inner]) => ({
    level: Number(level),
    text: text(inner),
    id: attributes(attrs).id ?? "",
  }));

  const images = tags(html, "img").map((i) => ({
    src: i.src ?? "",
    alt: i.alt === undefined ? null : i.alt,
    width: i.width === undefined ? null : Number(i.width),
    height: i.height === undefined ? null : Number(i.height),
    loading: i.loading ?? "",
  }));

  const jsonld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)].map(([, json]) => JSON.parse(json));

  return {
    lang: root.lang ?? "",
    dir: root.dir ?? "",
    title: text(head.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? ""),
    description: meta.description ?? "",
    canonical: links.find((l) => l.rel === "canonical")?.href ?? "",
    alternates: links.filter((l) => l.rel === "alternate" && l.hreflang).map((l) => ({ hreflang: l.hreflang, href: l.href })),
    meta,
    og,
    headings,
    images,
    links: anchors,
    jsonld,
    scripts: tags(html, "script").map((s) => s.src).filter(Boolean),
    bodyClass: attributes(html.match(/<body\b([^>]*)>/i)?.[1] ?? "").class ?? "",
    body,
  };
}
