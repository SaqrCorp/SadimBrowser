/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * SShield in a page: hides elements by the lists' hiding rules and runs
 * their stand-in scripts (scriptlets). Network blocking happens before this,
 * in the parent process; this file only changes what a page shows.
 *
 * Timing: the rules are asked for when the document element is inserted,
 * and the answer comes back asynchronously, so a page's first scripts may
 * run before the stand-ins do (docs/SHIELD.md 5.5, UNVERIFIED how often it
 * matters). Hiding rules are a user style sheet, which a page cannot
 * override.
 */

import {
  apply,
  fromEngineJSON,
  parse,
} from "moz-src:///browser/components/sadimshield/SadimShieldProcedural.sys.mjs";
import { GENERIC_NAMES } from "moz-src:///browser/components/sadimshield/SadimShieldGeneric.sys.mjs";
import { hidingSheet } from "moz-src:///browser/components/sadimshield/SadimShieldRules.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

const MAX_NAMES = GENERIC_NAMES.maxNames;
const PROCEDURAL_DELAY_MS = 100;
// A page that keeps changing gets the procedural rules at most this often.
const PROCEDURAL_MAX_RUNS = 600;

// Compiled stand-in scripts, by their text, for this content process.
const compiled = new Map();

function compileScript(text) {
  let promise = compiled.get(text);
  if (!promise) {
    // A data: URL compiles outside the page's CSP, as WebExtensions' main
    // world scripts do (toolkit/components/extensions/ExtensionContent).
    promise = ChromeUtils.compileScript(`data:text/javascript,${encodeURIComponent(text)}`, {
      filename: "<sadim shield>",
    });
    compiled.set(text, promise);
    if (compiled.size > 64) {
      compiled.delete(compiled.keys().next().value);
    }
  }
  return promise;
}

export class SadimShieldChild extends JSWindowActorChild {
  #rules = null;
  #procedural = [];
  #observer = null;
  #timer = null;
  #runs = 0;

  handleEvent(event) {
    if (event.type == "DOMDocElementInserted") {
      if (event.target == this.document) {
        this.#start();
      }
    } else if (event.type == "DOMContentLoaded") {
      this.#loaded();
    }
  }

  didDestroy() {
    this.#observer?.disconnect();
    this.#observer = null;
    if (this.#timer) {
      lazy.clearTimeout(this.#timer);
    }
  }

  #sheet(css) {
    if (!css) {
      return;
    }
    const utils = this.contentWindow?.windowUtils;
    utils?.loadSheetUsingURIString(
      `data:text/css;charset=utf-8,${encodeURIComponent(css)}`,
      utils.USER_SHEET
    );
  }

  async #start() {
    let rules;
    try {
      rules = await this.sendQuery("Cosmetic");
    } catch {
      return; // The page went away.
    }
    if (!rules || !this.contentWindow) {
      return;
    }
    this.#rules = rules;
    if (rules.script) {
      try {
        const script = await compileScript(rules.script);
        if (this.contentWindow) {
          script.executeInGlobal(this.contentWindow, { reportExceptions: false });
        }
      } catch (e) {
        console.warn("SShield: a stand-in script did not run:", e);
      }
    }
    this.#sheet(hidingSheet(rules.css));
    this.#procedural = [
      ...rules.procedural.map(parse),
      ...rules.actions.map(fromEngineJSON),
    ].filter(Boolean);
    if (this.document.readyState != "loading") {
      this.#loaded();
    }
  }

  async #loaded() {
    const rules = this.#rules;
    if (!rules || !this.document) {
      return;
    }
    if (!rules.generichide) {
      this.#generic(rules.exceptions);
    }
    if (this.#procedural.length && !this.#observer) {
      this.#runProcedural();
      this.#observer = new this.contentWindow.MutationObserver(() => this.#scheduleProcedural());
      this.#observer.observe(this.document, { childList: true, subtree: true });
    }
  }

  async #generic(exceptions) {
    const classes = new Set();
    const ids = new Set();
    for (const el of this.document.querySelectorAll("[class],[id]")) {
      // Longer names are never in a list, and the parent drops them anyway.
      if (el.id && el.id.length <= GENERIC_NAMES.maxChars) {
        ids.add(el.id);
      }
      for (const name of el.classList) {
        if (name.length <= GENERIC_NAMES.maxChars) {
          classes.add(name);
        }
      }
      if (classes.size >= MAX_NAMES && ids.size >= MAX_NAMES) {
        break;
      }
    }
    let selectors;
    try {
      selectors = await this.sendQuery("Generic", {
        classes: [...classes].slice(0, MAX_NAMES),
        ids: [...ids].slice(0, MAX_NAMES),
        exceptions,
      });
    } catch {
      return;
    }
    if (selectors?.length) {
      this.#sheet(hidingSheet(selectors));
    }
  }

  #scheduleProcedural() {
    if (this.#timer || this.#runs >= PROCEDURAL_MAX_RUNS) {
      return;
    }
    this.#timer = lazy.setTimeout(() => {
      this.#timer = null;
      this.#runProcedural();
    }, PROCEDURAL_DELAY_MS);
  }

  #runProcedural() {
    if (!this.document) {
      return;
    }
    this.#runs++;
    // The observer would see SShield's own changes; pause it while applying.
    this.#observer?.disconnect();
    try {
      apply(this.document, this.#procedural);
    } catch (e) {
      console.warn("SShield: hiding rules failed on this page:", e);
    }
    this.#observer?.observe(this.document, { childList: true, subtree: true });
  }
}
