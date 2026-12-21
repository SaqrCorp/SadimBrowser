/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Read later: save the article on a page to this device and read it later in
 * Sadim's reader view, with or without a connection. No account and no
 * server: Firefox's reader parser reads the page as the user sees it
 * (SadimReadLaterChild.sys.mjs), the article is written to the profile as
 * JSON, and a bookmark in a "Read later" folder of the Bookmarks menu opens
 * it. The list is that folder, so it shows in the Bookmarks menu, the
 * bookmarks sidebar, the Library and the address bar's bookmark results, and
 * a bookmark backup or export carries it. Removing the bookmark removes the
 * saved copy.
 *
 * A saved page opens at its reader view address (about:reader?url=...).
 * Firefox's reader view first asks its parent for a cached article
 * (Reader:GetCachedArticle); patches/0097-sadim-read-later.patch has the
 * parent ask articleFor() here when it has none, so reader view draws the
 * saved copy, sanitized as it sanitizes every article, and fetches nothing
 * but the article's pictures, which load only when online. articleFor reads
 * the address from the reader view's own actor, never from a message.
 *
 * Nothing is saved from a private window. Why: the competitor research of 2026-12-15.
 */

import { FEATURES_FTL } from "./SadimDates.sys.mjs";
import {
  cleanArticle,
  fileName,
  originalURL,
  pageToSave,
  readerURL,
} from "./SadimReadLaterRules.sys.mjs";
import { showConfirmation } from "./SadimQuickActions.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
});

ChromeUtils.defineLazyGetter(lazy, "l10n", () => new Localization([FEATURES_FTL], true));

export const ACTOR = "SadimReadLater";
export const MENU_ITEM_ID = "context-sadim-read-later";
/** The folder's GUID, kept so a renamed folder stays the list; a deleted one is made again on the next save. */
export const FOLDER_PREF = "sadim.readlater.folder";
/** The saved pages' folder in the profile. */
export const FOLDER_NAME = "sadim-read-later";

/** The SHA-256 of a string, in hex. */
function sha256Hex(text) {
  let hasher = Cc["@mozilla.org/security/hash;1"].createInstance(Ci.nsICryptoHash);
  hasher.init(Ci.nsICryptoHash.SHA256);
  let bytes = new TextEncoder().encode(text);
  hasher.update(bytes, bytes.length);
  return Array.from(hasher.finish(false), c => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
}

/**
 * What the page's side answered, checked again here: its article, kept as
 * cleanArticle keeps it under the page's real address, or why there is none.
 *
 * @param {object} reply {article} or {error} from SadimReadLaterChild.
 * @param {string} url The page's address, from the browser.
 */
export function readReply(reply, url) {
  if (reply?.error == "too-long") {
    return { error: "too-long" };
  }
  return cleanArticle(reply?.article, url);
}

const folderPath = () => PathUtils.join(PathUtils.profileDir, FOLDER_NAME);
const filePath = url => PathUtils.join(folderPath(), fileName(sha256Hex(url)));
const isPrivate = win => lazy.PrivateBrowsingUtils.isWindowPrivate(win);

export const SadimReadLater = {
  registered: false,
  /** The pages with a bookmark in the folder, by their own address; filled once, then kept by Places events. */
  saved: new Set(),
  /** Whether the saved list has been read. Until it has, the item says so rather than calling a page unsaved. */
  loaded: false,
  _loading: null,

  register() {
    if (this.registered) {
      return;
    }
    ChromeUtils.registerWindowActor(ACTOR, {
      parent: { esModuleURI: "moz-src:///browser/components/sadimfeatures/SadimReadLaterParent.sys.mjs" },
      child: { esModuleURI: "moz-src:///browser/components/sadimfeatures/SadimReadLaterChild.sys.mjs" },
      // The top page only: a frame's article is not what the tab shows.
      matches: ["http://*/*", "https://*/*", "about:reader*"],
      messageManagerGroups: ["browsers"],
    });
    this._onPlaces = this._onPlaces.bind(this);
    lazy.PlacesUtils.observers.addListener(["bookmark-added", "bookmark-removed"], this._onPlaces);
    this.registered = true;
  },

  /** Every browser window: the page context menu's item (SadimFeatures.init). */
  init(win) {
    this.register();
    // A list that could not be read is not an empty list: the set stays unknown and the next window tries again,
    // rather than every saved page reading as unsaved until a restart.
    this._loading ??= this._load().catch(e => {
      console.error("Read later: could not read the list, trying again next window", e);
      this._loading = null;
    });
    let doc = win.document;
    let popup = doc.getElementById("contentAreaContextMenu");
    if (!popup || doc.getElementById(MENU_ITEM_ID)) {
      return;
    }
    let item = doc.createXULElement("menuitem");
    item.id = MENU_ITEM_ID;
    item.hidden = true;
    doc.l10n.setAttributes(item, "sadim-read-later-context");
    item.addEventListener("command", () => this.save(win));
    let savePage = doc.getElementById("context-savepage");
    savePage.after(item);
    // Firefox's own popupshowing handler runs first and sets "Save page as":
    // the item shows where that one shows, on a page that can be saved.
    popup.addEventListener("popupshowing", event => {
      if (event.target == popup) {
        let url = this.pageOf(win);
        doc.l10n.setAttributes(item, this.contextMessageId());
        item.disabled = !this.loaded;
        item.hidden = savePage.hidden || !url || (this.loaded && this.saved.has(url));
      }
    });
  },

  /** The pages already in the folder. */
  async _load() {
    let guid = Services.prefs.getStringPref(FOLDER_PREF, "");
    let tree = guid && (await lazy.PlacesUtils.promiseBookmarksTree(guid).catch(() => null));
    for (let child of tree?.children ?? []) {
      let url = originalURL(child.uri);
      if (url) {
        this.saved.add(url);
      }
    }
    this.loaded = true;
  },

  /** The page the window's tab shows, when it can be saved now. */
  pageOf(win) {
    if (!win?.gBrowser || isPrivate(win)) {
      return null;
    }
    return pageToSave(win.gBrowser.selectedBrowser?.currentURI?.spec);
  },

  canSave(win) {
    let url = this.pageOf(win);
    return !!url && this.loaded && !this.saved.has(url);
  },

  /**
   * The context item's message. Three states, not two: until the list has been read the item says the list has not
   * loaded, because "not saved" would be a guess, and the one time the guess is wrong is a page saved where the
   * network failed, saved again, and the first copy lost.
   */
  contextMessageId() {
    return this.loaded ? "sadim-read-later-context" : "sadim-read-later-context-unknown";
  },

  isSaved(win) {
    let url = this.pageOf(win);
    return !!url && this.saved.has(url);
  },

  /** The "Read later" folder of the Bookmarks menu, made in the interface's language when missing. */
  async folder() {
    let { bookmarks } = lazy.PlacesUtils;
    let guid = Services.prefs.getStringPref(FOLDER_PREF, "");
    if (guid && (await bookmarks.fetch(guid))?.type == bookmarks.TYPE_FOLDER) {
      return guid;
    }
    let title = await lazy.l10n.formatValue("sadim-read-later-folder");
    let folder = await bookmarks.insert({
      parentGuid: bookmarks.menuGuid,
      index: 0,
      type: bookmarks.TYPE_FOLDER,
      title,
    });
    Services.prefs.setStringPref(FOLDER_PREF, folder.guid);
    return folder.guid;
  },

  /**
   * Saves the article on the window's page and says so under the address bar.
   *
   * @returns {Promise<boolean>} Whether it was saved.
   */
  async save(win) {
    let url = this.pageOf(win);
    if (!url) {
      let why = isPrivate(win) ? "private" : "none";
      showConfirmation(win, `sadim-confirmation-hint-read-later-${why}`);
      return false;
    }
    let result;
    try {
      let actor = win.gBrowser.selectedBrowser.browsingContext.currentWindowGlobal.getActor(ACTOR);
      result = readReply(await actor.sendQuery("SadimReadLater:Article"), url);
    } catch (e) {
      result = { error: "none" };
    }
    if (result.error) {
      showConfirmation(win, `sadim-confirmation-hint-read-later-${result.error}`);
      return false;
    }
    let { article } = result;
    await IOUtils.makeDirectory(folderPath(), { ignoreExisting: true });
    let path = filePath(url);
    await IOUtils.writeJSON(path, { version: 1, savedAt: Date.now(), article }, { tmpPath: `${path}.tmp` });
    await this._bookmark(url, article.title);
    this.saved.add(url);
    showConfirmation(win, "sadim-confirmation-hint-read-later-saved", {
      descriptionId: "sadim-confirmation-hint-read-later-saved-where",
      showDescription: true,
    });
    return true;
  },

  /** One bookmark per page in the folder; saving again updates its title. */
  async _bookmark(url, title) {
    let { bookmarks } = lazy.PlacesUtils;
    let parentGuid = await this.folder();
    let found = [];
    await bookmarks.fetch({ url: readerURL(url) }, b => found.push(b));
    let mine = found.find(b => b.parentGuid == parentGuid);
    if (mine) {
      if (mine.title != title) {
        await bookmarks.update({ guid: mine.guid, title });
      }
      return;
    }
    await bookmarks.insert({ parentGuid, index: 0, url: readerURL(url), title });
  },

  /**
   * Removes the window's page from the list: its bookmark in the folder goes,
   * and _onPlaces removes the file once no bookmark opens the page.
   */
  async remove(win) {
    let url = this.pageOf(win);
    if (!url) {
      return false;
    }
    let folder = Services.prefs.getStringPref(FOLDER_PREF, "");
    let found = [];
    await lazy.PlacesUtils.bookmarks.fetch({ url: readerURL(url) }, b => found.push(b));
    let mine = found.filter(b => b.parentGuid == folder);
    if (mine.length) {
      await lazy.PlacesUtils.bookmarks.remove(mine);
    }
    this.saved.delete(url);
    if (mine.length == found.length) {
      await IOUtils.remove(filePath(url), { ignoreAbsent: true });
    }
    showConfirmation(win, "sadim-confirmation-hint-read-later-removed");
    return true;
  },

  /** Opens the Library on the folder. */
  async showList(win) {
    win.PlacesCommandHook.showPlacesOrganizer(["BookmarksMenu", await this.folder()]);
  },

  /** Keeps `saved` and the files in step with the bookmarks, wherever they change. */
  async _onPlaces(events) {
    let folder = Services.prefs.getStringPref(FOLDER_PREF, "");
    for (let event of events) {
      let url = originalURL(event.url);
      if (!url) {
        continue;
      }
      let inFolder = event.parentGuid == folder;
      if (event.type == "bookmark-added") {
        if (inFolder) {
          this.saved.add(url);
        }
        continue;
      }
      if (inFolder) {
        this.saved.delete(url);
      }
      // The text stays while any bookmark still opens the page.
      if (!(await lazy.PlacesUtils.bookmarks.fetch({ url: event.url }))) {
        await IOUtils.remove(filePath(url), { ignoreAbsent: true }).catch(e =>
          console.error("Read later: could not remove a saved page", e)
        );
      }
    }
  },

  /**
   * The saved article for a reader view, or null. Called by Firefox's reader
   * parent (patches/0097) with its actor; the address is the one the reader
   * view itself has loaded.
   *
   * @param {JSWindowActorParent} actor AboutReaderParent.
   * @returns {Promise<object|null>}
   */
  async articleFor(actor) {
    let url = pageToSave(actor.manager?.documentURI?.spec ?? "");
    if (!url || !actor.manager.documentURI.spec.startsWith("about:reader")) {
      return null;
    }
    try {
      let saved = await IOUtils.readJSON(filePath(url));
      let { article } = cleanArticle(saved?.article, url);
      return article ?? null;
    } catch {
      // Not saved, or the file is gone: reader view loads the page as usual.
      return null;
    }
  },
};
