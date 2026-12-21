/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The look-alike warning (docs/SHIELD.md section 12.7). When SadimShieldLoginChild
 * says a top-level page asks for a password or a card number, this compares
 * the page's own host with the brands that ship in SadimShieldBrands.sys.mjs.
 * On a match it shows a bar above the page. Nothing leaves the device and
 * nothing is stored except a site the person chose to trust.
 */

import { SadimShield } from "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs";
import { ALLOWED, BRANDS } from "moz-src:///browser/components/sadimshield/SadimShieldBrands.sys.mjs";
import { makeMatcher } from "moz-src:///browser/components/sadimshield/SadimShieldLookalike.sys.mjs";

const BAR = "sadim-shield-lookalike";
const BAR_PASSWORD = "sadim-shield-password";
// The reasons accounts/password.mjs gives, each with the string the bar shows.
const BAR_REUSED = "sadim-shield-password-reused";
// The SHA-256 the child sends, and how many saved logins it is worth hashing
// before a sign-up: a person with hundreds of logins should not wait.
const REUSED_HASH = /^[0-9a-f]{64}$/;
const REUSED_MAX = 200;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

const WEAK_BARS = new Map([
  ["too_short", "sadim-shield-password-too_short"],
  ["too_long", "sadim-shield-password-too_long"],
  ["predictable", "sadim-shield-password-predictable"],
  ["context", "sadim-shield-password-context"],
]);

const lazy = {};
ChromeUtils.defineLazyGetter(lazy, "matcher", () =>
  makeMatcher({
    brands: BRANDS,
    allowed: ALLOWED,
    registrable: host => Services.eTLD.getBaseDomainFromHost(host),
  })
);

export class SadimShieldLoginParent extends JSWindowActorParent {
  receiveMessage({ name, data }) {
    if (name == "Lookalike") {
      return this.#lookalike().catch(e => console.warn("SShield: look-alike check failed:", e.message));
    }
    if (name == "Password") {
      return this.#weakPassword(data).catch(e => console.warn("SShield: password check failed:", e.message));
    }
    return null;
  }

  /**
   * A weak password on a sign-up form: one bar, in the page's own words. The
   * password never reaches this process - the child ran the rules and sent the
   * reason (SadimShieldLoginChild, accounts/password.mjs).
   */
  async #weakPassword({ reason, hash } = {}) {
    if (hash) {
      return this.#reusedPassword(hash);
    }
    const global = this.manager;
    const context = global.browsingContext;
    const l10nId = WEAK_BARS.get(reason);
    if (context.parent || !l10nId) {
      return;
    }
    const browser = context.embedderElement;
    const win = browser?.documentGlobal;
    if (!win?.gBrowser) {
      return;
    }
    const box = win.gBrowser.getNotificationBox(browser);
    if (box.getNotificationWithValue(BAR_PASSWORD)) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
    const label = await win.document.l10n.formatValue(l10nId);
    if (context.currentWindowGlobal?.innerWindowId != global.innerWindowId || box.getNotificationWithValue(BAR_PASSWORD)) {
      return;
    }
    box.appendNotification(
      BAR_PASSWORD,
      { label, priority: box.PRIORITY_WARNING_MEDIUM },
      [{ "l10n-id": "sadim-shield-password-ok", callback: () => false }]
    );
  }

  /**
   * The same password is already saved for another site: one leak exposes
   * every account that shares it. The password itself never reaches this
   * process - the child sends a SHA-256 and this hashes each saved one the
   * same way (SadimShieldLoginChild).
   */
  async #reusedPassword(hash) {
    if (!REUSED_HASH.test(hash)) {
      return;
    }
    const global = this.manager;
    const context = global.browsingContext;
    const here = global.documentURI?.host ?? "";
    if (context.parent || !here) {
      return;
    }
    let logins;
    try {
      logins = Services.logins.getAllLogins() ?? [];
    } catch {
      return; // A primary password the person has not entered: judge nothing.
    }
    const others = logins.filter(l => l.host && l.host != here).slice(0, REUSED_MAX);
    for (const login of others) {
      if ((await sha256Hex(login.password ?? "")) === hash) {
        await this.#reuseBar();
        return;
      }
    }
  }

  /** One bar, in the page's own words, when the password is already in use. */
  async #reuseBar() {
    const global = this.manager;
    const context = global.browsingContext;
    const browser = context.embedderElement;
    const win = browser?.documentGlobal;
    if (!win?.gBrowser) {
      return;
    }
    const box = win.gBrowser.getNotificationBox(browser);
    if (box.getNotificationWithValue(BAR_REUSED)) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
    const label = await win.document.l10n.formatValue("sadim-shield-password-reused");
    if (context.currentWindowGlobal?.innerWindowId != global.innerWindowId || box.getNotificationWithValue(BAR_REUSED)) {
      return;
    }
    box.appendNotification(
      BAR_REUSED,
      { label, priority: box.PRIORITY_WARNING_MEDIUM },
      [{ "l10n-id": "sadim-shield-password-ok", callback: () => false }]
    );
  }

  async #lookalike() {
    const global = this.manager;
    const context = global.browsingContext;
    const uri = global.documentURI;
    // The address comes from the browser, never from the page.
    if (context.parent || !uri || !(uri.schemeIs("http") || uri.schemeIs("https")) || !SadimShield.lookalikeOn) {
      return;
    }
    const principal = global.documentPrincipal;
    if (SadimShield.siteState(principal).off || SadimShield.lookalikeTrusted(principal)) {
      return;
    }
    const hit = lazy.matcher.check(uri.host);
    const browser = context.embedderElement;
    // Firefox ESR 153 names an element's window documentGlobal; ownerGlobal is
    // gone, and reading it gave undefined, so the bar never showed.
    const win = browser?.documentGlobal;
    if (!hit || !win?.gBrowser) {
      return;
    }
    const box = win.gBrowser.getNotificationBox(browser);
    if (box.getNotificationWithValue(BAR)) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/sadim/shield.ftl");
    const arabic = Services.locale.appLocaleAsBCP47.startsWith("ar");
    const label = await win.document.l10n.formatValue("sadim-shield-lookalike-bar", {
      brand: (arabic && hit.brand.nameAr) || hit.brand.name,
      domain: uri.host,
    });
    // The person may have moved on while the string was formatted.
    if (context.currentWindowGlobal?.innerWindowId != global.innerWindowId || box.getNotificationWithValue(BAR)) {
      return;
    }
    box.appendNotification(
      BAR,
      { label, priority: box.PRIORITY_WARNING_HIGH },
      [
        {
          "l10n-id": "sadim-shield-lookalike-back",
          callback: () => {
            if (browser.canGoBack) {
              browser.goBack();
            } else {
              browser.fixupAndLoadURIString("about:home", {
                triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
              });
            }
          },
        },
        {
          "l10n-id": "sadim-shield-lookalike-trust",
          callback: () => SadimShield.trustLookalike(principal),
        },
      ]
    );
  }
}
