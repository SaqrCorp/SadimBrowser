// SPDX-License-Identifier: Apache-2.0
// Sadim's Wasl panel: the background (SaqrCorp/SadimBrowser). It ports SaqrCorp/twlm-playground's Wasl host
// (src-tauri/src/wasl/, Apache-2.0) to a WebExtension.

/**
 * The only part of the add-on that talks to the network, reads a tab or holds the session token. It answers
 * the panel in the sidebar and nothing else (lib/guard.js); the token goes only to the Wasl server the panel
 * is set to, and never back to the panel. It reads a tab only when the user asks: Attach in the panel, or a
 * Wasl page action in the context menu or the address bar.
 */

import { DEFAULT_SERVER, normalizeServer } from './lib/address.js';
import { ACTIONS, isAction, readSelection } from './lib/actions.js';
import { isAttachable, MAX_PAGE_CHARS, readPage, sanitizeAttachment, toAttachment, withAttachment } from './lib/attach.js';
import * as auth from './lib/auth.js';
import { AUTO_MODEL, streamChat } from './lib/chat.js';
import { toWaslError, waslError } from './lib/errors.js';
import { isPanelSender, PANEL_REQUESTS } from './lib/guard.js';

const PANEL_URL = browser.runtime.getURL('panel/panel.html');
/** The pause before asking a busy model once more, as Wasl's own app does. */
const BUSY_RETRY_MS = 3000;
const fetchFn = (...args) => fetch(...args);
/** The open panels' ports, one per window. */
const panels = new Set();
/** windowId -> the page action the user picked there, read and waiting for that window's panel. */
const picked = new Map();

async function load() {
  const { server, session } = await browser.storage.local.get(['server', 'session']);
  return { server: normalizeServer(server) ?? DEFAULT_SERVER, session: session ?? null };
}

/** What the panel may see: never the token. */
function view({ server, session }) {
  const connection = session
    ? { kind: session.kind, email: session.email ?? '', name: session.name ?? '' }
    : null;
  return { server, connection, isDefaultServer: server === DEFAULT_SERVER };
}

async function setSession(session) {
  await browser.storage.local.set({ session });
  return view(await load());
}

async function handle(request, port, runs) {
  const state = await load();
  switch (request.type) {
    case 'state':
      return view(state);
    case 'setServer': {
      const server = normalizeServer(request.server);
      if (!server) throw waslError('invalid_server', 'Use an https address, or http only for this computer.');
      // A new address drops the session, which only the old server can honour.
      if (server !== state.server) await browser.storage.local.set({ server, session: null });
      return view(await load());
    }
    case 'signIn': {
      const outcome = await auth.signIn(fetchFn, state.server, request.email, request.password);
      if (outcome.status === 'two_factor') return { twoFactor: { challenge: outcome.challenge } };
      return setSession(outcome.session);
    }
    case 'secondFactor': {
      const outcome = await auth.secondFactor(fetchFn, state.server, request.challenge, request.code);
      if (outcome.status === 'two_factor') return { twoFactor: { challenge: outcome.challenge } };
      return setSession(outcome.session);
    }
    case 'guest':
      return setSession(await auth.startGuest(fetchFn, state.server));
    case 'signOut':
      await auth.signOut(fetchFn, state.server, state.session);
      return setSession(null);
    case 'attach':
      return attach(request.windowId);
    case 'takeAction': {
      // Handed over once, to the panel of the window the action was picked in.
      const entry = picked.get(request.windowId) ?? null;
      picked.delete(request.windowId);
      return entry;
    }
    case 'chat':
      return chat(request, state, port, runs);
    case 'stop':
      runs.get(request.id)?.abort();
      return true;
  }
  return null;
}

/** The active tab of a window. */
async function activeTab(windowId) {
  if (!Number.isSafeInteger(windowId)) throw waslError('not_a_page', 'No window.');
  const [tab] = await browser.tabs.query({ active: true, windowId });
  return tab;
}

/**
 * Read one tab's page or selection. Called only by attach() and runAction(), each after the user asked:
 * the panel's Attach button, or a page action picked in the menu or the address bar.
 */
async function readTab(tab, kind, selectionText) {
  if (!tab || !isAttachable(tab.url)) throw waslError('not_a_page', 'Only web pages can be attached.');
  const func = kind === 'selection' ? readSelection : readPage;
  let result;
  try {
    const results = await browser.scripting.executeScript({ target: { tabId: tab.id }, func, args: [MAX_PAGE_CHARS] });
    result = results?.[0]?.result;
  } catch (error) {
    // A selection in a frame the script cannot reach still comes with the menu click.
    if (!(kind === 'selection' && selectionText)) throw waslError('page_unreadable', String(error?.message ?? error));
  }
  if (kind === 'selection' && !result?.text && selectionText) {
    result = { title: tab.title ?? '', text: selectionText, total: selectionText.length };
  }
  if (!result) throw waslError('page_unreadable', 'The page gave no text.');
  if (kind === 'selection' && !result.text) throw waslError('no_selection', 'Nothing is selected.');
  return toAttachment(tab, result, kind);
}

/** Read the active tab of the panel's window, only because the user pressed Attach. */
async function attach(windowId) {
  return readTab(await activeTab(windowId), 'page');
}

/**
 * A page action the user picked: read what it needs from that tab, then hand it to the window's panel, which
 * the caller has already opened. Each step tells the panels, so the right one shows that it is reading.
 */
async function runAction(name, windowId, tab, selectionText) {
  if (!isAction(name) || !Number.isSafeInteger(windowId)) return;
  notify(windowId, true);
  let entry;
  try {
    entry = { action: name, attachment: await readTab(tab ?? (await activeTab(windowId)), ACTIONS[name].reads, selectionText) };
  } catch (error) {
    entry = { action: name, error: toWaslError(error) };
  }
  picked.set(windowId, entry);
  notify(windowId, false);
}

function notify(windowId, reading) {
  for (const port of panels) port.postMessage({ type: 'action', windowId, reading });
}

async function chat(request, state, port, runs) {
  if (!state.session) throw waslError('not_connected', 'No Wasl session.');
  // Each user turn carries the page attached to it, if any, so a follow-up question still has the page.
  const turns = Array.isArray(request.messages) ? request.messages : [];
  const messages = turns.map((turn) => ({
    role: turn?.role,
    text: turn?.role === 'user' ? withAttachment(String(turn.text ?? ''), sanitizeAttachment(turn.attachment)) : turn?.text,
  }));
  const params = { model: AUTO_MODEL, messages, locale: request.locale === 'ar' ? 'ar' : 'en', chatId: request.chatId };
  const controller = new AbortController();
  runs.set(request.id, controller);
  try {
    for (let attempt = 0; ; attempt += 1) {
      let wrote = false;
      let busy = false;
      await streamChat(fetchFn, state.server, state.session.token, params, (event) => {
        if (event.type === 'delta') wrote = true;
        if (event.type === 'error' && event.code === 'model_busy' && !wrote && attempt === 0) {
          busy = true;
          return;
        }
        port.postMessage({ type: 'event', id: request.id, event: pickEvent(event) });
      }, controller.signal);
      if (!busy) return true;
      await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
      if (controller.signal.aborted) throw waslError('aborted', 'Stopped.');
    }
  } catch (error) {
    // A session the server no longer knows is dropped.
    if (error?.status === 401) await browser.storage.local.set({ session: null });
    throw error;
  } finally {
    runs.delete(request.id);
  }
}

/** Only the fields the panel shows. App tool events wait for the built-in tools (docs/ARCHITECTURE.md section 5). */
function pickEvent(event) {
  if (event.type === 'delta') return { type: 'delta', text: typeof event.text === 'string' ? event.text : '' };
  if (event.type === 'error') {
    return { type: 'error', code: typeof event.code === 'string' ? event.code : 'unknown', message: String(event.message ?? '') };
  }
  return { type: event.type };
}

browser.runtime.onConnect.addListener((port) => {
  if (!isPanelSender(port.sender, browser.runtime.id, PANEL_URL)) {
    port.disconnect();
    return;
  }
  // Each panel (one per window) has its own runs; closing it stops them.
  const runs = new Map();
  panels.add(port);
  port.onMessage.addListener(async (request) => {
    if (!request || typeof request !== 'object' || !PANEL_REQUESTS.has(request.type)) return;
    try {
      const value = await handle(request, port, runs);
      port.postMessage({ type: 'reply', reply: request.reply, ok: true, value });
    } catch (error) {
      port.postMessage({ type: 'reply', reply: request.reply, ok: false, error: toWaslError(error) });
    }
  });
  port.onDisconnect.addListener(() => {
    panels.delete(port);
    for (const controller of runs.values()) controller.abort();
  });
});

/*
 * The page actions in the page's context menu. Firefox puts an add-on's items under one submenu with its
 * name, Wasl. Summarise and Ask show on a page, Explain and Translate on a selection.
 */
const MENU = [
  { id: 'summarise', contexts: ['page'], title: browser.i18n.getMessage('menuSummarise') },
  { id: 'ask-page', contexts: ['page'], title: browser.i18n.getMessage('menuAskPage') },
  { id: 'explain-selection', contexts: ['selection'], title: browser.i18n.getMessage('menuExplain') },
  { id: 'translate', contexts: ['selection'], title: browser.i18n.getMessage('menuTranslate') },
];
for (const item of MENU) browser.menus.create({ ...item, documentUrlPatterns: ['http://*/*', 'https://*/*'] });

browser.menus.onClicked.addListener((info, tab) => {
  if (!isAction(info.menuItemId) || !tab) return;
  // Opening the sidebar needs the click, so it comes before anything that waits.
  browser.sidebarAction.open().catch(() => {});
  runAction(info.menuItemId, tab.windowId, tab, info.selectionText);
});

// The same actions from the browser frame (the address bar's actions), which opens the panel itself
// (api/parent.js).
browser.sadimWasl?.onAction.addListener(({ action, windowId }) => runAction(action, windowId));
