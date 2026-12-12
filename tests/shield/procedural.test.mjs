/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Procedural hiding rules: parsing with no DOM, and applying on a small fake
// document. Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  apply,
  fromEngineJSON,
  isProcedural,
  parse,
  select,
  textMatcher,
} from "../../components/sadimshield/SadimShieldProcedural.sys.mjs";

test("parse splits the CSS start, the operators and the action", () => {
  assert.deepEqual(parse("div.ad:has-text(Sponsored):upward(2):remove()"), {
    css: "div.ad",
    steps: [
      { op: "has-text", arg: "Sponsored" },
      { op: "upward", arg: "2" },
    ],
    action: { type: "remove", arg: "" },
  });
  assert.deepEqual(parse("article:-abp-contains(/promo/i) > .x"), {
    css: "article",
    steps: [
      { op: "has-text", arg: "/promo/i" },
      { op: "css", arg: " > .x" },
    ],
    action: null,
  });
  assert.deepEqual(parse(".a:has(.b)"), { css: ".a:has(.b)", steps: [], action: null });
  assert.deepEqual(parse(":xpath(//div[@id])").css, "");
  assert.deepEqual(parse(":has-text(x)").css, "*");
});

test("parse refuses what it cannot apply whole", () => {
  assert.equal(parse(""), null);
  assert.equal(parse("div:has-text(open"), null, "unclosed");
  assert.equal(parse("div:remove():has-text(x)"), null, "an action must end the rule");
  assert.equal(parse(".a:has(.b:has-text(x))"), null, "a procedural :has()");
  assert.equal(parse("div:style(color: red } body { x: y)"), null, "a style that closes the block");
  assert.equal(parse("div:style(background: url(https://x.example/))"), null, "a style that loads");
  assert.ok(parse("div:has-text(a (b) c)"), "nested parentheses");
  assert.ok(parse('div:has-text(")")'), "a quoted parenthesis");
});

test("isProcedural tells native CSS from operators", () => {
  assert.equal(isProcedural(".ad"), false);
  assert.equal(isProcedural(".a:has(.b)"), false);
  assert.equal(isProcedural(".a:not(.b)"), false);
  assert.equal(isProcedural(".a:has-text(x)"), true);
  assert.equal(isProcedural(".a:remove()"), true);
  assert.equal(isProcedural(".a:has-text(open"), false, "unparseable rules are skipped");
});

test("textMatcher reads text and /regex/flags", () => {
  assert.ok(textMatcher("Ad")("An Ad here"));
  assert.ok(!textMatcher("ad")("An Ad here"));
  assert.ok(textMatcher("/^an ad/i")("An Ad here"));
  assert.ok(textMatcher('"quoted"')("a quoted word"));
  assert.equal(textMatcher("/(/"), null, "a broken regex matches nothing");
});

test("fromEngineJSON reads adblock-rust's procedural actions", () => {
  const json = o => JSON.stringify(o);
  assert.deepEqual(
    fromEngineJSON(
      json({
        selector: [
          { type: "css-selector", arg: "div.post" },
          { type: "has-text", arg: "Sponsored" },
        ],
        action: { type: "remove" },
      })
    ),
    parse("div.post:has-text(Sponsored):remove()")
  );
  assert.deepEqual(
    fromEngineJSON(json({ selector: [{ type: "css-selector", arg: ".x" }], action: { type: "style", arg: "opacity: 0" } })),
    parse(".x:style(opacity: 0)")
  );
  assert.equal(fromEngineJSON("{"), null);
  assert.equal(fromEngineJSON(json({ selector: "x" })), null);
  assert.equal(fromEngineJSON(json({ selector: [{ type: "matches-path", arg: "/a" }] })), null, "unsupported");
  assert.equal(fromEngineJSON(json({ selector: [{ type: "css-selector", arg: ".x" }], action: { type: "eval" } })), null);
});

// A document small enough to write by hand: elements with tags, classes,
// text and a parent, and querySelectorAll for "tag", ".class" and "*".
class FakeElement {
  constructor(tag, { cls = [], text = "", parent = null } = {}) {
    this.nodeType = 1;
    this.tag = tag;
    this.classList = new Set(cls);
    this.classList.contains = this.classList.has;
    this.classList.remove = this.classList.delete;
    this.ownText = text;
    this.parentElement = parent;
    this.children = [];
    this.attrs = new Map();
    this.removed = false;
    this.props = new Map();
    this.style = {
      setProperty: (name, value, priority) => this.props.set(name, [value, priority]),
      getPropertyPriority: name => this.props.get(name)?.[1] ?? "",
    };
    parent?.children.push(this);
  }
  get textContent() {
    return this.ownText + this.children.map(c => c.textContent).join("");
  }
  get attributes() {
    return [...this.attrs].map(([name, value]) => ({ name, value }));
  }
  hasAttribute(n) {
    return this.attrs.has(n);
  }
  removeAttribute(n) {
    this.attrs.delete(n);
  }
  remove() {
    this.removed = true;
  }
  matches(sel) {
    return sel == "*" || sel == this.tag || (sel.startsWith(".") && this.classList.has(sel.slice(1)));
  }
  closest(sel) {
    let e = this;
    while (e && !e.matches(sel)) {
      e = e.parentElement;
    }
    return e;
  }
  descendants() {
    return this.children.flatMap(c => [c, ...c.descendants()]);
  }
  querySelectorAll(sel) {
    if (sel == "!!") {
      throw new Error("bad selector");
    }
    return this.descendants().filter(e => e.matches(sel.replace(/^:scope\s+/, "")));
  }
}

function page() {
  const html = new FakeElement("html");
  const body = new FakeElement("body", { parent: html });
  const feed = new FakeElement("section", { cls: ["feed"], parent: body });
  const card1 = new FakeElement("div", { cls: ["card"], parent: feed });
  const label1 = new FakeElement("span", { text: "Sponsored", parent: card1 });
  const card2 = new FakeElement("div", { cls: ["card"], parent: feed });
  new FakeElement("span", { text: "News", parent: card2 });
  const doc = { documentElement: html, body, defaultView: {}, querySelectorAll: s => html.querySelectorAll(s) };
  return { doc, feed, card1, card2, label1 };
}

test("select and apply hide, remove and restyle only what matches", () => {
  const { doc, card1, card2, label1, feed } = page();
  assert.deepEqual(select(doc, parse("div:has-text(Sponsored)")), [card1]);
  assert.deepEqual(select(doc, parse("span:has-text(Sponsored):upward(1)")), [card1]);
  assert.deepEqual(select(doc, parse("span:has-text(Sponsored):upward(.feed)")), [feed]);
  assert.deepEqual(select(doc, parse("span:upward(9)")), [], "never above the page");
  assert.deepEqual(select(doc, parse("div:min-text-length(5) span")), [label1], "News is too short");
  assert.deepEqual(select(doc, parse("!!:has-text(x)")), [], "a bad selector selects nothing");

  assert.equal(apply(doc, [parse("div:has-text(Sponsored)")]), 1);
  assert.deepEqual(card1.props.get("display"), ["none", "important"]);
  assert.equal(apply(doc, [parse("div:has-text(Sponsored)")]), 0, "already hidden");
  assert.equal(card2.props.size, 0);

  assert.equal(apply(doc, [parse("span:has-text(News):remove()")]), 1);
  assert.ok(card2.children[0].removed);

  assert.equal(apply(doc, [parse("div:has-text(News):style(opacity: 0 !important; color: red)")]), 1);
  assert.deepEqual(card2.props.get("opacity"), ["0", "important"]);

  card2.attrs.set("data-ad", "1");
  card2.classList.add("promo");
  assert.equal(apply(doc, [parse("div:has-text(News):remove-attr(data-ad)")]), 1);
  assert.equal(apply(doc, [parse("div:has-text(News):remove-attr(data-ad)")]), 0);
  assert.equal(apply(doc, [parse("div:matches-attr(/^data/):remove-class(promo)")]), 0, "the attribute is gone");
  assert.equal(apply(doc, [parse("div:has-text(News):remove-class(promo)")]), 1);
  assert.ok(!card2.classList.has("promo"));
});
