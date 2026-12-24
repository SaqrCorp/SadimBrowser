/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Saqr ID for the whole browser (SaqrCorp/Wasl docs/SAQR_ID.md): Sadim signs
 * in once, as a browser profile would, and the Wasl panel uses that sign-in.
 * Signing in leaves Saqr ID's own cookie in the normal profile, so Saqr Tech's
 * sites opened in Sadim (Wasl, Nour, Community, Saqr ID) find it with their
 * own silent check and sign in by themselves.
 *
 * The sign-in, the session token and the sign-out live in the built-in Wasl
 * add-on (extensions/wasl/extension/lib/auth.js); its background is the one
 * place that holds the token. This module is the frame's side: the add-on's
 * parent script (extensions/wasl/extension/api/parent.js) attaches here and
 * tells it the account's name and email, and Settings (sadim-saqrid.mjs) and
 * the first run (settings/firstrun.json) ask here to sign in or out. It never
 * sees the token, and no web page can reach it: it is a chrome module with no
 * message listener.
 *
 * Nothing signs in from a private window: a request from one is refused. The
 * first run's request names no window, so it comes from the top window, where
 * the user just clicked; when that one is private, nothing opens. The Private window with Tor runs on its own profile, whose add-on
 * has its own storage and starts signed out.
 */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
});

/**
 * Set by the first run's "Sign in with Saqr ID" button (a SET_PREF action in
 * settings/firstrun.json). about:welcome writes any other pref name under
 * "messaging-system-action.", so the trigger lives there. Read once, then
 * cleared; a value left from an earlier session is cleared unread.
 */
export const FIRST_RUN_PREF = "messaging-system-action.sadim.saqrid.signIn";

/** The add-on's request function (api/parent.js), while the add-on runs. */
let request = null;
/** { name, email } of the signed-in Saqr ID, or null. */
let account = null;
/** After a sign-out (Settings or the panel), until the user acts on it: offer Saqr ID's own sign-out page. */
let offerWebSignOut = false;

function changed() {
  Services.obs.notifyObservers(null, SadimSaqrId.CHANGED);
}

/** The window a Saqr ID tab may open in: the one asked from if it is a normal window, else the top normal one. */
function normalWindow(win) {
  if (lazy.PrivateBrowsingUtils.permanentPrivateBrowsing) {
    return null;
  }
  if (win) {
    return lazy.PrivateBrowsingUtils.isWindowPrivate(win) ? null : win;
  }
  return lazy.BrowserWindowTracker.getTopWindow({ private: false });
}

const firstRun = {
  observe() {
    if (!Services.prefs.getBoolPref(FIRST_RUN_PREF, false)) {
      return;
    }
    Services.prefs.clearUserPref(FIRST_RUN_PREF);
    // The pref names no window: the button was clicked in the top window, of
    // any kind, and signIn refuses it when it is private.
    SadimSaqrId.signIn(lazy.BrowserWindowTracker.getTopWindow());
  },
};

export const SadimSaqrId = {
  /** Observers hear this topic when the account changes, or the add-on starts or stops. */
  CHANGED: "sadim-saqrid-changed",

  /** The Wasl add-on runs, so the browser can sign in. */
  get available() {
    return !!request;
  },

  /** The signed-in Saqr ID's name and email, or null. */
  get account() {
    return account ? { ...account } : null;
  },

  /**
   * What the signed-in account may hold, as the grant the sync server reads
   * (`ent` in docs/SYNC-TOKEN.md), or null when it is not known.
   *
   * Nothing fills this yet. The grant arrives in the sync assertion, which the
   * browser's half of sync mints when it signs a device in, and that half does
   * not exist (sync/saqr-id-patch/). Until it does, Settings says the account's
   * entitlement is not known rather than showing the free tier: an account with
   * no grant and an account whose grant has not been read look the same from
   * here, and one of those is a lie (owner, 2026-12-21: a surface must not
   * assert a state that is not there).
   */
  get entitlement() {
    return null;
  },

  /** Settings offers Saqr ID's own sign-out page: just after Sadim signed out, while still signed out. */
  get webSignOutOffered() {
    return offerWebSignOut && !account;
  },

  /** Whether a Saqr ID tab may open from this window (Settings' window), or from the top normal window. */
  canOpenFrom(win) {
    return !!request && !!normalWindow(win);
  },

  /**
   * Sign the browser in: the add-on opens Saqr ID's page in a tab of `win`, or
   * of the top normal window when `win` is null. Refused from a private window.
   */
  signIn(win) {
    let target = normalWindow(win);
    if (!request || !target || account) {
      return false;
    }
    return request("signIn", target);
  },

  /**
   * Sign the browser out: the add-on ends the session on Wasl's server and
   * forgets it, then tells this module. Saqr ID's own sign-in on the web stays
   * until the user opens its sign-out page, which Settings then offers.
   */
  signOut() {
    if (!request || !account) {
      return false;
    }
    return request("signOut", null);
  },

  /**
   * Open Saqr ID's sign-out page in a normal window, to end its session on the
   * web too. The offer comes back if the add-on could not open the tab.
   */
  openSignOutPage(win) {
    let target = normalWindow(win);
    if (!request || !target) {
      return false;
    }
    offerWebSignOut = false;
    changed();
    Promise.resolve(request("openSignOutPage", target)).then(opened => {
      if (opened === false && !account) {
        offerWebSignOut = true;
        changed();
      }
    });
    return true;
  },

  /* The add-on's side (extensions/wasl/extension/api/parent.js) */

  attach(fn) {
    request = fn;
    Services.prefs.clearUserPref(FIRST_RUN_PREF);
    Services.prefs.addObserver(FIRST_RUN_PREF, firstRun);
    changed();
  },

  detach(fn) {
    if (request !== fn) {
      return;
    }
    request = null;
    account = null;
    Services.prefs.removeObserver(FIRST_RUN_PREF, firstRun);
    changed();
  },

  /**
   * What the add-on says: `{ name, email }` while signed in (either may be
   * empty, from a stand-in gateway), null when not. Going from signed in to
   * signed out, from Settings or the panel, offers Saqr ID's sign-out page;
   * starting signed out does not.
   */
  setAccount(value) {
    let next = null;
    if (value && typeof value == "object") {
      next = {
        name: typeof value.name == "string" ? value.name.slice(0, 200) : "",
        email: typeof value.email == "string" ? value.email.slice(0, 320) : "",
      };
    }
    offerWebSignOut = !next && (!!account || offerWebSignOut);
    account = next;
    changed();
  },
};
