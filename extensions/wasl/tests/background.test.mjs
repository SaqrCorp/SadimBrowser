// SPDX-License-Identifier: Apache-2.0
// The background run against a fake `browser`: who it answers, when it reads or changes a tab, where the token
// goes, the "Sign in with Saqr ID" sign-in (from the panel, Settings and the first run), and browse mode's steps.
// Run: node --test extensions/wasl/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_SERVER, SAQR_ID_ORIGIN } from '../extension/lib/address.js';

const PANEL = 'moz-extension://uuid/panel/panel.html';
const SERVER = 'https://wasl.example';
const store = { server: SERVER, session: { kind: 'account', token: 'secret-token', email: 'a@b.c', name: 'A' } };
const scripted = [];
const fetched = [];
/** SSE bodies for the next /api/chat requests, in order; an empty queue answers one word and done. */
const streams = [];
let tokenAnswer = () => Response.json({ account: { email: 'new@b.c', name: 'New' }, token: 'fresh-token' });
let tabs = [{ id: 7, url: 'https://news.example/story', title: 'Story', active: true, windowId: 1 }];
let selection = 'A selected line.';
let pageResult = (op) => ({ ok: true, op });
let onConnect;
let onMenuClicked;
let onAction;
let onWindowRemoved;
let onAccountRequest;
/** What the background told the frame about the account (setAccount), oldest first. */
const accounts = [];
/** A private window the add-on cannot see (Firefox refuses its id), and one it is told is private. */
const HIDDEN_PRIVATE_WINDOW = 3;
const PRIVATE_WINDOW = 4;
const menus = [];
const created = [];
const removed = [];
const updated = [];
let nextTabId = 100;
const updatedListeners = new Set();
const removedListeners = new Set();

/** Tell the background a tab changed, as Firefox's tabs.onUpdated would, honouring each listener's tab filter. */
function fireUpdated(tabId, changeInfo) {
  const tab = tabs.find((t) => t.id === tabId) ?? { id: tabId, ...changeInfo };
  for (const { listener, filter } of [...updatedListeners]) {
    if (filter?.tabId !== undefined && filter.tabId !== tabId) continue;
    listener(tabId, changeInfo, tab);
  }
}
function fireRemoved(tabId) {
  for (const listener of [...removedListeners]) listener(tabId, {});
}

globalThis.browser = {
  runtime: {
    id: 'wasl@sadim',
    getURL: (path) => `moz-extension://uuid/${path}`,
    onConnect: { addListener: (listener) => (onConnect = listener) },
  },
  storage: {
    local: {
      get: async (keys) => Object.fromEntries(keys.map((key) => [key, structuredClone(store[key])])),
      set: async (values) => Object.assign(store, values),
    },
  },
  tabs: {
    query: async ({ windowId }) => tabs.filter((tab) => tab.windowId === windowId && tab.active),
    create: async (details) => {
      const tab = { id: nextTabId++, url: details.url, windowId: details.windowId, active: false };
      created.push(details);
      return tab;
    },
    remove: async (tabId) => {
      removed.push(tabId);
    },
    update: async (tabId, details) => {
      updated.push([tabId, details]);
      queueMicrotask(() => fireUpdated(tabId, { status: 'complete' }));
      return {};
    },
    goBack: async (tabId) => {
      updated.push([tabId, 'back']);
      queueMicrotask(() => fireUpdated(tabId, { status: 'complete' }));
    },
    onUpdated: {
      addListener: (listener, filter) => updatedListeners.add({ listener, filter }),
      removeListener: (listener) => {
        for (const entry of updatedListeners) if (entry.listener === listener) updatedListeners.delete(entry);
      },
    },
    onRemoved: {
      addListener: (listener) => removedListeners.add(listener),
      removeListener: (listener) => removedListeners.delete(listener),
    },
  },
  scripting: {
    executeScript: async (details) => {
      scripted.push(details);
      if (details.func.name === 'readSelection') return [{ result: { title: 'Story', text: selection, total: selection.length } }];
      if (details.func.name === 'pageTool') return [{ result: pageResult(details.args[0], details.args[1]) }];
      return [{ result: { title: 'Story', text: 'The page text.', total: 14 } }];
    },
  },
  i18n: { getMessage: (key) => key },
  menus: {
    create: (item) => menus.push(item),
    onClicked: { addListener: (listener) => (onMenuClicked = listener) },
  },
  // Wasl's button asks the frame to toggle the docked panel (owner, 2026-12-21).
  browserAction: { onClicked: { addListener: () => {} } },
  sadimWasl: {
    onAction: { addListener: (listener) => (onAction = listener) },
    onAccountRequest: { addListener: (listener) => (onAccountRequest = listener) },
    setAccount: (account) => accounts.push(structuredClone(account)),
  },
  windows: {
    get: async (windowId) => {
      if (windowId === HIDDEN_PRIVATE_WINDOW) throw new Error(`Invalid window ID: ${windowId}`);
      return { id: windowId, incognito: windowId === PRIVATE_WINDOW };
    },
    onRemoved: { addListener: (listener) => (onWindowRemoved = listener) },
  },
};

function sse(...events) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const event of events) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        controller.close();
      },
    }),
    { status: 200 },
  );
}

globalThis.fetch = async (url, init) => {
  fetched.push({ url, init });
  if (url.endsWith('/api/auth/connect/token')) return tokenAnswer();
  if (url.endsWith('/api/auth/logout')) return new Response(null, { status: 204 });
  const next = streams.shift();
  return next ? sse(...next) : sse({ type: 'delta', text: 'Answer' }, { type: 'done' });
};

await import('../extension/background.js');

function connect(sender = { id: 'wasl@sadim', url: PANEL }) {
  const sent = [];
  const listeners = [];
  const disconnects = [];
  let disconnected = false;
  const port = {
    sender,
    postMessage: (message) => sent.push(message),
    disconnect: () => (disconnected = true),
    onMessage: { addListener: (listener) => listeners.push(listener) },
    onDisconnect: { addListener: (listener) => disconnects.push(listener) },
  };
  onConnect(port);
  return {
    sent,
    get disconnected() {
      return disconnected;
    },
    listeners,
    close: () => disconnects.forEach((listener) => listener()),
    /** Send a request without waiting for its reply (a chat that waits on a step). */
    send(request) {
      for (const listener of listeners) listener(request);
    },
    async ask(request) {
      for (const listener of listeners) await listener(request);
      return sent.findLast((message) => message.type === 'reply' && message.reply === request.reply);
    },
    reply(n) {
      return sent.find((message) => message.type === 'reply' && message.reply === n);
    },
  };
}

/** Wait for the background's work, which runs after the call returns. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
async function until(check, what) {
  for (let i = 0; i < 200; i += 1) {
    const value = check();
    if (value) return value;
    await settle();
  }
  assert.fail(`timed out waiting for ${what}`);
}
const chatCalls = () => fetched.filter((f) => f.url.endsWith('/api/chat'));
const bodyOf = (call) => JSON.parse(call.init.body);

test('a port from a tab, another add-on or a page is cut off unanswered', () => {
  for (const sender of [
    { id: 'wasl@sadim', url: PANEL, tab: { id: 7 } },
    { id: 'other@example', url: PANEL },
    { id: 'wasl@sadim', url: 'https://evil.example/' },
  ]) {
    const port = connect(sender);
    assert.equal(port.disconnected, true);
    assert.equal(port.listeners.length, 0);
  }
});

test('the panel sees its connection but never the token', async () => {
  const port = connect();
  const reply = await port.ask({ type: 'state', reply: 1 });
  assert.equal(reply.ok, true);
  assert.deepEqual(reply.value.connection, { email: 'a@b.c', name: 'A' });
  assert.equal(reply.value.connecting, false);
  assert.ok(!JSON.stringify(port.sent).includes('secret-token'));
  for (const gone of ['signIn', 'secondFactor', 'guest', 'readCookies']) {
    assert.equal(await port.ask({ type: gone, reply: 2 }), undefined, `${gone} is dropped`);
  }
});

test('no tab is read until the user attaches, and then only a web page', async () => {
  scripted.length = 0;
  const port = connect();
  await port.ask({ type: 'chat', reply: 2, id: 'r1', chatId: 'sadim-1', windowId: 1, locale: 'en', messages: [{ role: 'user', text: 'Hi' }] });
  assert.equal(scripted.length, 0, 'a chat reads no tab');

  const attached = await port.ask({ type: 'attach', reply: 3, windowId: 1 });
  assert.equal(attached.ok, true);
  assert.equal(scripted.length, 1);
  assert.equal(scripted[0].target.tabId, 7);
  assert.equal(scripted[0].func.name, 'readPage');
  assert.deepEqual(attached.value, { title: 'Story', url: 'https://news.example/story', kind: 'page', text: 'The page text.', clipped: false });

  const selected = await port.ask({ type: 'attach', reply: 4, windowId: 1, kind: 'selection' });
  assert.equal(scripted[1].func.name, 'readSelection');
  assert.equal(selected.value.kind, 'selection');

  for (const url of ['about:preferences', `${SERVER}/connect?client=sadim`, 'file:///etc/passwd']) {
    tabs = [{ id: 8, url, title: 'Not a page', active: true, windowId: 1 }];
    const refused = await port.ask({ type: 'attach', reply: 5, windowId: 1 });
    assert.equal(refused.ok, false, url);
    assert.equal(refused.error.code, 'not_a_page');
  }
  assert.equal(scripted.length, 2);
  tabs = [{ id: 7, url: 'https://news.example/story', title: 'Story', active: true, windowId: 1 }];
});

test('the token and the attached page go only to the Wasl server, with the message they belong to', async () => {
  fetched.length = 0;
  const port = connect();
  const page = { title: 'Story', url: 'https://news.example/story', text: 'The page text.', clipped: false };
  const reply = await port.ask({ type: 'chat', reply: 1, id: 'r2', locale: 'ar', chatId: 'sadim-x', windowId: 1, messages: [{ role: 'user', text: 'Summarize', attachment: page }] });
  assert.equal(reply.ok, true);
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0].url, 'https://wasl.example/api/chat');
  assert.equal(fetched[0].init.headers.Authorization, 'Bearer secret-token');
  assert.equal(fetched[0].init.credentials, 'omit');
  const body = bodyOf(fetched[0]);
  assert.equal(body.locale, 'ar');
  assert.equal(body.temporary, true);
  assert.equal(body.appTools, undefined, 'no app tools while browse mode is off');
  assert.match(body.messages[0].text, /<page>\nThe page text\.\n<\/page>\n\nSummarize$/);
  assert.deepEqual(port.sent.filter((m) => m.type === 'event').map((m) => m.event), [{ type: 'delta', text: 'Answer' }]);
});

test('a new server address drops the session', async () => {
  const saved = store.session;
  const port = connect();
  const bad = await port.ask({ type: 'setServer', reply: 1, server: 'http://example.com' });
  assert.equal(bad.error.code, 'invalid_server');
  const good = await port.ask({ type: 'setServer', reply: 2, server: 'http://localhost:8787/x' });
  assert.equal(good.value.server, 'http://localhost:8787');
  assert.equal(good.value.connection, null);
  assert.equal(store.session, null);
  Object.assign(store, { server: SERVER, session: saved });
});

/* Sign in with Saqr ID */

async function startConnect(port, reply) {
  created.length = 0;
  const answer = await port.ask({ type: 'connect', reply, windowId: 1 });
  assert.equal(answer.ok, true);
  assert.equal(answer.value.connecting, true);
  assert.equal(created.length, 1);
  const url = new URL(created[0].url);
  return { url, tabId: nextTabId - 1 };
}

test('Sign in with Saqr ID opens the connect page with a PKCE challenge and a state', async () => {
  const port = connect();
  const { url, tabId } = await startConnect(port, 1);
  assert.equal(`${url.origin}${url.pathname}`, `${SERVER}/connect`);
  assert.equal(url.searchParams.get('client'), 'sadim');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.match(url.searchParams.get('state'), /^[A-Za-z0-9_-]{32}$/);
  assert.match(url.searchParams.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
  assert.equal(created[0].windowId, 1);
  assert.ok(!JSON.stringify(port.sent).includes(url.searchParams.get('state')), 'the state never reaches the panel');
  await port.ask({ type: 'cancelConnect', reply: 2 });
  assert.ok(removed.includes(tabId), 'Cancel closes the Wasl tab');
});

test('the done page signs in: state checked, tab closed, code and verifier traded for a token', async () => {
  const saved = store.session;
  store.session = null;
  fetched.length = 0;
  const port = connect();
  const { url, tabId } = await startConnect(port, 1);
  const state = url.searchParams.get('state');

  // Another tab reaching a done address, and this tab on another page, change nothing.
  fireUpdated(tabId + 50, { url: `${SERVER}/connect/done#code=stolen&state=${state}` });
  fireUpdated(tabId, { url: `${SERVER}/connect?client=sadim` });
  fireUpdated(tabId, { url: `https://evil.example/connect/done#code=c&state=${state}` });
  await settle();
  assert.equal(fetched.length, 0);

  fireUpdated(tabId, { url: `${SERVER}/connect/done#code=one-time.code_1&state=${state}` });
  const done = await until(() => port.sent.find((m) => m.type === 'connect'), 'the sign-in');
  assert.equal(done.ok, true);
  assert.deepEqual(done.view.connection, { email: 'new@b.c', name: 'New' });
  assert.ok(removed.includes(tabId), 'the Wasl tab is closed');
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0].url, `${SERVER}/api/auth/connect/token`);
  assert.equal(fetched[0].init.method, 'POST');
  assert.equal(fetched[0].init.credentials, 'omit');
  assert.equal(fetched[0].init.redirect, 'manual');
  assert.equal(fetched[0].init.headers.Authorization, undefined);
  const { code, codeVerifier } = bodyOf(fetched[0]);
  assert.equal(code, 'one-time.code_1');
  assert.match(codeVerifier, /^[A-Za-z0-9_-]{43,128}$/);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier)));
  assert.equal(Buffer.from(digest).toString('base64url'), url.searchParams.get('code_challenge'));
  assert.equal(store.session.token, 'fresh-token');
  assert.ok(!JSON.stringify(port.sent).includes('fresh-token'));
  assert.ok(!JSON.stringify(port.sent).includes(codeVerifier));
  store.session = saved;
});

test('a done page for another request, Cancel, a closed tab and a refused code each end the sign-in', async () => {
  const saved = store.session;
  store.session = null;
  const port = connect();
  fetched.length = 0;

  let { tabId } = await startConnect(port, 1);
  fireUpdated(tabId, { url: `${SERVER}/connect/done#code=c&state=not-the-state` });
  let ended = await until(() => port.sent.findLast((m) => m.type === 'connect'), 'the state check');
  assert.equal(ended.error.code, 'connect_state');
  assert.equal(fetched.length, 0, 'no code is traded for a state that does not match');

  port.sent.length = 0;
  let url;
  ({ url, tabId } = await startConnect(port, 2));
  fireUpdated(tabId, { url: `${SERVER}/connect/done#error=access_denied&state=${url.searchParams.get('state')}` });
  ended = await until(() => port.sent.findLast((m) => m.type === 'connect'), 'Cancel');
  assert.equal(ended.error.code, 'connect_denied');

  port.sent.length = 0;
  ({ tabId } = await startConnect(port, 3));
  fireRemoved(tabId);
  ended = await until(() => port.sent.findLast((m) => m.type === 'connect'), 'the closed tab');
  assert.equal(ended.error.code, 'connect_closed');
  assert.equal(ended.view.connecting, false);

  port.sent.length = 0;
  tokenAnswer = () => Response.json({ error: 'invalid_code' }, { status: 400 });
  ({ url, tabId } = await startConnect(port, 4));
  fireUpdated(tabId, { url: `${SERVER}/connect/done#code=old&state=${url.searchParams.get('state')}` });
  ended = await until(() => port.sent.findLast((m) => m.type === 'connect'), 'the refused code');
  assert.equal(ended.error.code, 'invalid_code');
  assert.equal(store.session, null);
  tokenAnswer = () => Response.json({ account: { email: 'new@b.c', name: 'New' }, token: 'fresh-token' });
  store.session = saved;
});

test('sign out ends the session on the server with the bearer token, then forgets it', async () => {
  const saved = store.session;
  fetched.length = 0;
  const port = connect();
  const reply = await port.ask({ type: 'signOut', reply: 1 });
  assert.equal(reply.value.connection, null);
  assert.equal(fetched[0].url, `${SERVER}/api/auth/logout`);
  assert.equal(fetched[0].init.headers.Authorization, 'Bearer secret-token');
  assert.equal(store.session, null);
  assert.equal(accounts.at(-1), null, 'the frame hears the browser signed out');
  store.session = saved;
});

/* Saqr ID for the whole browser: the frame's side is features/SadimSaqrId.sys.mjs, through api/parent.js */

test('the frame learns who is signed in, never the token', () => {
  assert.deepEqual(accounts[0], { email: 'a@b.c', name: 'A' }, 'told at start');
  assert.ok(!JSON.stringify(accounts).includes('token'));
});

test("Wasl's own service signs in on Saqr ID's site, and ends on Wasl's or Saqr ID's done page only", async () => {
  // The contract's addresses (SaqrCorp/Wasl docs/SAQR_ID.md).
  assert.equal(SAQR_ID_ORIGIN, 'https://id.saqrcorp.tech');
  assert.equal(DEFAULT_SERVER, 'https://wasl.saqrcorp.tech');
  const saved = { server: store.server, session: store.session };
  Object.assign(store, { server: DEFAULT_SERVER, session: null });
  const port = connect();

  for (const doneOrigin of [DEFAULT_SERVER, SAQR_ID_ORIGIN]) {
    fetched.length = 0;
    port.sent.length = 0;
    store.session = null;
    const { url, tabId } = await startConnect(port, 1);
    assert.equal(`${url.origin}${url.pathname}`, `${SAQR_ID_ORIGIN}/connect`);
    assert.equal(url.searchParams.get('client'), 'sadim');
    const state = url.searchParams.get('state');
    fireUpdated(tabId, { url: `${SAQR_ID_ORIGIN}.evil.example/connect/done#code=stolen&state=${state}` });
    fireUpdated(tabId, { url: `https://evil.example/connect/done#code=stolen&state=${state}` });
    await settle();
    assert.equal(fetched.length, 0, 'another origin ends nothing');

    fireUpdated(tabId, { url: `${doneOrigin}/connect/done#code=one-time&state=${state}` });
    const done = await until(() => port.sent.find((m) => m.type === 'connect'), 'the sign-in');
    assert.equal(done.ok, true, doneOrigin);
    assert.deepEqual(fetched.map((f) => f.url), [`${SAQR_ID_ORIGIN}/api/auth/connect/token`]);
    assert.equal(fetched[0].init.credentials, 'omit');
    assert.equal(store.session.token, 'fresh-token');
    assert.deepEqual(accounts.at(-1), { email: 'new@b.c', name: 'New' }, 'the frame hears the new account');
  }

  // The panel signs in with the same session from then on: its chats carry it to Wasl's service.
  fetched.length = 0;
  await port.ask({ type: 'chat', reply: 9, id: 'sso', chatId: 'sadim-sso', windowId: 1, locale: 'en', messages: [{ role: 'user', text: 'Hi' }] });
  assert.equal(chatCalls()[0].url, `${DEFAULT_SERVER}/api/chat`);
  assert.equal(chatCalls()[0].init.headers.Authorization, 'Bearer fresh-token');
  Object.assign(store, saved);
});

test('Settings and the first run sign in through a normal window only, never a private one', async () => {
  const saved = store.session;
  store.session = null;
  created.length = 0;
  for (const windowId of [HIDDEN_PRIVATE_WINDOW, PRIVATE_WINDOW]) {
    onAccountRequest({ request: 'signIn', windowId });
    onAccountRequest({ request: 'openSignOutPage', windowId });
  }
  await settle();
  await settle();
  assert.deepEqual(created, [], 'no Saqr ID tab in a private window');

  const port = connect();
  const refused = await port.ask({ type: 'connect', reply: 1, windowId: PRIVATE_WINDOW });
  assert.equal(refused.ok, false);
  assert.equal(created.length, 0);

  onAccountRequest({ request: 'signIn', windowId: 1 });
  await until(() => created.length === 1, 'the sign-in tab');
  assert.equal(created[0].windowId, 1);
  assert.equal(new URL(created[0].url).pathname, '/connect');
  fireRemoved(nextTabId - 1);
  await until(() => port.sent.find((m) => m.type === 'connect'), 'the closed tab');

  onAccountRequest({ request: 'openSignOutPage', windowId: 1 });
  await until(() => created.length === 2, "Saqr ID's sign-out page");
  assert.deepEqual(created[1], { url: `${SAQR_ID_ORIGIN}/signout?client=sadim`, windowId: 1 });
  store.session = saved;
});

test('a browser already signed in opens no second sign-in', async () => {
  created.length = 0;
  onAccountRequest({ request: 'signIn', windowId: 1 });
  await settle();
  await settle();
  assert.equal(created.length, 0);
});

test('Sign out of Saqr ID in Settings ends the session, then tells the frame and every panel', async () => {
  const saved = store.session;
  fetched.length = 0;
  const port = connect();
  onAccountRequest({ request: 'signOut' });
  const signedOut = await until(() => port.sent.find((m) => m.type === 'account'), 'the panels');
  assert.equal(signedOut.view.connection, null);
  assert.deepEqual(fetched.map((f) => [f.url, f.init.headers.Authorization]), [[`${SERVER}/api/auth/logout`, 'Bearer secret-token']]);
  assert.equal(store.session, null);
  assert.equal(accounts.at(-1), null);
  assert.ok(!JSON.stringify(port.sent).includes('secret-token'));
  store.session = saved;
});

/* Page actions */

test('the page actions are four menu items, on web pages only', () => {
  assert.deepEqual(
    menus.map(({ id, contexts }) => [id, contexts.join()]),
    [['summarise', 'page'], ['ask-page', 'page'], ['explain-selection', 'selection'], ['translate', 'selection']],
  );
  for (const item of menus) assert.deepEqual(item.documentUrlPatterns, ['http://*/*', 'https://*/*']);
});

test('a page action reads only the tab it was picked on, and only what it needs', async () => {
  tabs = [
    { id: 7, url: 'https://news.example/story', title: 'Story', active: true, windowId: 1 },
    { id: 9, url: 'https://other.example/', title: 'Other', active: true, windowId: 2 },
  ];
  scripted.length = 0;
  const panel = connect();
  assert.equal(scripted.length, 0, 'opening the panel reads nothing');

  onMenuClicked({ menuItemId: 'summarise' }, tabs[0]);
  // The panel is the add-on's own popup now (owner, 2026-12-21), so a context-menu click runs the action and opens
  // nothing: there is no sidebar to open.
  await until(() => panel.sent.filter((m) => m.type === 'action').length === 2, 'the read');
  assert.deepEqual(scripted.map((s) => [s.target.tabId, s.func.name]), [[7, 'readPage']]);
  assert.deepEqual(panel.sent.filter((m) => m.type === 'action').map((m) => [m.windowId, m.reading]), [[1, true], [1, false]]);

  assert.equal((await panel.ask({ type: 'takeAction', reply: 1, windowId: 2 })).value, null, 'another window gets nothing');
  const taken = await panel.ask({ type: 'takeAction', reply: 2, windowId: 1 });
  assert.equal(taken.value.action, 'summarise');
  assert.deepEqual(taken.value.attachment, { title: 'Story', url: 'https://news.example/story', kind: 'page', text: 'The page text.', clipped: false });
  assert.equal((await panel.ask({ type: 'takeAction', reply: 3, windowId: 1 })).value, null, 'handed over once');

  scripted.length = 0;
  onMenuClicked({ menuItemId: 'translate', selectionText: 'A selected line.' }, tabs[0]);
  await until(() => scripted.length === 1 && panel.sent.filter((m) => m.type === 'action').length === 4, 'the selection');
  assert.deepEqual(scripted.map((s) => [s.target.tabId, s.func.name]), [[7, 'readSelection']]);
  const translated = await panel.ask({ type: 'takeAction', reply: 4, windowId: 1 });
  assert.equal(translated.value.attachment.kind, 'selection');
  assert.equal(translated.value.attachment.text, 'A selected line.');
});

test('the address bar action reads the active tab of its own window', async () => {
  scripted.length = 0;
  const panel = connect();
  onAction({ action: 'explain-selection', windowId: 2 });
  await until(() => panel.sent.filter((m) => m.type === 'action').length === 2, 'the read');
  assert.deepEqual(scripted.map((s) => s.target.tabId), [9]);
  const taken = await panel.ask({ type: 'takeAction', reply: 1, windowId: 2 });
  assert.equal(taken.value.attachment.url, 'https://other.example/');

  selection = '';
  onAction({ action: 'translate', windowId: 2 });
  await until(() => panel.sent.filter((m) => m.type === 'action').length === 4, 'the second read');
  const empty = await panel.ask({ type: 'takeAction', reply: 2, windowId: 2 });
  assert.equal(empty.value.error.code, 'no_selection', 'nothing selected: a notice, nothing sent');
  assert.equal(empty.value.attachment, undefined);
  selection = 'A selected line.';
});

test('an action no panel took goes when its window closes', async () => {
  const panel = connect();
  onAction({ action: 'summarise', windowId: 2 });
  await until(() => panel.sent.filter((m) => m.type === 'action').length === 2, 'the read');
  onWindowRemoved(2);
  assert.equal((await panel.ask({ type: 'takeAction', reply: 1, windowId: 2 })).value, null);
});

test('a panel that closes while its reply is on the way leaves nothing rejected', async () => {
  const panel = connect();
  const sent = [];
  let closed = false;
  // A closed port throws on postMessage, as Firefox's does.
  const port = {
    sender: { id: 'wasl@sadim', url: PANEL },
    postMessage(message) {
      if (closed) throw new Error('Attempt to postMessage on disconnected port');
      sent.push(message);
    },
    disconnect() {},
    onMessage: { addListener: (listener) => (port.listener = listener) },
    onDisconnect: { addListener: (listener) => (port.closeListener = listener) },
  };
  onConnect(port);
  closed = true;
  port.closeListener();
  await port.listener({ type: 'state', reply: 1 });
  assert.deepEqual(sent, []);
  panel.close();
});

test('a chat sent just before its panel closes does not start', async () => {
  fetched.length = 0;
  const port = {
    sender: { id: 'wasl@sadim', url: PANEL },
    postMessage() {},
    disconnect() {},
    onMessage: { addListener: (listener) => (port.listener = listener) },
    onDisconnect: { addListener: (listener) => (port.closeListener = listener) },
  };
  onConnect(port);
  // The request is waiting for load() when the panel closes.
  const pending = port.listener({ type: 'chat', reply: 1, id: 'c1', chatId: 'sadim-c', windowId: 1, locale: 'en', messages: [{ role: 'user', text: 'Go' }] });
  port.closeListener();
  await pending;
  assert.equal(chatCalls().length, 0);
});

test('unknown actions, other menu items and pages that are not web pages read nothing', async () => {
  scripted.length = 0;
  const panel = connect();
  onAction({ action: 'readCookies', windowId: 1 });
  onMenuClicked({ menuItemId: 'other' }, tabs[0]);
  onMenuClicked({ menuItemId: 'summarise' }, { id: 3, url: 'about:preferences', windowId: 1 });
  await until(() => panel.sent.filter((m) => m.type === 'action').length === 2, 'the refusal');
  assert.equal(scripted.length, 0);
  const refused = await panel.ask({ type: 'takeAction', reply: 1, windowId: 1 });
  assert.equal(refused.value.error.code, 'not_a_page');
});

/* Browse mode */

const chat = (id, chatId) => ({ type: 'chat', reply: 90, id, chatId, windowId: 1, locale: 'en', messages: [{ role: 'user', text: 'Go' }] });
const tool = (stepId, name, args = {}) => [{ type: 'client_tool', stepId, call: { name, args } }, { type: 'done' }];

test('app tools go with a chat only while the user has browse mode on for that chat', async () => {
  tabs = [{ id: 7, url: 'https://news.example/story', title: 'Story', active: true, windowId: 1 }];
  fetched.length = 0;
  const port = connect();
  await port.ask(chat('b1', 'sadim-b'));
  assert.equal(bodyOf(chatCalls()[0]).appTools, undefined);

  assert.equal((await port.ask({ type: 'setBrowse', reply: 2, on: true, chatId: 'sadim-b' })).value.on, true);
  await port.ask(chat('b2', 'sadim-b'));
  const tools = bodyOf(chatCalls()[1]).appTools;
  assert.deepEqual(tools.map((t) => t.name), ['app_read_page', 'app_find_on_page', 'app_open_url', 'app_click', 'app_type', 'app_scroll', 'app_back']);

  await port.ask(chat('b3', 'sadim-other'));
  assert.equal(bodyOf(chatCalls()[2]).appTools, undefined, 'another chat: off');

  await port.ask({ type: 'setBrowse', reply: 3, on: false, chatId: 'sadim-b' });
  await port.ask(chat('b4', 'sadim-b'));
  assert.equal(bodyOf(chatCalls()[3]).appTools, undefined, 'switched off');

  const fresh = connect();
  await fresh.ask(chat('b5', 'sadim-b'));
  assert.equal(bodyOf(chatCalls()[4]).appTools, undefined, 'a newly opened panel starts with browse mode off');
});

test('a tool call in a chat without browse mode never runs', async () => {
  scripted.length = 0;
  updated.length = 0;
  const port = connect();
  streams.push(tool('s1', 'app_open_url', { url: 'https://example.com/' }));
  const reply = await port.ask(chat('c1', 'sadim-c'));
  assert.equal(reply.ok, false);
  assert.equal(reply.error.code, 'bad_response');
  assert.equal(updated.length, 0);
  assert.equal(scripted.length, 0);
});

test('a step that changes the page waits for Run; reading steps run at once; results go back per the contract', async () => {
  tabs = [{ id: 7, url: 'https://news.example/story', title: 'Story', active: true, windowId: 1 }];
  fetched.length = 0;
  scripted.length = 0;
  updated.length = 0;
  pageResult = (op) => (op === 'read' ? { ok: true, title: 'Story', url: 'https://news.example/story', text: 'Body', total: 4, elements: [{ n: 1, kind: 'link', label: 'More' }] } : { ok: true });
  const port = connect();
  await port.ask({ type: 'setBrowse', reply: 1, on: true, chatId: 'sadim-d' });
  streams.push(tool('s1', 'app_open_url', { url: 'https://example.com/a' }), tool('s2', 'app_read_page'), [{ type: 'delta', text: 'Done.' }, { type: 'done' }]);
  port.send(chat('d1', 'sadim-d'));

  const ask = await until(() => port.sent.find((m) => m.type === 'step' && m.step.status === 'ask'), 'the card');
  assert.deepEqual(
    { stepId: ask.step.stepId, tool: ask.step.tool, host: ask.step.host, url: ask.step.url },
    { stepId: 's1', tool: 'app_open_url', host: 'example.com', url: 'https://example.com/a' },
  );
  await settle();
  assert.equal(updated.length, 0, 'nothing opens before Run');
  assert.equal(chatCalls().length, 1);

  await port.ask({ type: 'stepAnswer', reply: 2, id: 'd1', stepId: 'other', run: true });
  await settle();
  assert.equal(updated.length, 0, 'an answer for another step runs nothing');

  await port.ask({ type: 'stepAnswer', reply: 3, id: 'd1', stepId: 's1', run: true });
  const reply = await until(() => port.reply(90), 'the end of the run');
  assert.equal(reply.ok, true);
  assert.deepEqual(updated, [[7, { url: 'https://example.com/a' }]]);
  assert.deepEqual(scripted.map((s) => [s.target.tabId, s.func.name, s.args[0]]), [[7, 'pageTool', 'read']]);

  const calls = chatCalls();
  assert.equal(calls.length, 3);
  const first = bodyOf(calls[1]);
  assert.equal(calls[1].init.headers['x-wasl-resume'], 's1');
  assert.deepEqual(first.clientResult.call, { name: 'app_open_url', args: { url: 'https://example.com/a' } });
  assert.equal(first.clientResult.stepId, 's1');
  assert.equal(first.clientResult.ok, true);
  assert.equal(first.appSteps, undefined, 'no appSteps on the first follow-up');
  assert.deepEqual(first.messages, bodyOf(calls[0]).messages, 'the same messages');
  assert.deepEqual(first.appTools, bodyOf(calls[0]).appTools, 'the same tools');

  const second = bodyOf(calls[2]);
  assert.equal(calls[2].init.headers['x-wasl-resume'], 's2');
  assert.equal(second.clientResult.stepId, 's2');
  assert.match(second.clientResult.output, /^Title: Story\nAddress: https:\/\/news\.example\/story/);
  assert.deepEqual(second.appSteps, [{ call: first.clientResult.call, ok: true, output: first.clientResult.output }]);
  const statuses = port.sent.filter((m) => m.type === 'step').map((m) => [m.step.stepId, m.step.status]);
  assert.deepEqual(statuses, [['s1', 'ask'], ['s1', 'running'], ['s1', 'done'], ['s2', 'running'], ['s2', 'done']]);
});

test('Skip runs nothing and tells Wasl so; Stop while a card waits runs nothing either', async () => {
  fetched.length = 0;
  updated.length = 0;
  const port = connect();
  await port.ask({ type: 'setBrowse', reply: 1, on: true, chatId: 'sadim-e' });
  streams.push(tool('s1', 'app_back'));
  port.send(chat('e1', 'sadim-e'));
  await until(() => port.sent.find((m) => m.type === 'step' && m.step.status === 'ask'), 'the card');
  await port.ask({ type: 'stepAnswer', reply: 2, id: 'e1', stepId: 's1', run: false });
  await until(() => port.reply(90), 'the end of the run');
  assert.equal(updated.length, 0);
  const result = bodyOf(chatCalls()[1]).clientResult;
  assert.equal(result.ok, false);
  assert.match(result.output, /chose Skip/);

  port.sent.length = 0;
  fetched.length = 0;
  streams.push(tool('s9', 'app_scroll', { direction: 'down' }));
  port.send(chat('e2', 'sadim-e'));
  await until(() => port.sent.find((m) => m.type === 'step' && m.step.status === 'ask'), 'the second card');
  await port.ask({ type: 'stop', reply: 3, id: 'e2' });
  const stopped = await until(() => port.reply(90), 'the stopped run');
  assert.equal(stopped.error.code, 'aborted');
  assert.equal(chatCalls().length, 1, 'nothing more is sent');
  assert.ok(!scripted.some((s) => s.args?.[0] === 'scroll'));
});

test('steps never run page code outside a web page, and typing passes the last read along', async () => {
  fetched.length = 0;
  scripted.length = 0;
  const port = connect();
  await port.ask({ type: 'setBrowse', reply: 1, on: true, chatId: 'sadim-f' });

  tabs = [{ id: 8, url: 'about:preferences', title: 'Settings', active: true, windowId: 1 }];
  streams.push(tool('s1', 'app_read_page'));
  await port.ask(chat('f1', 'sadim-f'));
  assert.equal(scripted.length, 0);
  assert.equal(bodyOf(chatCalls()[1]).clientResult.ok, false);
  assert.match(bodyOf(chatCalls()[1]).clientResult.output, /not a web page/);

  tabs = [{ id: 7, url: 'https://news.example/form', title: 'Form', active: true, windowId: 1 }];
  pageResult = (op, args) =>
    op === 'read'
      ? { ok: true, title: 'Form', url: 'https://news.example/form', text: '', total: 0, elements: [{ n: 1, kind: 'field', label: 'Search' }] }
      : { ok: true, kind: 'field', label: args.expect?.label, submitted: args.submit };
  fetched.length = 0;
  port.sent.length = 0;
  streams.push(tool('t1', 'app_type', { element: 1, text: 'cats' }));
  port.send(chat('f2', 'sadim-f'));
  await until(() => port.sent.find((m) => m.type === 'step' && m.step.status === 'ask'), 'the card');
  await port.ask({ type: 'stepAnswer', reply: 2, id: 'f2', stepId: 't1', run: true });
  await until(() => port.reply(90), 'the run');
  assert.equal(bodyOf(chatCalls()[1]).clientResult.ok, false, 'no read yet: nothing typed');
  assert.ok(!scripted.some((s) => s.args?.[0] === 'type'));

  fetched.length = 0;
  port.sent.length = 0;
  streams.push(tool('r1', 'app_read_page'), tool('t2', 'app_type', { element: 1, text: 'cats', submit: true }));
  port.send(chat('f3', 'sadim-f'));
  const card = await until(() => port.sent.find((m) => m.type === 'step' && m.step.status === 'ask'), 'the type card');
  assert.equal(card.step.label, 'Search');
  assert.equal(card.step.text, 'cats');
  assert.equal(card.step.submit, true);
  await port.ask({ type: 'stepAnswer', reply: 3, id: 'f3', stepId: 't2', run: true });
  await until(() => port.reply(90), 'the run');
  const typed = scripted.find((s) => s.args?.[0] === 'type');
  assert.deepEqual(typed.args[1], { element: 1, expect: { kind: 'field', label: 'Search' }, value: 'cats', submit: true });
});

test('a message runs at most six steps', async () => {
  fetched.length = 0;
  tabs = [{ id: 7, url: 'https://news.example/story', title: 'Story', active: true, windowId: 1 }];
  pageResult = () => ({ ok: true, title: 'Story', url: 'https://news.example/story', text: 'Body', total: 4, elements: [] });
  const port = connect();
  await port.ask({ type: 'setBrowse', reply: 1, on: true, chatId: 'sadim-g' });
  for (let i = 1; i <= 7; i += 1) streams.push(tool(`g${i}`, 'app_find_on_page', { text: `word ${i}` }));
  const reply = await port.ask(chat('g1', 'sadim-g'));
  assert.equal(reply.ok, false);
  assert.equal(reply.error.code, 'too_many_steps');
  const calls = chatCalls();
  assert.equal(calls.length, 7);
  assert.equal(bodyOf(calls[6]).appSteps.length, 5);
  streams.length = 0;
});
