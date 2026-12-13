// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * The Wasl page actions (SadimBrowser-internal/docs/research/ai-page-actions.md): the user picks one in the page's context menu or
 * the address bar's actions, and only then the add-on reads the page or the selection, the way Attach does.
 * `reads` is what is read; `sends` says the panel sends the request at once (Summarise, Explain, Translate)
 * or only attaches and waits for the user's question (Ask).
 */
export const ACTIONS = {
  summarise: { reads: 'page', sends: true },
  'ask-page': { reads: 'page', sends: false },
  'explain-selection': { reads: 'selection', sends: true },
  translate: { reads: 'selection', sends: true },
};

export function isAction(name) {
  return typeof name === 'string' && Object.hasOwn(ACTIONS, name);
}

/**
 * Runs inside the page through scripting.executeScript, so it must not use anything from this module.
 * Reads the selected text only.
 */
export function readSelection(max) {
  const text = String(globalThis.getSelection?.() ?? '').trim();
  return { title: document.title.slice(0, 300), text: text.slice(0, max), total: text.length };
}
