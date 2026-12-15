/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The page side of Read later (SadimReadLater.sys.mjs). It acts only when the
 * browser asks, after the user picked "Save this page to read later"; it
 * listens to nothing and sends nothing on its own.
 *
 * It answers with the article Firefox's reader view would show: the one a
 * reader view already holds, or the page parsed by Firefox's own reader
 * parser (ReaderMode.parseDocument, Readability in a worker), from the page
 * as the user sees it, so a page the user signed in to saves what they read.
 * cleanArticle keeps only reader view's fields, each within its limit.
 */

import { cleanArticle } from "moz-src:///browser/components/sadimfeatures/SadimReadLaterRules.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  ReaderMode: "moz-src:///toolkit/components/reader/ReaderMode.sys.mjs",
});

export class SadimReadLaterChild extends JSWindowActorChild {
  async receiveMessage({ name }) {
    if (name != "SadimReadLater:Article") {
      return null;
    }
    let raw = null;
    try {
      raw = this.document.documentURI.startsWith("about:reader")
        ? readerViewArticle(this.manager)
        : await lazy.ReaderMode.parseDocument(this.document);
    } catch (e) {
      console.error("Read later: could not read the page", e);
    }
    // The browser side sets the address from the actor's manager.
    return cleanArticle(raw, "");
  }
}

/**
 * The article a reader view shows, from Firefox's reader actor in the same
 * page (AboutReaderChild keeps its AboutReader as _reader, which keeps the
 * article it drew as _article). Null while the article is still loading.
 */
function readerViewArticle(manager) {
  return manager.getActor("AboutReader")?._reader?._article ?? null;
}
