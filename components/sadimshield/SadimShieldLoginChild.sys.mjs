/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The look-alike warning in a page (docs/SHIELD.md section 12.7): tells the
 * parent when a top-level page shows a field for a password or a card number.
 * It sends a bare message with no data. The parent reads the page's address
 * itself, so a page cannot name another host, and it decides everything else.
 *
 * Fields that appear late (a sign-in form that a script draws) are caught by
 * a throttled observer that stops after WATCH_MS. Frames are not watched: the
 * actor is registered for top-level pages only.
 */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

const WATCH_MS = 20000;
const DEBOUNCE_MS = 400;
// Inputs looked at per pass; a page with more is not a sign-in page.
const MAX_INPUTS = 300;

const SENSITIVE = 'input[type="password" i], input[autocomplete~="cc-number" i], input[autocomplete~="cc-csc" i], input[autocomplete~="cc-exp" i]';
const CARD_NAME = /(?:card|cc)[-_ ]?(?:num|number|no)(?![a-z])|cvv|cvc/i;

function visible(el) {
  if (el.disabled || el.type == "hidden") {
    return false;
  }
  return el.checkVisibility ? el.checkVisibility({ checkVisibilityCSS: true }) : true;
}

/** Does the document ask for a password or a card number? */
export function asksForSecret(doc) {
  let seen = 0;
  for (const el of doc.querySelectorAll("input")) {
    if (++seen > MAX_INPUTS) {
      break;
    }
    const sensitive = el.matches(SENSITIVE) || (/^(?:text|tel|number)$/i.test(el.type) && CARD_NAME.test(`${el.name} ${el.id}`));
    if (sensitive && visible(el)) {
      return true;
    }
  }
  return false;
}

export class SadimShieldLoginChild extends JSWindowActorChild {
  #sent = false;
  #observer = null;
  #debounce = null;
  #stop = null;

  handleEvent(event) {
    if (event.type == "DOMContentLoaded" && event.target == this.document) {
      this.#start();
    }
  }

  #start() {
    if (this.#sent || this.#observer) {
      return;
    }
    const doc = this.document;
    if (this.#look(doc)) {
      return;
    }
    const win = doc.defaultView;
    this.#observer = new win.MutationObserver(() => {
      if (!this.#debounce) {
        this.#debounce = lazy.setTimeout(() => {
          this.#debounce = null;
          this.#look(doc);
        }, DEBOUNCE_MS);
      }
    });
    // A field hidden at load can be revealed by an attribute change (style,
    // class, hidden) or become eligible (type, name), so watch those too; the
    // debounce and the deadline bound the work as before.
    this.#observer.observe(doc.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class", "hidden", "type", "name", "id"],
    });
    this.#stop = lazy.setTimeout(() => this.#end(), WATCH_MS);
  }

  #look(doc) {
    if (this.#sent || !asksForSecret(doc)) {
      return false;
    }
    this.#sent = true;
    this.#end();
    this.sendAsyncMessage("Lookalike");
    return true;
  }

  #end() {
    this.#observer?.disconnect();
    this.#observer = null;
    lazy.clearTimeout(this.#debounce);
    lazy.clearTimeout(this.#stop);
    this.#debounce = this.#stop = null;
  }

  didDestroy() {
    this.#end();
  }
}
