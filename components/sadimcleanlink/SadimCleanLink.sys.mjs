/**
 * Copy clean link: the address without the parameters a link carries for someone
 * else (dev2.5 row ذ1). The rules are the page's own file
 * (homepage/lib/clean-link-rules.json in SadimBrowser), read at the click so a
 * change to them needs no build, and applied by the page's one function, so a
 * clean link has a single definition.
 */
const RULES = "chrome://newtab/content/sadim/clean-link-rules.json";
const LOGIC = "chrome://newtab/content/sadim/SadimCleanLink.mjs";
const ICON = "chrome://browser/content/sadimcleanlink/clean-link.svg";
const CSS = "chrome://browser/content/sadimcleanlink/clean-link.css";

let loaded = null;
let helper = null;

function rules() {
  loaded ??= fetch(RULES)
    .then(response => response.json())
    .catch(() => null);
  return loaded;
}

function clipboard() {
  helper ??= Cc["@mozilla.org/widget/clipboardhelper;1"].getService(
    Ci.nsIClipboardHelper
  );
  return helper;
}

export const SadimCleanLink = {
  init(win) {
    const doc = win.document;
    const actions = doc.getElementById("page-action-buttons");
    if (!actions || doc.getElementById("sadim-clean-link")) {
      return;
    }
    const button = doc.createXULElement("hbox");
    button.id = "sadim-clean-link";
    button.className = "urlbar-page-action";
    button.setAttribute("role", "button");
    // The button carries no text of its own: the message is its tooltip.
    doc.l10n.setAttributes(button, "sadim-clean-link-copy");
    const icon = doc.createXULElement("image");
    icon.className = "urlbar-icon";
    icon.setAttribute("src", ICON);
    button.append(icon);
    button.addEventListener("click", async event => {
      if (event.button != 0) {
        return;
      }
      const { cleanLink } = ChromeUtils.importESModule(LOGIC);
      const link = win.gBrowser.currentURI.spec;
      clipboard().copyString(
        cleanLink(link, await rules()),
        win.gBrowser.selectedBrowser.browsingContext.currentWindowGlobal
      );
    });
    actions.append(button);
    win.MozXULElement.insertFTLIfNeeded("browser/sadim/sadimCleanLink.ftl");
    win.windowUtils.loadSheetUsingURIString(CSS, win.windowUtils.AUTHOR_SHEET);
  },
};
