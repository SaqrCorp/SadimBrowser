// SPDX-License-Identifier: Apache-2.0
// Sadim's Wasl panel (SaqrCorp/SadimBrowser). It ports SaqrCorp/twlm-playground's assistant panel
// (src/features/assistant/, Apache-2.0) from React to plain DOM.

/**
 * The panel in the sidebar. It holds the conversation in memory only (chats are temporary) and asks the
 * background for everything else: it never sees the session token, never reads or changes a page itself and makes
 * no network request (its CSP has connect-src 'none').
 *
 * Browse mode ("Let Wasl browse") is off when the panel opens, and turns itself off on a new chat and when the
 * panel closes. While it is on, every step Wasl asks for shows here: a reading step as a line, any other step as a
 * card that runs only when the user presses Run.
 */

import { CALM_CODES, canRetry, messageKey } from '../lib/errors.js';
import { panelLocale, segments } from '../lib/text.js';

const locale = panelLocale(browser.i18n.getUILanguage());
const t = (key, subs) => browser.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);
/** A value from a page or the user inside a sentence: isolated, so a Latin name keeps its order in Arabic. */
const iso = (value) => `\u2068${value}\u2069`;

document.documentElement.lang = locale;
document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll('[data-i18n-label]')) {
  el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  if (el.localName === 'button') el.title = t(el.dataset.i18nLabel);
}
for (const el of document.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);

// The background answers this port and nothing else answers the panel.
const port = browser.runtime.connect({ name: 'panel' });
/**
 * The window this panel belongs to. The frame owns the box and knows the window, so it passes the id in the page's
 * own URL; a page opened on its own (a tab, for a look) falls back to asking. Not browser.windows alone: the box's
 * browser element is a content browser, so the page gets the content-script API, which has no windows object.
 */
const windowId = (async () => {
  const given = Number(new URLSearchParams(location.search).get('windowId'));
  if (Number.isSafeInteger(given) && given > 0) return given;
  const win = await browser.windows.getCurrent();
  return win.id;
})();
const pending = new Map();
let nextReply = 1;
function request(type, payload = {}) {
  const reply = nextReply++;
  return new Promise((resolve, reject) => {
    pending.set(reply, { resolve, reject });
    port.postMessage({ type, reply, ...payload });
  });
}

let view = null;
let attachment = null;
let messages = [];
let chatId = newChatId();
let run = null;
let browse = false;
let attaching = false;

function newChatId() {
  return `sadim-${crypto.randomUUID()}`;
}

port.onMessage.addListener((message) => {
  if (message?.type === 'reply') {
    const waiter = pending.get(message.reply);
    pending.delete(message.reply);
    if (message.ok) waiter?.resolve(message.value);
    else waiter?.reject(message.error);
  } else if (message?.type === 'event' && run && message.id === run.id) {
    onEvent(message.event);
  } else if (message?.type === 'step' && run && message.id === run.id) {
    onStep(message.step);
  } else if (message?.type === 'connect') {
    onConnect(message);
  } else if (message?.type === 'account') {
    onAccount(message);
  } else if (message?.type === 'action') {
    onAction(message);
  }
});

/* Views */

/** What the status line says while the panel waits: an icon and these words, never a bare spinner. */
const STATUS = { attaching: 'attaching', waiting: 'waiting', writing: 'writing', asking: 'stepWaiting', stepping: 'stepWorking' };

function render() {
  const connected = Boolean(view?.connection);
  $('signed-out').hidden = connected;
  $('chat').hidden = !connected;
  $('composer').hidden = !connected;
  $('new-chat').hidden = !connected;
  $('account').hidden = !connected;
  $('connect').disabled = Boolean(view?.connecting);
  $('connect-wait').hidden = !view?.connecting;
  $('server-note').textContent = view && !view.isDefaultServer ? t('serverLocal', [iso(view.server)]) : '';
  $('server-note').hidden = !$('server-note').textContent;
  const serverField = $('server-form').elements.server;
  if (document.activeElement !== serverField) serverField.value = view?.server ?? '';
  if (connected) {
    const { name, email } = view.connection;
    $('hello').textContent = name ? t('hello', [iso(name)]) : t('helloNoName');
    $('avatar-letter').textContent = (name || email || '?').trim().charAt(0).toUpperCase();
    $('menu-name').textContent = name || email;
    $('menu-email').textContent = name ? email : '';
    $('menu-email').hidden = !name;
  }
  $('empty').hidden = messages.length > 0 || Boolean(run);
  renderChip();
  renderBusy();
  renderBrowse();
}

function renderChip() {
  $('chip').hidden = !attachment;
  if (!attachment) return;
  $('chip-kind').textContent = attachment.kind === 'selection' ? t('attachedSelection') : t('attachedPage');
  $('chip-title').textContent = attachment.title;
  $('chip-host').textContent = new URL(attachment.url).host;
  $('chip-clipped').hidden = !attachment.clipped;
  // The exact text that goes with the next message, so nothing is sent unseen.
  $('chip-text').textContent = attachment.text;
}

function renderBusy() {
  const busy = Boolean(run);
  $('send').hidden = busy;
  $('stop').hidden = !busy;
  $('send').disabled = !$('input').value.trim();
  $('attach').disabled = busy || attaching;
  for (const id of ['suggest-summarise', 'suggest-explain', 'suggest-find']) $(id).disabled = busy || attaching;
  const status = run?.status ?? (attaching ? 'attaching' : null);
  $('status').hidden = !status;
  if (status) $('status-text').textContent = t(STATUS[status]);
}

function renderBrowse() {
  $('browse').setAttribute('aria-checked', String(browse));
  $('browse-hint').textContent = browse ? t('browseOn') : t('browseOff');
}

function growInput() {
  const input = $('input');
  input.style.blockSize = 'auto';
  input.style.blockSize = `${Math.min(input.scrollHeight, 200)}px`;
}

let retry = null;
function showNotice(error, again = null) {
  retry = again;
  if (!error) {
    $('notice').hidden = true;
    return;
  }
  const code = error.code ?? 'unknown';
  $('notice').hidden = false;
  // A calm notice is read out politely; a failure the user should know about at once is an alert.
  $('notice').setAttribute('role', CALM_CODES.has(code) ? 'status' : 'alert');
  $('notice-text').textContent = t(messageKey(code));
  $('notice-retry').hidden = !again || !canRetry(code);
  $('notice-details').hidden = !error.message;
  $('notice-detail').textContent = error.message ?? '';
}
$('notice-retry').addEventListener('click', () => {
  const again = retry;
  showNotice(null);
  again?.();
});

function messageElement(message) {
  const item = document.createElement('li');
  item.className = `message ${message.role}`;
  if (message.role === 'user' && message.attachment) {
    const attached = document.createElement('div');
    attached.className = 'attached';
    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.dataset.icon = 'file-text';
    // Names what went with the message: the page, or only the text selected on it.
    const kind = document.createElement('span');
    kind.textContent = message.attachment.kind === 'selection' ? t('sentSelection') : t('sentPage');
    const title = document.createElement('span');
    title.className = 'attached-title';
    title.dir = 'auto';
    title.textContent = message.attachment.title;
    attached.append(icon, kind, title);
    item.append(attached);
  }
  if (message.role === 'assistant') {
    const steps = document.createElement('div');
    steps.className = 'steps';
    item.append(steps);
  }
  const body = document.createElement('div');
  body.className = 'body';
  body.dir = 'auto';
  item.append(body);
  fill(body, message.text);
  return item;
}

/**
 * The answer as paragraphs and code, as text, never HTML. While it streams, the words that just arrived fade in
 * (`fresh`); with reduced motion they simply appear.
 */
function fill(body, text, fresh = 0) {
  const parts = segments(text);
  body.replaceChildren(
    ...parts.map(({ kind, text: part }, index) => {
      const el = document.createElement(kind === 'code' ? 'pre' : 'p');
      if (kind === 'code') {
        el.dir = 'ltr';
        el.textContent = part;
        return el;
      }
      const cut = index === parts.length - 1 ? Math.min(fresh, part.length) : 0;
      el.textContent = part.slice(0, part.length - cut);
      if (cut) {
        const span = document.createElement('span');
        span.className = 'fresh';
        span.textContent = part.slice(part.length - cut);
        el.append(span);
      }
      return el;
    }),
  );
}

/** Follow the answer only while the reader is at the bottom (Wasl's rule 8). */
function atBottom() {
  const main = $('main');
  return main.scrollHeight - main.scrollTop - main.clientHeight < 48;
}
function scrollDown(follow = true) {
  if (follow) $('main').scrollTop = $('main').scrollHeight;
}

/* Sign-in: Sign in with Saqr ID */

async function refresh() {
  view = await request('state');
  render();
}

$('connect').addEventListener('click', async () => {
  showNotice(null);
  try {
    view = await request('connect', { windowId: await windowId });
  } catch (error) {
    showNotice(error);
  }
  render();
});
$('connect-cancel').addEventListener('click', async () => {
  view = await request('cancelConnect').catch(() => view);
  render();
});

function onConnect(message) {
  if (message.view) view = message.view;
  showNotice(message.ok ? null : message.error);
  render();
  if (message.ok) $('input').focus();
}

/** Sadim's Settings signed the browser out of Saqr ID: the panel signs out with it. */
function onAccount(message) {
  if (!message.view) return;
  view = message.view;
  if (!view.connection) clearChat();
  render();
}

$('server-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  showNotice(null);
  try {
    view = await request('setServer', { server: event.currentTarget.elements.server.value });
  } catch (error) {
    showNotice(error);
  }
  render();
});

/* Header: new chat and the account menu */

$('new-chat').addEventListener('click', () => {
  clearChat();
  render();
  $('input').focus();
});
$('open-wasl').addEventListener('click', async () => {
  $('account-menu').hidePopover();
  request('openWasl', { windowId: await windowId }).catch(showNotice);
});
$('sign-out').addEventListener('click', async () => {
  $('account-menu').hidePopover();
  clearChat();
  try {
    view = await request('signOut');
  } catch (error) {
    showNotice(error);
  }
  render();
});

function clearChat() {
  if (run) request('stop', { id: run.id });
  run = null;
  messages = [];
  attachment = null;
  chatId = newChatId();
  setBrowse(false);
  $('messages').replaceChildren();
  showNotice(null);
}

/* Browse mode: on for this chat only, by the user's switch */

async function setBrowse(on) {
  browse = on;
  renderBrowse();
  try {
    browse = (await request('setBrowse', { on, chatId })).on;
  } catch {
    browse = false;
  }
  renderBrowse();
}
$('browse').addEventListener('click', () => setBrowse(!browse));

/* Attach: a page reaches Wasl only on the user's click */

async function attachTab(kind) {
  showNotice(null);
  attaching = true;
  renderBusy();
  try {
    attachment = await request('attach', { windowId: await windowId, kind });
    return true;
  } catch (error) {
    showNotice(error);
    return false;
  } finally {
    attaching = false;
    render();
  }
}
$('attach').addEventListener('click', () => attachTab('page'));
$('chip-remove').addEventListener('click', () => {
  attachment = null;
  render();
});

/* Suggestions on an empty chat: each reads only what its words say, on the click */

async function suggest(kind, prompt, send) {
  if (run || !(await attachTab(kind))) return;
  $('input').value = prompt;
  growInput();
  renderBusy();
  if (send) $('composer-form').requestSubmit();
  else {
    $('input').focus();
    $('input').setSelectionRange($('input').value.length, $('input').value.length);
  }
}
$('suggest-summarise').addEventListener('click', () => suggest('page', t('promptSummarise'), true));
$('suggest-explain').addEventListener('click', () => suggest('selection', t('promptExplain'), true));
$('suggest-find').addEventListener('click', () => suggest('page', t('promptFind'), false));

/*
 * Page actions: the user picked one in the page's menu or the address bar, and the background has read what
 * it needs. Summarise, Explain and Translate send at once with the words below; Ask attaches the page and waits
 * for the user's question.
 */

const PROMPTS = {
  summarise: () => t('promptSummarise'),
  'explain-selection': () => t('promptExplain'),
  translate: () => t('promptTranslate'),
};

async function onAction({ windowId: target, reading }) {
  if (target !== (await windowId)) return;
  if (reading) {
    attaching = true;
    renderBusy();
    return;
  }
  await takeAction();
}

async function takeAction() {
  const entry = await request('takeAction', { windowId: await windowId }).catch(() => null);
  if (!entry) return;
  attaching = false;
  showNotice(entry.error ?? null);
  if (entry.attachment) {
    attachment = entry.attachment;
    const prompt = PROMPTS[entry.action];
    if (prompt && !run) $('input').value = prompt();
  }
  render();
  if (!entry.attachment) return;
  if (PROMPTS[entry.action] && view?.connection && !run) $('composer-form').requestSubmit();
  else $('input').focus();
}

/* Send */

$('input').addEventListener('input', () => {
  growInput();
  renderBusy();
});
$('input').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    $('composer-form').requestSubmit();
  }
});
$('stop').addEventListener('click', () => run && request('stop', { id: run.id }));

$('composer-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = $('input').value.trim();
  if (!text || run) return;
  showNotice(null);
  const sent = { role: 'user', text, attachment };
  messages.push(sent);
  const sentElement = messageElement(sent);
  $('messages').append(sentElement);
  $('input').value = '';
  growInput();
  attachment = null;

  const reply = { role: 'assistant', text: '' };
  const element = messageElement(reply);
  run = { id: crypto.randomUUID(), status: 'waiting', reply, element, error: null, steps: new Map() };
  $('messages').append(element);
  render();
  scrollDown();

  const current = run;
  try {
    await request('chat', {
      id: current.id,
      chatId,
      locale,
      windowId: await windowId,
      messages: messages.map(({ role, text: body, attachment: page }) => ({ role, text: body, attachment: page })),
    });
  } catch (error) {
    current.error ??= error;
  }
  // A new chat or a sign-out cleared this chat while the reply was on its way: nothing of it comes back.
  if (run !== current) return;
  run = null;
  const follow = atBottom();
  if (current.reply.text || current.steps.size) {
    messages.push(current.reply);
    fill(current.element.querySelector('.body'), current.reply.text);
  } else {
    // Nothing came back: the question returns to the box, with its page, ready to send again.
    current.element.remove();
    sentElement.remove();
    messages.pop();
    if (!$('input').value) $('input').value = sent.text;
    attachment ??= sent.attachment;
    growInput();
  }
  if (current.error) {
    const again = current.reply.text || current.steps.size ? null : () => $('composer-form').requestSubmit();
    showNotice(current.error, again);
    if (current.error.code === 'not_connected' || current.error.status === 401) await refresh();
  }
  render();
  scrollDown(follow);
});

function onEvent(event) {
  if (event.type === 'delta' && event.text) {
    const follow = atBottom();
    run.reply.text += event.text;
    run.status = 'writing';
    fill(run.element.querySelector('.body'), run.reply.text, event.text.length);
    renderBusy();
    scrollDown(follow);
  } else if (event.type === 'error') {
    run.error = { code: event.code, message: event.message };
  }
}

/* Steps: what Wasl asks to do while browse mode is on */

const SCROLL_WORDS = { down: 'scrollDown', up: 'scrollUp', top: 'scrollTop', bottom: 'scrollBottom' };
/** Why a step did not run, in the user's words (lib/browse.js STEP_FAILURES says it to the model). */
const WHY = {
  not_a_page: 'whyNotAPage',
  page_unreadable: 'whyUnreadable',
  no_read: 'whyChanged',
  changed: 'whyChanged',
  not_found: 'whyNotFound',
  not_a_field: 'whyNotAField',
  password: 'whyPassword',
  sensitive_form: 'whySensitiveForm',
  no_form: 'whyNoForm',
  file_input: 'whyFileInput',
  no_history: 'whyNoHistory',
  bad_url: 'whyBadUrl',
  unknown_tool: 'whyUnknown',
  bad_args: 'whyUnknown',
};

/** The thing a click or type step acts on: its label, or its number when it has none. */
function target(step) {
  return iso(step.label || t('itemNumber', [String(step.element ?? '')]));
}

/** The card's sentence: what Wasl wants to do, with the real values. */
function askText(step) {
  switch (step.tool) {
    case 'app_open_url':
      return t('stepAskOpen', [iso(step.host)]);
    case 'app_click':
      return t('stepAskClick', [target(step)]);
    case 'app_type':
      return t(step.submit ? 'stepAskTypeSubmit' : 'stepAskType', [iso(step.text ?? ''), target(step)]);
    case 'app_scroll':
      return t('stepAskScroll', [t(SCROLL_WORDS[step.direction] ?? 'scrollDown')]);
    case 'app_back':
      return t('stepAskBack');
    default:
      return t('stepUnknown');
  }
}

/** The line once a step has run. */
function doneText(step) {
  switch (step.tool) {
    case 'app_read_page':
      return t('stepRead', [iso(step.title || step.host)]);
    case 'app_find_on_page':
      return t('stepFound', [iso(step.text ?? '')]);
    case 'app_open_url':
      return t('stepOpened', [iso(step.host)]);
    case 'app_click':
      return t('stepClicked', [target(step)]);
    case 'app_type':
      return t(step.submit ? 'stepTypedSent' : 'stepTyped', [target(step)]);
    case 'app_scroll':
      return t('stepScrolled', [t(SCROLL_WORDS[step.direction] ?? 'scrollDown')]);
    case 'app_back':
      return t('stepWentBack');
    default:
      return t('stepUnknown');
  }
}

function runningText(step) {
  if (step.tool === 'app_read_page') return t('attaching');
  if (step.tool === 'app_find_on_page') return t('stepFinding', [iso(step.text ?? '')]);
  return t('stepWorking');
}

function stepElement(step) {
  const el = document.createElement('div');
  el.className = 'step';
  el.dataset.status = step.status;
  const line = document.createElement('p');
  line.className = 'step-line';
  const icon = document.createElement('span');
  icon.className = 'icon';
  icon.dataset.icon = step.status === 'running' ? 'loader' : step.status === 'ask' ? 'info' : 'file-text';
  const words = document.createElement('span');
  if (step.status === 'ask') words.textContent = askText(step);
  else if (step.status === 'running') words.textContent = runningText(step);
  else if (step.status === 'done') words.textContent = doneText(step);
  else if (step.status === 'skipped') words.textContent = askText(step);
  else words.textContent = t('stepFailed', [t(WHY[step.reason] ?? 'whyUnknown')]);
  line.append(icon, words);
  if (step.status === 'skipped') {
    const tag = document.createElement('span');
    tag.className = 'step-tag';
    tag.textContent = t('stepSkipped');
    line.append(tag);
  }
  el.append(line);
  if (step.status === 'ask' && step.tool === 'app_open_url' && step.url) {
    const url = document.createElement('p');
    url.className = 'step-url';
    url.dir = 'ltr';
    url.textContent = step.url;
    el.append(url);
  }
  if (step.status === 'ask') {
    const actions = document.createElement('div');
    actions.className = 'step-actions';
    const runButton = document.createElement('button');
    runButton.type = 'button';
    runButton.className = 'primary';
    runButton.textContent = t('stepRun');
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'tonal';
    skip.textContent = t('stepSkip');
    // The answer goes to the run that asked, even if another starts before the user presses.
    const runId = run?.id;
    const answer = (yes) => {
      runButton.disabled = true;
      skip.disabled = true;
      request('stepAnswer', { id: runId, stepId: step.stepId, run: yes }).catch(() => {});
    };
    runButton.addEventListener('click', () => answer(true));
    skip.addEventListener('click', () => answer(false));
    actions.append(runButton, skip);
    el.append(actions);
  }
  return el;
}

function onStep(step) {
  if (!step || typeof step.stepId !== 'string') return;
  const follow = atBottom();
  const element = stepElement(step);
  const previous = run.steps.get(step.stepId);
  if (previous) previous.element.replaceWith(element);
  else run.element.querySelector('.steps').append(element);
  run.steps.set(step.stepId, { ...step, element });
  run.status = step.status === 'ask' ? 'asking' : step.status === 'running' ? 'stepping' : 'waiting';
  render();
  scrollDown(follow);
}

refresh()
  .finally(() => {
    document.body.hidden = false;
  })
  .then(takeAction);
