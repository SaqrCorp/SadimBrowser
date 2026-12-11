// SPDX-License-Identifier: Apache-2.0
// The background run against a fake `browser`: who it answers, when it reads a tab, where the token goes.
// Run: node --test extensions/wasl/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';

const PANEL = 'moz-extension://uuid/panel/panel.html';
const store = { server: 'https://wasl.example', session: { kind: 'account', token: 'secret-token', email: 'a@b.c', name: 'A' } };
const scripted = [];
const fetched = [];
let tabs = [{ id: 7, url: 'https://news.example/story', title: 'Story', active: true, windowId: 1 }];
let selection = 'A selected line.';
let onConnect;
let onMenuClicked;
let onAction;
const menus = [];
let sidebarOpened = 0;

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
  tabs: { query: async ({ windowId }) => tabs.filter((tab) => tab.windowId === windowId) },
  scripting: {
    executeScript: async (details) => {
      scripted.push(details);
      if (details.func.name === 'readSelection') return [{ result: { title: 'Story', text: selection, total: selection.length } }];
      return [{ result: { title: 'Story', text: 'The page text.', total: 14 } }];
    },
  },
  i18n: { getMessage: (key) => key },
  menus: {
    create: (item) => menus.push(item),
    onClicked: { addListener: (listener) => (onMenuClicked = listener) },
  },
  sidebarAction: { open: async () => (sidebarOpened += 1) },
  sadimWasl: { onAction: { addListener: (listener) => (onAction = listener) } },
};
globalThis.fetch = async (url, init) => {
  fetched.push({ url, init });
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"type":"delta","text":"Answer"}\n\ndata: {"type":"done"}\n\n'));
        controller.close();
      },
    }),
    { status: 200 },
  );
};

await import('../extension/background.js');

function connect(sender) {
  const sent = [];
  const listeners = [];
  let disconnected = false;
  const port = {
    sender,
    postMessage: (message) => sent.push(message),
    disconnect: () => (disconnected = true),
    onMessage: { addListener: (listener) => listeners.push(listener) },
    onDisconnect: { addListener: () => {} },
  };
  onConnect(port);
  return {
    sent,
    get disconnected() {
      return disconnected;
    },
    listeners,
    async ask(request) {
      for (const listener of listeners) await listener(request);
      return sent.findLast((message) => message.type === 'reply' && message.reply === request.reply);
    },
  };
}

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
  const port = connect({ id: 'wasl@sadim', url: PANEL });
  const reply = await port.ask({ type: 'state', reply: 1 });
  assert.equal(reply.ok, true);
  assert.deepEqual(reply.value.connection, { kind: 'account', email: 'a@b.c', name: 'A' });
  assert.ok(!JSON.stringify(port.sent).includes('secret-token'));
  assert.equal(await port.ask({ type: 'readCookies', reply: 2 }), undefined, 'unknown requests are dropped');
});

test('no tab is read until the user attaches, and then only a web page', async () => {
  scripted.length = 0;
  const port = connect({ id: 'wasl@sadim', url: PANEL });
  await port.ask({ type: 'state', reply: 1 });
  await port.ask({ type: 'chat', reply: 2, id: 'r1', locale: 'en', messages: [{ role: 'user', text: 'Hi' }] });
  assert.equal(scripted.length, 0, 'a chat reads no tab');

  const attached = await port.ask({ type: 'attach', reply: 3, windowId: 1 });
  assert.equal(attached.ok, true);
  assert.equal(scripted.length, 1);
  assert.equal(scripted[0].target.tabId, 7);
  assert.deepEqual(attached.value, { title: 'Story', url: 'https://news.example/story', kind: 'page', text: 'The page text.', clipped: false });

  tabs = [{ id: 8, url: 'about:preferences', title: 'Settings', active: true, windowId: 1 }];
  const refused = await port.ask({ type: 'attach', reply: 4, windowId: 1 });
  assert.equal(refused.ok, false);
  assert.equal(refused.error.code, 'not_a_page');
  assert.equal(scripted.length, 1);
});

test('the token and the attached page go only to the Wasl server, with the message they belong to', async () => {
  fetched.length = 0;
  const port = connect({ id: 'wasl@sadim', url: PANEL });
  const page = { title: 'Story', url: 'https://news.example/story', text: 'The page text.', clipped: false };
  const reply = await port.ask({ type: 'chat', reply: 1, id: 'r2', locale: 'ar', chatId: 'sadim-x', messages: [{ role: 'user', text: 'Summarize', attachment: page }] });
  assert.equal(reply.ok, true);
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0].url, 'https://wasl.example/api/chat');
  assert.equal(fetched[0].init.headers.Authorization, 'Bearer secret-token');
  const body = JSON.parse(fetched[0].init.body);
  assert.equal(body.locale, 'ar');
  assert.equal(body.temporary, true);
  assert.match(body.messages[0].text, /<page>\nThe page text\.\n<\/page>\n\nSummarize$/);
  assert.deepEqual(port.sent.filter((m) => m.type === 'event').map((m) => m.event), [{ type: 'delta', text: 'Answer' }, { type: 'done' }]);
});

test('a new server address drops the session', async () => {
  const port = connect({ id: 'wasl@sadim', url: PANEL });
  const bad = await port.ask({ type: 'setServer', reply: 1, server: 'http://example.com' });
  assert.equal(bad.error.code, 'invalid_server');
  const good = await port.ask({ type: 'setServer', reply: 2, server: 'http://localhost:8787/x' });
  assert.equal(good.value.server, 'http://localhost:8787');
  assert.equal(good.value.connection, null);
  assert.equal(store.session, null);
});

/** Wait for the background's reads, which run after the click returns. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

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
  const panel = connect({ id: 'wasl@sadim', url: PANEL });
  assert.equal(scripted.length, 0, 'opening the panel reads nothing');

  onMenuClicked({ menuItemId: 'summarise' }, tabs[0]);
  assert.equal(sidebarOpened, 1, 'the click opens the panel');
  await settle();
  assert.deepEqual(scripted.map((s) => [s.target.tabId, s.func.name]), [[7, 'readPage']]);
  assert.deepEqual(panel.sent.filter((m) => m.type === 'action').map((m) => [m.windowId, m.reading]), [[1, true], [1, false]]);

  assert.equal((await panel.ask({ type: 'takeAction', reply: 1, windowId: 2 })).value, null, 'another window gets nothing');
  const taken = await panel.ask({ type: 'takeAction', reply: 2, windowId: 1 });
  assert.equal(taken.value.action, 'summarise');
  assert.deepEqual(taken.value.attachment, { title: 'Story', url: 'https://news.example/story', kind: 'page', text: 'The page text.', clipped: false });
  assert.equal((await panel.ask({ type: 'takeAction', reply: 3, windowId: 1 })).value, null, 'handed over once');

  scripted.length = 0;
  onMenuClicked({ menuItemId: 'translate', selectionText: 'A selected line.' }, tabs[0]);
  await settle();
  assert.deepEqual(scripted.map((s) => [s.target.tabId, s.func.name]), [[7, 'readSelection']]);
  const translated = await panel.ask({ type: 'takeAction', reply: 4, windowId: 1 });
  assert.equal(translated.value.attachment.kind, 'selection');
  assert.equal(translated.value.attachment.text, 'A selected line.');
});

test('the address bar action reads the active tab of its own window', async () => {
  scripted.length = 0;
  onAction({ action: 'explain-selection', windowId: 2 });
  await settle();
  assert.deepEqual(scripted.map((s) => s.target.tabId), [9]);
  const panel = connect({ id: 'wasl@sadim', url: PANEL });
  const taken = await panel.ask({ type: 'takeAction', reply: 1, windowId: 2 });
  assert.equal(taken.value.attachment.url, 'https://other.example/');

  selection = '';
  onAction({ action: 'translate', windowId: 2 });
  await settle();
  const empty = await panel.ask({ type: 'takeAction', reply: 2, windowId: 2 });
  assert.equal(empty.value.error.code, 'no_selection', 'nothing selected: a notice, nothing sent');
  assert.equal(empty.value.attachment, undefined);
  selection = 'A selected line.';
});

test('unknown actions, other menu items and pages that are not web pages read nothing', async () => {
  scripted.length = 0;
  onAction({ action: 'readCookies', windowId: 1 });
  onMenuClicked({ menuItemId: 'other' }, tabs[0]);
  onMenuClicked({ menuItemId: 'summarise' }, { id: 3, url: 'about:preferences', windowId: 1 });
  await settle();
  assert.equal(scripted.length, 0);
  const panel = connect({ id: 'wasl@sadim', url: PANEL });
  const refused = await panel.ask({ type: 'takeAction', reply: 1, windowId: 1 });
  assert.equal(refused.value.error.code, 'not_a_page');
});
