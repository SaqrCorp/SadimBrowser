import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { cleanLink, validateRules } from "../lib/SadimCleanLink.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const shipped = JSON.parse(readFileSync(join(REPO, "homepage/lib/clean-link-rules.json"), "utf8"));

test("the shipped rules file validates, and a rule with no parameters does not", () => {
  assert.equal(validateRules(shipped).ok, true, validateRules(shipped).error);
  assert.equal(validateRules({ rules: [{ match: "*", params: [] }] }).ok, false);
  assert.equal(validateRules({ rules: [{ match: "*" }] }).ok, false);
  assert.equal(validateRules({ rules: [{ params: ["utm_source"] }] }).ok, false);
  assert.equal(validateRules({ rules: [{ match: "a b", params: ["x"] }] }).ok, false);
  assert.equal(validateRules({ rules: [{ match: "*", params: ["a=b"] }] }).ok, false);
  assert.equal(validateRules({}).ok, false);
  assert.equal(validateRules(null).ok, false);
});

test("a tagged link loses its tags and nothing else", () => {
  const tagged = "https://example.com/page?utm_source=news&id=42&utm_medium=email#part";
  assert.equal(cleanLink(tagged, shipped), "https://example.com/page?id=42#part");
});

test("an Arabic query keeps its own spelling, byte for byte", () => {
  // The whole reason the query is edited as text: a parser would re-encode the search term, and the link would come
  // back in a different spelling from the one the site wrote.
  const arabic = "https://example.com/search?q=%D8%B3%D8%AF%D9%8A%D9%85+%D8%A8%D8%AD%D8%AB&utm_source=x";
  assert.equal(cleanLink(arabic, shipped), "https://example.com/search?q=%D8%B3%D8%AF%D9%8A%D9%85+%D8%A8%D8%AD%D8%AB");
  const literal = "https://example.com/search?q=سديم بحث&utm_source=x";
  assert.equal(cleanLink(literal, shipped), "https://example.com/search?q=سديم بحث");
});

test("a link with nothing to drop is returned as the same string, not a rebuilt one", () => {
  for (const link of [
    "https://example.com/",
    "https://example.com/page?id=42",
    "https://example.com/page?id=42&x=1",
    "https://example.com/page#frag?utm_source=x",
    "not a url",
    "",
  ]) {
    assert.equal(cleanLink(link, shipped), link);
  }
});

test("every parameter going leaves a bare link, with the fragment kept", () => {
  assert.equal(cleanLink("https://example.com/p?utm_source=a&utm_medium=b#top", shipped), "https://example.com/p#top");
});

test("rules that do not validate strip nothing at all", () => {
  const link = "https://example.com/p?utm_source=a&id=1";
  assert.equal(cleanLink(link, { rules: [{ match: "*", params: [] }] }), link);
  assert.equal(cleanLink(link, { rules: "nonsense" }), link);
  assert.equal(cleanLink(link, null), link);
});

test("a host rule applies to that host and its subdomains, and to nobody else", () => {
  const rules = { rules: [{ match: "youtube.com", params: ["feature"] }] };
  assert.equal(cleanLink("https://youtube.com/watch?v=1&feature=share", rules), "https://youtube.com/watch?v=1");
  assert.equal(cleanLink("https://www.youtube.com/watch?v=1&feature=share", rules), "https://www.youtube.com/watch?v=1");
  assert.equal(cleanLink("https://notyoutube.com/watch?v=1&feature=share", rules), "https://notyoutube.com/watch?v=1&feature=share");
  const sub = { rules: [{ match: "*.example.com", params: ["ref"] }] };
  assert.equal(cleanLink("https://a.example.com/p?ref=1&id=2", sub), "https://a.example.com/p?id=2");
  assert.equal(cleanLink("https://example.com/p?ref=1&id=2", sub), "https://example.com/p?ref=1&id=2");
});

test("a key that cannot be read is kept, and an empty parameter is dropped with the rest", () => {
  assert.equal(cleanLink("https://example.com/p?bad%ZZ=1&utm_source=x", shipped), "https://example.com/p?bad%ZZ=1");
  assert.equal(cleanLink("https://example.com/p?&&utm_source=x&", shipped), "https://example.com/p");
});
