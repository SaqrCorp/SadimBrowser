/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Answers SadimShieldChild's questions about a page: which elements to hide,
 * which stand-in scripts to run. The engine lives in the parent process, so
 * the child asks once per document. Nothing comes back when SShield is off,
 * paused for the site, or has no lists. The elements a person hid on the
 * document's site with "Hide this element" are hidden with the lists' own
 * (pick(), called from content/panel.js).
 */

import { SadimShield } from "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs";
import { GENERIC_NAMES, clipNames } from "moz-src:///browser/components/sadimshield/SadimShieldGeneric.sys.mjs";
import { splitSelectors } from "moz-src:///browser/components/sadimshield/SadimShieldRules.sys.mjs";

const lazy = {};
ChromeUtils.defineLazyGetter(lazy, "service", () =>
  Cc["@saqrtech/sadim-shield;1"].getService(Ci.nsISadimShield)
);

export class SadimShieldParent extends JSWindowActorParent {
  /** The engine to use for this frame, or null when SShield must not act. */
  #engine() {
    if (!lazy.service.enabled) {
      return null;
    }
    const top = this.browsingContext.top.currentWindowGlobal;
    if (!top || SadimShield.siteState(top.documentPrincipal).off) {
      return null;
    }
    return lazy.service.current;
  }

  /**
   * "Hide this element": the child hides the element the context menu was
   * opened on and says how to find it again; it is hidden on the site's pages
   * from then on. Resolves to whether it was hidden.
   */
  async pick(target) {
    if (!this.#engine()) {
      return false;
    }
    const principal = this.manager.documentPrincipal;
    // Reset SShield, "Show hidden elements" or the private session's end
    // meanwhile forgets this pick (hideElement).
    const token = SadimShield.hiddenToken(principal);
    let selector;
    try {
      selector = await this.sendQuery("Pick", { target });
    } catch {
      return false; // The page went away.
    }
    if (!selector) {
      return false;
    }
    let saved = false;
    try {
      saved = await SadimShield.hideElement(principal, selector, token);
    } finally {
      if (!saved) {
        // Not kept: show the element again, so the page matches the panel.
        try {
          this.sendAsyncMessage("Unpick", { selector });
        } catch {}
      }
    }
    return saved;
  }

  async receiveMessage({ name, data }) {
    const engine = this.#engine();
    if (!engine) {
      return null;
    }
    if (name == "Cosmetic") {
      // The frame's own address: rules are written for the document they hide in.
      const url = this.manager.documentURI?.spec;
      if (!url) {
        return null;
      }
      const cosmetic = JSON.parse(engine.cosmetic(url));
      const { css, procedural } = splitSelectors(cosmetic.hide);
      const hidden = await SadimShield.hiddenSelectors(this.manager.documentPrincipal);
      return {
        css: [...css, ...hidden],
        procedural,
        actions: cosmetic.procedural,
        exceptions: cosmetic.exceptions,
        script: cosmetic.script,
        generichide: cosmetic.generichide,
      };
    }
    if (name == "Generic") {
      // The page chose these names: a bounded count of bounded strings. An
      // exception is a selector, one character longer than its name.
      return engine.genericSelectors(
        clipNames(data?.classes),
        clipNames(data?.ids),
        clipNames(data?.exceptions, GENERIC_NAMES.maxChars + 1)
      );
    }
    return null;
  }
}
