/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// about:sadim-tor, registered in components.conf. The page loads in the
// parent process like about:preferences. It is not URI_SAFE_FOR_UNTRUSTED_CONTENT,
// so no web page can link to it, frame it or open it (docs/SECURITY.md R2.1).

const PAGE = "chrome://browser/content/sadimtor/aboutSadimTor.html";

export function AboutSadimTor() {}

AboutSadimTor.prototype = {
  QueryInterface: ChromeUtils.generateQI(["nsIAboutModule"]),

  getURIFlags() {
    return (
      Ci.nsIAboutModule.ALLOW_SCRIPT |
      Ci.nsIAboutModule.IS_SECURE_CHROME_UI |
      Ci.nsIAboutModule.HIDE_FROM_ABOUTABOUT
    );
  },

  getChromeURI() {
    return Services.io.newURI(PAGE);
  },

  newChannel(uri, loadInfo) {
    let channel = Services.io.newChannelFromURIWithLoadInfo(
      this.getChromeURI(),
      loadInfo
    );
    channel.originalURI = uri;
    return channel;
  },
};
