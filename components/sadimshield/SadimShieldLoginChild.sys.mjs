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
  checkPasswordRules: "moz-src:///browser/components/sadimshield/accounts/password.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

// A form that asks for a new password: two password fields, or one that says so.
// A sign-in form with one password field is left alone - a person who already
// has an account cannot act on "that password is weak" while signing in.
const NEW_PASSWORD = 'input[type="password" i][autocomplete~="new-password" i]';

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

  #submit = null;

  handleEvent(event) {
    if (event.type == "DOMContentLoaded" && event.target == this.document) {
      this.#start();
      this.#watchSubmits();
    }
  }

  /**
   * A weak password on a sign-up form is worth one bar. The rules run here, in
   * the page's own process, and only the reason crosses: the password does not
   * leave this process at all (accounts/password.mjs).
   */
  #watchSubmits() {
    const doc = this.document;
    this.#submit = event => {
      let form = event.target;
      if (!form?.querySelectorAll) {
        return;
      }
      const fields = [...form.querySelectorAll('input[type="password" i]')];
      const asksForNew = fields.length > 1 || !!form.querySelector(NEW_PASSWORD);
      if (!asksForNew) {
        return;
      }
      const value = fields.find(f => f.value)?.value;
      if (!value) {
        return;
      }
      const host = this.document.documentURIObject?.host ?? "";
      const verdict = lazy.checkPasswordRules(value, { context: [host] });
      if (!verdict.ok) {
        this.sendAsyncMessage("Password", { reason: verdict.reason });
        return;
      }
      // Weak it is not, but it may be a password already saved for another
      // site. The parent holds the saved logins; it gets a SHA-256, never the
      // password, and compares the same hash of each saved one.
      crypto.subtle
        .digest("SHA-256", new TextEncoder().encode(value))
        .then(digest => {
          const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
          this.sendAsyncMessage("Password", { hash });
        })
        .catch(() => {});
    };
    doc.addEventListener("submit", this.#submit, true);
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
    this.#observer.observe(doc.documentElement, { childList: true, subtree: true });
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
    if (this.#submit) {
      this.document?.removeEventListener("submit", this.#submit, true);
      this.#submit = null;
    }
  }
}
