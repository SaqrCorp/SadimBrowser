/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The page side of Retype in Arabic and Retype in English
 * (SadimLayout.sys.mjs). It acts only when the user opens the context menu
 * on a text field and when they pick the item; it listens to nothing.
 *
 * What it converts: the selected text, or with nothing selected the whole
 * field (an input or a text area) or, in an editable page area such as a
 * chat box, the run of text around the caret. The text is replaced with
 * the editor's own insertText command, so the page sees ordinary typing and
 * Undo brings the old text back.
 */

const lazy = {};

// The most text the browser side reads back to choose and label the menu
// item (docs/SECURITY.md R2.5). Retyping still converts the whole field here.
export const READ_LIMIT = 1000;

ChromeUtils.defineESModuleGetters(lazy, {
  ContentDOMReference: "resource://gre/modules/ContentDOMReference.sys.mjs",
  retype: "moz-src:///browser/components/sadimfeatures/SadimLayout.sys.mjs",
});

export class SadimLayoutChild extends JSWindowActorChild {
  receiveMessage({ name, data }) {
    let target = lazy.ContentDOMReference.resolve(data.targetIdentifier);
    let field = target && readField(target);
    if (!field) {
      return null;
    }
    if (name == "SadimLayout:Read") {
      return { text: field.text.slice(0, READ_LIMIT), selected: field.selected };
    }
    if (name == "SadimLayout:Retype") {
      writeField(field, lazy.retype(field.text, data.to));
    }
    return null;
  }
}

/**
 * The text to convert in the field the menu opened on, and where it is.
 *
 * @returns {object|null} { text, selected, input } for an input or text area,
 *   { text, selected, range } for an editable page area.
 */
export function readField(target) {
  let win = target.ownerDocument?.defaultView;
  if (!win) {
    return null;
  }
  if (
    (win.HTMLInputElement.isInstance(target) && target.mozIsTextField(true)) ||
    win.HTMLTextAreaElement.isInstance(target)
  ) {
    if (target.readOnly || target.disabled) {
      return null;
    }
    let { selectionStart: start, selectionEnd: end, value } = target;
    let selected = start != end;
    if (!selected) {
      start = 0;
      end = value.length;
    }
    return { text: value.slice(start, end), selected, input: target, start, end };
  }
  let selection = win.getSelection();
  let node = selection?.focusNode;
  let editable = node?.nodeType == win.Node.TEXT_NODE ? node.parentElement : node;
  if (!editable?.isContentEditable && target.ownerDocument.designMode != "on") {
    return null;
  }
  if (selection.isCollapsed) {
    if (node.nodeType != win.Node.TEXT_NODE) {
      return null;
    }
    let range = target.ownerDocument.createRange();
    range.selectNodeContents(node);
    return { text: node.data, selected: false, range };
  }
  return { text: selection.toString(), selected: true, range: selection.getRangeAt(0) };
}

function writeField(field, text) {
  if (field.text == text) {
    return;
  }
  if (field.input) {
    field.input.focus();
    field.input.setSelectionRange(field.start, field.end);
    field.input.ownerDocument.execCommand("insertText", false, text);
    return;
  }
  let doc = field.range.startContainer.ownerDocument;
  let selection = doc.defaultView.getSelection();
  selection.removeAllRanges();
  selection.addRange(field.range);
  doc.execCommand("insertText", false, text);
}
