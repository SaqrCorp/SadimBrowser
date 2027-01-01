/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Hiding rules a style sheet cannot express: `:has-text()`, `:upward()`,
 * `:xpath()` and the rest, plus the actions `:remove()`, `:style()`,
 * `:remove-attr()` and `:remove-class()`. Parsing has no browser API, so
 * Node tests it (test/procedural.test.mjs); `apply` takes a document.
 * SadimShieldChild.sys.mjs runs it on each page that has such rules.
 *
 * A rule this file cannot parse is skipped, never applied in part.
 */

const OPERATORS = new Set([
  "has-text",
  "-abp-contains",
  "upward",
  "xpath",
  "min-text-length",
  "matches-css",
  "matches-css-before",
  "matches-css-after",
  "matches-attr",
  "-abp-has",
  "has",
  "not",
]);
const ACTIONS = new Set(["remove", "style", "remove-attr", "remove-class"]);

/** The index of the parenthesis that closes the one at `open`. */
function closing(text, open) {
  let depth = 0;
  let quote = "";
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c == "\\") {
        i++;
      } else if (c == quote) {
        quote = "";
      }
      continue;
    }
    if (c == '"' || c == "'") {
      quote = c;
    } else if (c == "(") {
      depth++;
    } else if (c == ")") {
      depth--;
      if (!depth) {
        return i;
      }
    }
  }
  return -1;
}

/** A `/regex/flags` argument as a RegExp, or text to look for. */
export function textMatcher(arg) {
  const m = /^\/(.+)\/([imsu]*)$/.exec(arg);
  if (m) {
    try {
      const re = new RegExp(m[1], m[2]);
      return text => re.test(text);
    } catch {
      return null;
    }
  }
  const needle = arg.replace(/^(["'])(.*)\1$/, "$2");
  return text => text.includes(needle);
}

/**
 * Parse one rule into a CSS start and a chain of operators.
 *
 * @param {string} rule e.g. `div.ad:has-text(Sponsored):upward(2):remove()`
 * @returns {{css: string, steps: {op: string, arg: string}[],
 *   action: {type: string, arg: string}|null}|null}
 */
export function parse(rule) {
  const text = rule.trim();
  if (!text) {
    return null;
  }
  const steps = [];
  let action = null;
  let css = "";
  let i = 0;
  let pendingCss = "";
  while (i < text.length) {
    const m = /^:([-a-z]+)\(/.exec(text.slice(i));
    if (m && (OPERATORS.has(m[1]) || ACTIONS.has(m[1]))) {
      const open = i + m[0].length - 1;
      const close = closing(text, open);
      if (close < 0) {
        return null;
      }
      const arg = text.slice(open + 1, close).trim();
      const name = m[1];
      if (ACTIONS.has(name)) {
        // An action ends the rule.
        if (close != text.length - 1) {
          return null;
        }
        action = { type: name, arg };
        i = close + 1;
        continue;
      }
      if (name == "has" || name == "not" || name == "-abp-has") {
        // Native CSS when the argument is plain CSS; otherwise unsupported.
        const inner = parse(arg);
        if (!inner || inner.steps.length || inner.action) {
          return null;
        }
        pendingCss += `:${name == "-abp-has" ? "has" : name}(${arg})`;
        i = close + 1;
        continue;
      }
      if (!steps.length) {
        css += pendingCss;
      } else if (pendingCss.trim()) {
        // Two operators in a row have no CSS between them.
        steps.push({ op: "css", arg: pendingCss });
      }
      pendingCss = "";
      steps.push({ op: name == "-abp-contains" ? "has-text" : name, arg });
      i = close + 1;
      continue;
    }
    pendingCss += text[i];
    i++;
  }
  if (!steps.length) {
    css += pendingCss;
  } else if (pendingCss.trim()) {
    steps.push({ op: "css", arg: pendingCss });
  }
  css = css.trim();
  if (!css && steps[0]?.op != "xpath") {
    css = "*";
  }
  if (action?.type == "style" && /[{}<>]|url\s*\(|expression\s*\(/i.test(action.arg)) {
    return null;
  }
  return { css, steps, action };
}

/** Whether a selector needs this file: it has an operator or an action. */
export function isProcedural(rule) {
  const parsed = parse(rule);
  return !!parsed && (parsed.steps.length > 0 || parsed.action !== null);
}

function cssValueMatcher(arg) {
  const at = arg.indexOf(":");
  if (at < 1) {
    return null;
  }
  const property = arg.slice(0, at).trim();
  const match = textMatcher(arg.slice(at + 1).trim());
  return match && { property, match };
}

function upwardFrom(node, arg, n) {
  if (Number.isInteger(n) && n > 0 && n < 256) {
    let up = node;
    for (let k = 0; k < n && up; k++) {
      up = up.parentElement;
    }
    return up;
  }
  if (!arg) {
    return null;
  }
  return node.parentElement?.closest(arg) ?? null;
}

function matchesCss({ nodes, step, out, win }) {
  const m = cssValueMatcher(step.arg);
  const pseudo = step.op.endsWith("before")
    ? "::before"
    : step.op.endsWith("after")
      ? "::after"
      : null;
  for (const node of nodes) {
    if (m && m.match(win.getComputedStyle(node, pseudo).getPropertyValue(m.property))) {
      out.add(node);
    }
  }
}

// One handler per step, so the dispatcher is a lookup and each step reads its
// argument in one place. A step this file does not know adds nothing.
const STEPS = {
  css({ nodes, step, out }) {
    const sel = step.arg.trim();
    for (const node of nodes) {
      // A descendant or child combinator continues from the matches.
      // Sibling combinators would leave the subtree; they match nothing.
      for (const found of node.querySelectorAll(`:scope ${sel}`)) {
        out.add(found);
      }
    }
  },
  "has-text"({ nodes, step, out }) {
    const match = textMatcher(step.arg);
    for (const node of nodes) {
      if (match && match(node.textContent)) {
        out.add(node);
      }
    }
  },
  "min-text-length"({ nodes, step, out }) {
    const n = Number(step.arg);
    for (const node of nodes) {
      if (node.textContent.length >= n) {
        out.add(node);
      }
    }
  },
  upward({ doc, nodes, step, out }) {
    const n = Number(step.arg);
    for (const node of nodes) {
      const up = upwardFrom(node, step.arg, n);
      if (up && up != doc.documentElement && up != doc.body) {
        out.add(up);
      }
    }
  },
  xpath({ doc, nodes, step, out, win }) {
    for (const node of nodes) {
      const result = doc.evaluate(
        step.arg,
        node,
        null,
        win.XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
        null
      );
      for (let k = 0; k < result.snapshotLength; k++) {
        const found = result.snapshotItem(k);
        if (found.nodeType == 1) {
          out.add(found);
        }
      }
    }
  },
  "matches-css": matchesCss,
  "matches-css-before": matchesCss,
  "matches-css-after": matchesCss,
  "matches-attr"({ nodes, step, out }) {
    const at = step.arg.indexOf("=");
    const nameMatch = textMatcher(at < 0 ? step.arg : step.arg.slice(0, at));
    const valueMatch = at < 0 ? () => true : textMatcher(step.arg.slice(at + 1));
    for (const node of nodes) {
      for (const attr of node.attributes) {
        if (nameMatch?.(attr.name) && valueMatch?.(attr.value)) {
          out.add(node);
          break;
        }
      }
    }
  },
};

function runStep(doc, nodes, step) {
  const out = new Set();
  STEPS[step.op]?.({ doc, nodes, step, out, win: doc.defaultView });
  return [...out];
}

/** The elements a parsed rule selects in a document. */
export function select(doc, parsed) {
  let nodes;
  if (parsed.steps[0]?.op == "xpath" && !parsed.css) {
    nodes = [doc];
  } else {
    try {
      nodes = [...doc.querySelectorAll(parsed.css)];
    } catch {
      return [];
    }
  }
  for (const step of parsed.steps) {
    if (!nodes.length) {
      break;
    }
    try {
      nodes = runStep(doc, nodes, step);
    } catch {
      return [];
    }
  }
  return nodes.filter(n => n.nodeType == 1);
}

/**
 * Apply parsed rules to a document once. Returns how many elements changed.
 * Hiding uses an inline `display: none !important`, so a page's own style
 * cannot show the element again without removing the attribute.
 */
export function apply(doc, rules) {
  let changed = 0;
  for (const parsed of rules) {
    for (const node of select(doc, parsed)) {
      const action = parsed.action;
      if (!action) {
        if (node.style.getPropertyPriority("display") != "important") {
          node.style.setProperty("display", "none", "important");
          changed++;
        }
      } else if (action.type == "remove") {
        node.remove();
        changed++;
      } else if (action.type == "style") {
        for (const decl of action.arg.split(";")) {
          const at = decl.indexOf(":");
          if (at > 0) {
            const value = decl.slice(at + 1).replace(/!important/i, "").trim();
            node.style.setProperty(decl.slice(0, at).trim(), value, "important");
          }
        }
        changed++;
      } else if (action.type == "remove-attr") {
        if (node.hasAttribute(action.arg)) {
          node.removeAttribute(action.arg);
          changed++;
        }
      } else if (action.type == "remove-class") {
        if (node.classList.contains(action.arg)) {
          node.classList.remove(action.arg);
          changed++;
        }
      }
    }
  }
  return changed;
}

/**
 * adblock-rust's procedural actions are JSON: {"selector": [{"type":
 * "css-selector", "arg": "..."}], "action": {"type": "remove"}}. Turn one
 * into a parsed rule, or null.
 */
export function fromEngineJSON(json) {
  let filter;
  try {
    filter = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(filter?.selector)) {
    return null;
  }
  const names = {
    "css-selector": "",
    "has-text": "has-text",
    "matches-attr": "matches-attr",
    "matches-css": "matches-css",
    "matches-css-before": "matches-css-before",
    "matches-css-after": "matches-css-after",
    "matches-path": null,
    "min-text-length": "min-text-length",
    upward: "upward",
    xpath: "xpath",
  };
  let text = "";
  for (const part of filter.selector) {
    const name = names[part?.type];
    if (name === undefined || name === null) {
      return null;
    }
    text += name ? `:${name}(${part.arg})` : part.arg;
  }
  const action = filter.action;
  if (action) {
    const arg = typeof action.arg == "string" ? action.arg : "";
    if (!ACTIONS.has(action.type)) {
      return null;
    }
    text += `:${action.type}(${arg})`;
  }
  return parse(text);
}
