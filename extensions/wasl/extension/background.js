// SPDX-License-Identifier: Apache-2.0
// Sadim's Wasl panel: the background (SaqrCorp/SadimBrowser). It ports SaqrCorp/twlm-playground's Wasl host
// (src-tauri/src/wasl/, Apache-2.0) to a WebExtension.

/**
 * The only part of the add-on that talks to the network, reads or changes a tab, or holds the session token. It
 * answers the panel in the sidebar and nothing else (lib/guard.js); the token goes only to the Wasl server the
 * panel is set to, and never back to the panel.
 *
 * The session is Sadim's one Saqr ID sign-in for the whole browser. Besides the panel, Sadim's Settings and first
 * run ask for a sign-in or a sign-out through the frame's hook (api/parent.js, onAccountRequest), and the
 * background tells the frame the account's name and email (setAccount), never the token. A sign-in tab opens only
 * in a normal window: the add-on does not run in private windows, and a request naming one is refused.
 *
 * It reads a tab only when the user asks: Attach or a suggestion in the panel, a Wasl page action in the context
 * menu or the address bar, or, with "Let Wasl browse" on for the chat, a reading step Wasl asks for. A browse step
 * that changes anything (open, click, type, scroll, back) runs only after the user presses Run on its card.
 */

import { DEFAULT_SERVER, serverFor } from './lib/address.js';
import { ACTIONS, isAction, readSelection } from './lib/actions.js';
import { isAttachable, MAX_PAGE_CHARS, readPage, sanitizeAttachment, toAttachment, withAttachment } from './lib/attach.js';
import * as auth from './lib/auth.js';
import {
  APP_TOOL_LIMITS,
  APP_TOOLS,
  checkCall,
  failureOutput,
  findOutput,
  hostOf,
  isBrowsable,
  needsPress,
  openableUrl,
  readOutput,
} from './lib/browse.js';
import { AUTO_MODEL, streamChat } from './lib/chat.js';
import { toWaslError, waslError } from './lib/errors.js';
import { isPanelSender, PANEL_REQUESTS } from './lib/guard.js';
import { pageTool } from './lib/page.js';

const PANEL_URL = browser.runtime.getURL('panel/panel.html');
/** The pause before asking a busy model once more, as Wasl's own app does. */
const BUSY_RETRY_MS = 3000;
/** How long a step that loads a page waits for it before handing back. */
const LOAD_WAIT_MS = 10_000;
const fetchFn = (...args) => fetch(...args);
/** The open panels' ports, one per window. */
const panels = new Set();
/** windowId -> the page action the user picked there, read and waiting for that window's panel. */
const picked = new Map();
/**
 * The sign-in waiting on Saqr ID's site: the tab, the state and the PKCE verifier. In memory only, never in
 * storage and never sent to the panel; gone when the sign-in ends or the browser closes.
 */
let connecting = null;

async function load() {
  const { server, session } = await browser.storage.local.get(['server', 'session']);
  return { server: serverFor(server) ?? DEFAULT_SERVER, session: session ?? null };
}

/** What the panel may see: never the token, the verifier or the state. */
function view({ server, session }) {
  const connection = session ? { email: session.email ?? '', name: session.name ?? '' } : null;
  return { server, connection, isDefaultServer: server === DEFAULT_SERVER, connecting: Boolean(connecting) };
}

/**
 * Post to a panel that may have closed while an answer, a step or a reply was on its way. A closed port throws,
 * which would end the stream or leave a rejected promise; nobody is left to tell.
 */
function post(port, message) {
  try {
    port.postMessage(message);
  } catch {
    // The panel closed.
  }
}

function broadcast(message) {
  for (const port of panels) post(port, message);
}

/* Sign-in: "Sign in with Saqr ID" (lib/auth.js) */

/**
 * Tell the browser frame who is signed in, for Settings (api/parent.js, features/SadimSaqrId.sys.mjs): the name and
 * email only, never the token.
 */
function report(session) {
  try {
    browser.sadimWasl?.setAccount(session ? { email: session.email ?? '', name: session.name ?? '' } : null);
  } catch {
    // A build without the frame's hook shows the account in the panel only.
  }
}

/** Store the session (null forgets it), with any other values that change with it, and tell the frame. */
async function saveSession(session, values = {}) {
  await browser.storage.local.set({ ...values, session });
  report(session);
}

/** The window a Saqr ID tab may open in: a normal one, never a private one. */
async function normalWindow(windowId) {
  if (!Number.isSafeInteger(windowId)) return {};
  const win = await browser.windows.get(windowId).catch(() => null);
  if (!win || win.incognito) throw waslError('connect_failed', 'Saqr ID opens only in a normal window.');
  return { windowId };
}

async function startConnect(server, windowId) {
  const target = await normalWindow(windowId);
  endConnect(connecting, true);
  const verifier = auth.makeVerifier();
  const state = auth.makeState();
  const challenge = await auth.challengeFor(verifier);
  const flow = { server, state, verifier, tabId: null, timer: null, unlisten: () => {} };
  connecting = flow;
  // Only the tab this sign-in opened, and only its address.
  const onUpdated = (tabId, changeInfo, tab) => {
    if (connecting !== flow || tabId !== flow.tabId) return;
    const url = changeInfo?.url ?? tab?.url;
    if (auth.isConnectDone(url, flow.server)) finishConnect(flow, url);
  };
  const onRemoved = (tabId) => {
    if (connecting === flow && tabId === flow.tabId) failConnect(flow, 'connect_closed', false);
  };
  flow.unlisten = () => {
    browser.tabs.onUpdated.removeListener(onUpdated);
    browser.tabs.onRemoved.removeListener(onRemoved);
  };
  try {
    const tab = await browser.tabs.create({ url: auth.connectUrl(server, state, challenge), ...target });
    flow.tabId = tab.id;
    browser.tabs.onRemoved.addListener(onRemoved);
    browser.tabs.onUpdated.addListener(onUpdated, { tabId: tab.id, properties: ['url'] });
    flow.timer = setTimeout(() => failConnect(flow, 'connect_timeout', true), auth.CONNECT_TIMEOUT_MS);
  } catch (error) {
    endConnect(flow, false);
    throw error;
  }
}

/** Stop waiting for this sign-in; close its tab when asked. */
function endConnect(flow, closeTab) {
  if (!flow || connecting !== flow) return;
  connecting = null;
  clearTimeout(flow.timer);
  flow.unlisten();
  if (closeTab && Number.isSafeInteger(flow.tabId)) browser.tabs.remove(flow.tabId).catch(() => {});
}

async function failConnect(flow, code, closeTab) {
  if (connecting !== flow) return;
  endConnect(flow, closeTab);
  broadcast({ type: 'connect', ok: false, error: waslError(code, `Sign-in ended: ${code}.`), view: view(await load()) });
}

async function finishConnect(flow, url) {
  if (connecting !== flow) return;
  const result = auth.connectResult(url, flow.server, flow.state);
  endConnect(flow, true);
  try {
    if (result.error) throw result.error;
    const session = await auth.exchangeCode(fetchFn, flow.server, result.code, flow.verifier);
    // The token belongs to the server that issued it; a server changed meanwhile drops it.
    if ((await load()).server !== flow.server) throw waslError('connect_failed', 'The server address changed during sign-in.');
    await saveSession(session);
    broadcast({ type: 'connect', ok: true, view: view(await load()) });
  } catch (error) {
    broadcast({ type: 'connect', ok: false, error: toWaslError(error), view: view(await load()) });
  }
}

/** Sign out: end the session on Wasl's server with the bearer token, then forget it. */
async function endSession(state) {
  await auth.signOut(fetchFn, state.server, state.session);
  await saveSession(null);
}

/**
 * Sadim's Settings or first run, through the frame's hook (api/parent.js): sign in, sign out, or open Saqr ID's
 * sign-out page. The frame names only a normal window; a private one is refused here too.
 */
async function accountRequest(request, windowId) {
  const state = await load();
  if (request === 'signIn') {
    if (!state.session) await startConnect(state.server, windowId);
  } else if (request === 'signOut') {
    endConnect(connecting, true);
    await endSession(state);
    // Open panels sign out with the browser.
    broadcast({ type: 'account', view: view(await load()) });
  } else if (request === 'openSignOutPage') {
    await browser.tabs.create({ url: auth.signOutPageUrl(), ...(await normalWindow(windowId)) });
  }
}

/**
 * The button (owner, 2026-12-21): the panel is docked in Sadim's own sidebar, so the click asks the frame to open or
 * close it in that window rather than opening a popup. The frame owns the box; the add-on owns the page in it.
 */
browser.browserAction.onClicked.addListener(tab => {
  browser.sadimWasl.togglePanel({ windowId: tab?.windowId }).catch(() => {});
});

/* Requests from the panel */

async function handle(request, port, ctx) {
  const state = await load();
  switch (request.type) {
    case 'state':
      return view(state);
    case 'setServer': {
      const server = serverFor(request.server);
      if (!server) throw waslError('invalid_server', 'Use an https address, or http only for this computer.');
      // A new address drops the session, which only the old server can honour, and any sign-in on the old one.
      if (server !== state.server) {
        endConnect(connecting, true);
        await saveSession(null, { server });
      }
      return view(await load());
    }
    case 'connect':
      await startConnect(state.server, request.windowId);
      return view(state);
    case 'cancelConnect':
      endConnect(connecting, true);
      return view(state);
    case 'signOut':
      await endSession(state);
      return view(await load());
    case 'openWasl':
      await browser.tabs.create({ url: `${state.server}/`, ...(Number.isSafeInteger(request.windowId) ? { windowId: request.windowId } : {}) });
      return true;
    case 'attach':
      return attach(request.windowId, request.kind === 'selection' ? 'selection' : 'page', state.server);
    case 'takeAction': {
      // Handed over once, to the panel of the window the action was picked in.
      const entry = picked.get(request.windowId) ?? null;
      picked.delete(request.windowId);
      return entry;
    }
    case 'setBrowse':
      // Per panel and per chat: a new chat, another chat id or a closed panel turns it off.
      ctx.browse = request.on === true && typeof request.chatId === 'string' && request.chatId ? { chatId: request.chatId } : null;
      ctx.lastRead = null;
      return { on: Boolean(ctx.browse) };
    case 'chat':
      return chat(request, state, port, ctx);
    case 'stepAnswer': {
      const waiting = ctx.runs.get(request.id)?.waiting;
      if (waiting && waiting.stepId === request.stepId) waiting.resolve(request.run === true);
      return true;
    }
    case 'stop':
      ctx.runs.get(request.id)?.controller.abort();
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
 * the panel's Attach button or a suggestion, or a page action picked in the menu or the address bar.
 */
async function readTab(tab, kind, selectionText, server) {
  if (!tab || tab.incognito || !isAttachable(tab.url) || auth.isConnectPage(tab.url, server)) {
    throw waslError('not_a_page', 'Only web pages can be attached.');
  }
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

/** Read the active tab of the panel's window, only because the user pressed Attach or a suggestion. */
async function attach(windowId, kind, server) {
  return readTab(await activeTab(windowId), kind, undefined, server);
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
    const { server } = await load();
    entry = { action: name, attachment: await readTab(tab ?? (await activeTab(windowId)), ACTIONS[name].reads, selectionText, server) };
  } catch (error) {
    entry = { action: name, error: toWaslError(error) };
  }
  picked.set(windowId, entry);
  notify(windowId, false);
}

function notify(windowId, reading) {
  broadcast({ type: 'action', windowId, reading });
}

/* Chat, and browse mode's steps */

/** Browse mode is on for this panel and this chat. */
function isBrowsing(ctx, chatId) {
  return Boolean(ctx.browse) && ctx.browse.chatId === chatId;
}

async function chat(request, state, port, ctx) {
  // The panel closed while the request waited for load(): nothing would read the answer.
  if (ctx.closed) throw waslError('aborted', 'Stopped.');
  if (!state.session) throw waslError('not_connected', 'No Wasl session.');
  // Each user turn carries the page attached to it, if any, so a follow-up question still has the page.
  const turns = Array.isArray(request.messages) ? request.messages : [];
  const messages = turns.map((turn) => ({
    role: turn?.role,
    text: turn?.role === 'user' ? withAttachment(String(turn.text ?? ''), sanitizeAttachment(turn.attachment)) : turn?.text,
  }));
  // App tools only while the user has browse mode on for this chat.
  const browse = isBrowsing(ctx, request.chatId);
  const base = { model: AUTO_MODEL, messages, locale: request.locale === 'ar' ? 'ar' : 'en', chatId: request.chatId };
  if (browse) base.appTools = APP_TOOLS;
  const run = { controller: new AbortController(), waiting: null, windowId: request.windowId };
  ctx.runs.set(request.id, run);
  /** The steps of this message that ran before the one in `result`, oldest first (appSteps). */
  const steps = [];
  let result = null;
  try {
    for (;;) {
      const params = { ...base };
      if (result) params.clientResult = result;
      if (steps.length) params.appSteps = steps;
      const call = await streamOnce(state, params, port, request.id, run);
      if (!call) return true;
      if (!browse) throw waslError('bad_response', 'Wasl asked to run a tool this chat did not offer.');
      if (!isBrowsing(ctx, request.chatId)) throw waslError('browse_off', 'Browse mode was turned off.');
      if (steps.length + (result ? 1 : 0) >= APP_TOOL_LIMITS.steps) throw waslError('too_many_steps', 'Six steps ran for this message.');
      if (result) steps.push({ call: result.call, ok: result.ok, output: result.output });
      const outcome = await runStep(call, state.server, port, request.id, run, ctx);
      result = { stepId: call.stepId, call: call.call, ok: outcome.ok, output: outcome.output };
    }
  } catch (error) {
    // A session the server no longer knows is dropped.
    if (error?.status === 401) await saveSession(null);
    throw error;
  } finally {
    run.waiting?.resolve(false);
    ctx.runs.delete(request.id);
  }
}

/**
 * One request to /api/chat, with one quiet retry when the model is busy before it wrote anything. Words and errors
 * go to the panel; a `client_tool` call is returned for the caller to run, or null when the answer is done.
 */
async function streamOnce(state, params, port, id, run) {
  for (let attempt = 0; ; attempt += 1) {
    let wrote = false;
    let busy = false;
    let failed = false;
    let call = null;
    await streamChat(
      fetchFn,
      state.server,
      state.session.token,
      params,
      (event) => {
        if (event.type === 'delta') wrote = true;
        if (event.type === 'error' && event.code === 'model_busy' && !wrote && attempt === 0) {
          busy = true;
          return;
        }
        if (event.type === 'error') failed = true;
        if (event.type === 'client_tool') {
          call ??= toolCall(event);
          return;
        }
        const shown = pickEvent(event);
        if (shown) post(port, { type: 'event', id, event: shown });
      },
      run.controller.signal,
    );
    if (!busy) return failed ? null : call;
    await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
    if (run.controller.signal.aborted) throw waslError('aborted', 'Stopped.');
  }
}

/** A `client_tool` event's call, as Wasl sent it: a step id and a call with plain arguments. */
function toolCall(event) {
  const { stepId, call } = event;
  if (typeof stepId !== 'string' || !stepId || stepId.length > 64 || typeof call?.name !== 'string') return null;
  const args = call.args && typeof call.args === 'object' && !Array.isArray(call.args) ? call.args : {};
  return { stepId, call: { name: call.name, args } };
}

/** Only the fields the panel shows. */
function pickEvent(event) {
  if (event.type === 'delta') return { type: 'delta', text: typeof event.text === 'string' ? event.text : '' };
  if (event.type === 'error') {
    return { type: 'error', code: typeof event.code === 'string' ? event.code : 'unknown', message: String(event.message ?? '') };
  }
  return null;
}

/**
 * One step Wasl asked for. The panel shows it as a card. A step that changes anything waits for the user's Run
 * (Skip, Stop or a closed panel means it never runs); a reading step runs at once and shows as a line.
 */
async function runStep(call, server, port, id, run, ctx) {
  const send = (status, extra) => post(port, { type: 'step', id, step: { stepId: call.stepId, tool: call.call.name, status, ...extra } });
  const checked = checkCall(call.call);
  if (!checked.ok) {
    send('failed', { reason: checked.reason });
    return { ok: false, output: failureOutput(checked.reason) };
  }
  const card = describe(checked, await activeTab(run.windowId).catch(() => null), ctx);
  if (needsPress(checked.name)) {
    send('ask', card);
    const pressed = await waitForPress(run, call.stepId);
    if (run.controller.signal.aborted) throw waslError('aborted', 'Stopped.');
    if (!pressed) {
      send('skipped', card);
      return { ok: false, output: failureOutput('skipped') };
    }
  }
  send('running', card);
  let outcome;
  try {
    outcome = await runTool(checked, server, run.windowId, ctx);
  } catch {
    outcome = { ok: false, reason: 'page_unreadable' };
  }
  if (!outcome.ok) outcome.output = failureOutput(outcome.reason);
  send(outcome.ok ? 'done' : 'failed', { ...card, reason: outcome.reason });
  return { ok: outcome.ok, output: outcome.output };
}

/** Until the panel answers this step: Run is true; Skip, Stop and a closed panel are false. */
function waitForPress(run, stepId) {
  return new Promise((resolve) => {
    const signal = run.controller.signal;
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const onAbort = () => finish(false);
    function finish(value) {
      signal.removeEventListener('abort', onAbort);
      run.waiting = null;
      resolve(value === true);
    }
    signal.addEventListener('abort', onAbort, { once: true });
    run.waiting = { stepId, resolve: finish };
  });
}

/** What the card shows: the real values, so the user knows exactly what Run does. */
function describe({ name, args }, tab, ctx) {
  const card = { host: hostOf(tab?.url ?? '') };
  if (name === 'app_open_url') return { ...card, host: hostOf(args.url), url: openableUrl(args.url) };
  if (name === 'app_find_on_page') return { ...card, text: args.text.slice(0, 200) };
  if (name === 'app_click' || name === 'app_type') {
    const known = Number.isSafeInteger(args.element) ? expectFor(ctx, tab, args.element) : null;
    const label = known?.label || (typeof args.text === 'string' && name === 'app_click' ? args.text.slice(0, 60) : '');
    const extra = name === 'app_type' ? { text: args.text.slice(0, 200), submit: args.submit === true } : {};
    return { ...card, label, element: args.element, ...extra };
  }
  if (name === 'app_scroll') return { ...card, direction: args.direction };
  if (name === 'app_read_page') return { ...card, title: String(tab?.title ?? '').slice(0, 200) };
  return card;
}

/** The numbered element of the last read, if it was of this tab at this address. */
function expectFor(ctx, tab, n) {
  const last = ctx.lastRead;
  if (!last || !tab || last.tabId !== tab.id || last.url !== tab.url) return null;
  const entry = last.elements.find((el) => el.n === n);
  return entry ? { kind: entry.kind, label: entry.label } : null;
}

/**
 * Run a checked step on the active tab of the panel's window, looked up again now (the user may have switched
 * tabs before pressing Run). Page code runs only in a tab isBrowsable() accepts.
 */
async function runTool({ name, args }, server, windowId, ctx) {
  const tab = await activeTab(windowId);
  if (!tab || tab.incognito || (connecting && tab.id === connecting.tabId) || auth.isConnectPage(tab.url ?? '', server)) {
    return { ok: false, reason: 'not_a_page' };
  }
  if (name === 'app_open_url') {
    const url = openableUrl(args.url);
    if (!url || auth.isConnectPage(url, server)) return { ok: false, reason: 'bad_url' };
    await navigate(tab.id, () => browser.tabs.update(tab.id, { url }));
    ctx.lastRead = null;
    return { ok: true, output: `Opened ${url} in the open tab. Call app_read_page to read it.` };
  }
  if (name === 'app_back') {
    try {
      await navigate(tab.id, () => browser.tabs.goBack(tab.id));
    } catch {
      return { ok: false, reason: 'no_history' };
    }
    ctx.lastRead = null;
    return { ok: true, output: 'Went back one page. Call app_read_page to read it.' };
  }
  if (!isBrowsable(tab, server)) return { ok: false, reason: 'not_a_page' };
  if (name === 'app_read_page') {
    const result = await inPage(tab, 'read', { max: MAX_PAGE_CHARS });
    if (!result.ok) return result;
    ctx.lastRead = { tabId: tab.id, url: tab.url, elements: Array.isArray(result.elements) ? result.elements : [] };
    return { ok: true, output: readOutput(result) };
  }
  if (name === 'app_find_on_page') {
    const result = await inPage(tab, 'find', { text: args.text });
    return result.ok ? { ok: true, output: findOutput(args.text, result) } : result;
  }
  if (name === 'app_click') {
    let target = { text: args.text };
    if (Number.isSafeInteger(args.element)) {
      const expect = expectFor(ctx, tab, args.element);
      if (!expect) return { ok: false, reason: 'no_read' };
      target = { element: args.element, expect };
    }
    const result = await inPage(tab, 'click', target);
    return result.ok ? { ok: true, output: `Clicked the ${result.kind} "${result.label}". If the page changed, call app_read_page.` } : result;
  }
  if (name === 'app_type') {
    const expect = expectFor(ctx, tab, args.element);
    if (!expect) return { ok: false, reason: 'no_read' };
    const result = await inPage(tab, 'type', { element: args.element, expect, value: args.text, submit: args.submit === true });
    if (!result.ok) return result;
    return { ok: true, output: `Typed into the field "${result.label}"${result.submitted ? ' and sent the form' : ''}.` };
  }
  if (name === 'app_scroll') {
    const result = await inPage(tab, 'scroll', { direction: args.direction });
    return result.ok ? { ok: true, output: `Scrolled ${args.direction}.` } : result;
  }
  return { ok: false, reason: 'unknown_tool' };
}

/** Run browse mode's page code in one tab: a function and its arguments, never a string of code. */
async function inPage(tab, op, args) {
  const results = await browser.scripting.executeScript({ target: { tabId: tab.id }, func: pageTool, args: [op, args] });
  const result = results?.[0]?.result;
  return result && typeof result === 'object' ? result : { ok: false, reason: 'page_unreadable' };
}

/** Start a navigation in a tab and wait until it has loaded, or LOAD_WAIT_MS. */
function navigate(tabId, start) {
  return new Promise((resolve, reject) => {
    let timer = null;
    const stop = () => {
      clearTimeout(timer);
      browser.tabs.onUpdated.removeListener(listener);
    };
    function listener(id, changeInfo) {
      if (id === tabId && changeInfo?.status === 'complete') {
        stop();
        resolve();
      }
    }
    browser.tabs.onUpdated.addListener(listener, { tabId, properties: ['status'] });
    timer = setTimeout(() => {
      stop();
      resolve();
    }, LOAD_WAIT_MS);
    Promise.resolve()
      .then(start)
      .catch((error) => {
        stop();
        reject(error);
      });
  });
}

browser.runtime.onConnect.addListener((port) => {
  if (!isPanelSender(port.sender, browser.runtime.id, PANEL_URL)) {
    port.disconnect();
    return;
  }
  // Each panel (one per window) has its own runs, browse switch and last read; closing it ends them all.
  const ctx = { runs: new Map(), browse: null, lastRead: null, closed: false };
  panels.add(port);
  port.onMessage.addListener(async (request) => {
    if (!request || typeof request !== 'object' || !PANEL_REQUESTS.has(request.type)) return;
    try {
      const value = await handle(request, port, ctx);
      post(port, { type: 'reply', reply: request.reply, ok: true, value });
    } catch (error) {
      post(port, { type: 'reply', reply: request.reply, ok: false, error: toWaslError(error) });
    }
  });
  port.onDisconnect.addListener(() => {
    panels.delete(port);
    ctx.closed = true;
    ctx.browse = null;
    ctx.lastRead = null;
    for (const run of ctx.runs.values()) run.controller.abort();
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
  // The panel is the add-on's own popup now, opened from its toolbar button (owner, 2026-12-21); a context-menu
  // action still runs and answers in the panel's last conversation, so nothing opens the sidebar here.
  runAction(info.menuItemId, tab.windowId, tab, info.selectionText);
});

// The same actions from the browser frame (the address bar's actions), which opens the panel itself
// (api/parent.js).
browser.sadimWasl?.onAction.addListener(({ action, windowId }) => runAction(action, windowId));

// Saqr ID for the whole browser: Settings and the first run ask through the frame, which learns who is signed in.
// The frame hears only whether the request worked (SadimSaqrId restores its sign-out offer on false).
browser.sadimWasl?.onAccountRequest.addListener(({ request, windowId }) => accountRequest(request, windowId).then(() => true, () => false));
load().then(({ session }) => report(session));

// A page action picked in a window whose panel never took it goes with the window.
browser.windows?.onRemoved.addListener((windowId) => picked.delete(windowId));
