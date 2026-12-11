// SPDX-License-Identifier: Apache-2.0
// Sadim's Wasl panel (SaqrCorp/SadimBrowser). It ports SaqrCorp/twlm-playground's assistant panel
// (src/features/assistant/, Apache-2.0) from React to plain DOM.

/**
 * The panel in the sidebar. It holds the conversation in memory only (chats are temporary) and asks the
 * background for everything else: it never sees the session token, never reads a page itself and makes no
 * network request (its CSP has connect-src 'none').
 */

import { CALM_CODES, messageKey } from '../lib/errors.js';
import { panelLocale, segments } from '../lib/text.js';

const locale = panelLocale(browser.i18n.getUILanguage());
const t = (key, subs) => browser.i18n.getMessage(key, subs) || key;
const $ = (id) => document.getElementById(id);

document.documentElement.lang = locale;
document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll('[data-i18n-label]')) {
  el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  el.title = t(el.dataset.i18nLabel);
}
for (const el of document.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);

// The background answers this port and nothing else answers the panel.
const port = browser.runtime.connect({ name: 'panel' });
const windowId = browser.windows.getCurrent().then((win) => win.id);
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
let challenge = null;
let attachment = null;
let messages = [];
let chatId = newChatId();
let run = null;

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
  } else if (message?.type === 'action') {
    onAction(message);
  }
});

/* Views */

/** What the status line says while the panel waits: an icon and these words, never a bare spinner. */
const STATUS = { attaching: t('attaching'), waiting: t('waiting'), writing: t('writing') };

function render() {
  const connected = Boolean(view?.connection);
  $('sign-in').hidden = connected || Boolean(challenge);
  $('two-factor').hidden = connected || !challenge;
  $('chat').hidden = !connected;
  $('composer').hidden = !connected;
  $('new-chat').hidden = !connected;
  $('sign-out').hidden = !connected;
  $('who').textContent = connected
    ? `${view.connection.kind === 'guest' ? t('guestSession') : view.connection.email} · ${t('temporaryChat')}`
    : '';
  $('server-note').textContent = view && !view.isDefaultServer ? t('serverLocal', [`\u2068${view.server}\u2069`]) : '';
  $('who').hidden = !connected;
  $('server-note').hidden = !$('server-note').textContent;
  $('server-form').elements.server.value = view?.server ?? '';
  $('empty').hidden = messages.length > 0;
  renderChip();
  renderBusy();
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
  $('attach').disabled = busy;
  const status = run?.status ?? (attaching ? 'attaching' : null);
  $('status').hidden = !status;
  if (status) $('status-text').textContent = STATUS[status];
}

function showNotice(error) {
  if (!error) {
    $('notice').hidden = true;
    return;
  }
  const code = error.code ?? 'unknown';
  $('notice').hidden = false;
  $('notice').classList.toggle('error', !CALM_CODES.has(code) && code !== 'not_a_page' && code !== 'no_selection');
  $('notice-text').textContent = t(messageKey(code));
  $('notice-website').hidden = !String(code).startsWith('turnstile_') && code !== 'account_linked';
  $('notice-details').hidden = !error.message;
  $('notice-detail').textContent = error.message ?? '';
}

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
    kind.className = 'muted';
    kind.textContent = message.attachment.kind === 'selection' ? t('sentSelection') : t('sentPage');
    const title = document.createElement('span');
    title.textContent = message.attachment.title;
    attached.append(icon, kind, title);
    item.append(attached);
  }
  const body = document.createElement('div');
  item.append(body);
  fill(body, message.text);
  return item;
}

function fill(body, text) {
  body.replaceChildren(
    ...segments(text).map(({ kind, text: part }) => {
      const el = document.createElement(kind === 'code' ? 'pre' : 'p');
      if (kind === 'code') el.dir = 'ltr';
      el.textContent = part;
      return el;
    }),
  );
}

function scrollDown() {
  $('main').scrollTop = $('main').scrollHeight;
}

/* State */

async function refresh() {
  view = await request('state');
  render();
}

async function act(promise) {
  showNotice(null);
  try {
    const value = await promise;
    if (value?.twoFactor) {
      challenge = value.twoFactor.challenge;
    } else if (value) {
      view = value;
      challenge = null;
    }
  } catch (error) {
    showNotice(error);
  }
  render();
}

$('sign-in-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  button.textContent = t('signingIn');
  act(request('signIn', { email: form.elements.email.value, password: form.elements.password.value })).finally(() => {
    button.disabled = false;
    button.textContent = t('signIn');
    form.elements.password.value = '';
  });
});
$('two-factor-form').addEventListener('submit', (event) => {
  event.preventDefault();
  act(request('secondFactor', { challenge, code: event.currentTarget.elements.code.value }));
});
$('two-factor-back').addEventListener('click', () => {
  challenge = null;
  render();
});
$('guest').addEventListener('click', () => act(request('guest')));
$('server-form').addEventListener('submit', (event) => {
  event.preventDefault();
  act(request('setServer', { server: event.currentTarget.elements.server.value }));
});
$('sign-out').addEventListener('click', () => {
  clearChat();
  act(request('signOut'));
});
$('new-chat').addEventListener('click', () => {
  clearChat();
  render();
});
$('notice-website').addEventListener('click', () => browser.tabs.create({ url: `${view?.server ?? ''}/` }));

function clearChat() {
  if (run) request('stop', { id: run.id });
  run = null;
  messages = [];
  attachment = null;
  chatId = newChatId();
  $('messages').replaceChildren();
  showNotice(null);
}

/* Attach: the only way a page reaches Wasl, and only on this click */

let attaching = false;
$('attach').addEventListener('click', async () => {
  showNotice(null);
  attaching = true;
  renderBusy();
  try {
    attachment = await request('attach', { windowId: await windowId });
  } catch (error) {
    showNotice(error);
  } finally {
    attaching = false;
    render();
  }
});
$('chip-remove').addEventListener('click', () => {
  attachment = null;
  render();
});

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

$('input').addEventListener('input', renderBusy);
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
  $('messages').append(messageElement(sent));
  $('input').value = '';
  attachment = null;

  const reply = { role: 'assistant', text: '' };
  const element = messageElement(reply);
  run = { id: crypto.randomUUID(), status: 'waiting', reply, element, error: null };
  $('messages').append(element);
  render();
  scrollDown();

  const current = run;
  try {
    await request('chat', { id: current.id, chatId, locale, messages: messages.map(({ role, text: body, attachment: page }) => ({ role, text: body, attachment: page })) });
  } catch (error) {
    current.error ??= error;
  }
  if (current.reply.text) {
    messages.push(current.reply);
  } else {
    // Nothing came back: the question returns to the box, with its page, ready to send again.
    current.element.remove();
    messages.pop();
    $('messages').lastElementChild?.remove();
    if (!$('input').value) $('input').value = sent.text;
    attachment ??= sent.attachment;
  }
  if (run === current) run = null;
  if (current.error) {
    showNotice(current.error);
    if (current.error.code === 'not_connected' || current.error.status === 401) await refresh();
  }
  render();
  scrollDown();
});

function onEvent(event) {
  if (event.type === 'delta' && event.text) {
    run.reply.text += event.text;
    run.status = 'writing';
    fill(run.element.lastElementChild, run.reply.text);
    renderBusy();
    scrollDown();
  } else if (event.type === 'error') {
    run.error = { code: event.code, message: event.message };
  }
}

refresh()
  .finally(() => {
    document.body.hidden = false;
  })
  .then(takeAction);
