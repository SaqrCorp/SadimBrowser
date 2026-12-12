// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * "Let Wasl browse": Sadim's app tools (Wasl's packages/core/src/contracts.ts, AppToolSchema). The user turns
 * browse mode on for one chat in the panel; only then does a chat request declare these tools (appTools). Wasl
 * never runs them: it hands an approved call back as a `client_tool` event, the panel shows it as a step, and the
 * background runs it on the tab the user is on and sends the result back (clientResult, appSteps).
 *
 * Two tools only read the tab the user is on and run as soon as Wasl asks (READ_TOOLS). Every other tool changes
 * something and runs only after the user presses Run on its card (PRESS_TOOLS).
 *
 * Nothing here uses a browser API, so the tests run it in Node.
 */

import { MAX_PAGE_CHARS } from './attach.js';
import { isConnectPage } from './auth.js';

/** Wasl's APP_TOOL_LIMITS and CLIENT_RESULT_CHARS (packages/core/src/limits.ts, contracts.ts). */
export const APP_TOOL_LIMITS = {
  tools: 12,
  properties: 12,
  descriptionChars: 600,
  propertyDescriptionChars: 300,
  schemaChars: 4000,
  /** App tool calls one message may chain: the first request plus follow-ups. */
  steps: 6,
};
export const CLIENT_RESULT_CHARS = 8000;
/** Links, buttons and fields app_read_page numbers. */
export const MAX_ELEMENTS = 40;
export const MAX_LABEL_CHARS = 60;
export const MAX_TYPED_CHARS = 500;
export const MAX_FIND_CHARS = 200;
export const MAX_URL_CHARS = 2048;

/** Tool descriptions are for the model and stay English in both interface languages. */
export const APP_TOOLS = [
  {
    name: 'app_read_page',
    description:
      "Read the tab the user has open in Sadim, the browser: its title, address and visible text (clipped), and a numbered list of its links, buttons and fields. Read the page again after it changes. Numbers refer to the last read only. Runs at once; it only reads.",
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'app_find_on_page',
    description: 'Find text on the open tab. Returns each match with a few words around it. Runs at once; it only reads.',
    parameters: {
      type: 'object',
      properties: { text: { type: 'string', description: 'The words to find, at most 200 characters.' } },
      required: ['text'],
    },
  },
  {
    name: 'app_open_url',
    description:
      'Open an http or https address in the open tab, in place of the page there. The user confirms with Run first. Read the page afterwards to see it.',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', description: 'A full http or https address.' } },
      required: ['url'],
    },
  },
  {
    name: 'app_click',
    description:
      'Click a link or button on the open tab: by its number from the last app_read_page, or by its visible text when it has no number. The user confirms with Run first. Never used to submit a form with a password or payment field.',
    parameters: {
      type: 'object',
      properties: {
        element: { type: 'integer', description: 'The number of the link or button in the last app_read_page.' },
        text: { type: 'string', description: 'The visible text of the link or button, when there is no number.' },
      },
    },
  },
  {
    name: 'app_type',
    description:
      'Type text into a field on the open tab, by its number from the last app_read_page; optionally send the form after. The user confirms with Run first. Never types into a password field and never sends a form with a password or payment field.',
    parameters: {
      type: 'object',
      properties: {
        element: { type: 'integer', description: 'The number of the field in the last app_read_page.' },
        text: { type: 'string', description: 'What to type, at most 500 characters. It replaces what the field holds.' },
        submit: { type: 'boolean', description: 'Send the form after typing, as pressing Enter would.' },
      },
      required: ['element', 'text'],
    },
  },
  {
    name: 'app_scroll',
    description: 'Scroll the open tab. The user confirms with Run first.',
    parameters: {
      type: 'object',
      properties: { direction: { type: 'string', enum: ['down', 'up', 'top', 'bottom'] } },
      required: ['direction'],
    },
  },
  {
    name: 'app_back',
    description: 'Go back one page in the open tab, like the Back button. The user confirms with Run first.',
    parameters: { type: 'object', properties: {} },
  },
];

const TOOLS = new Map(APP_TOOLS.map((tool) => [tool.name, tool]));

/** Run as soon as Wasl asks, while browse mode is on: they only read the tab the user is on. */
export const READ_TOOLS = new Set(['app_read_page', 'app_find_on_page']);
/** Change something: never run before the user presses Run on the card. */
export const PRESS_TOOLS = new Set(APP_TOOLS.map((tool) => tool.name).filter((name) => !READ_TOOLS.has(name)));

export function needsPress(name) {
  return !READ_TOOLS.has(name);
}

/** The tools that run page code in the tab, and so need a web page there. */
export const PAGE_TOOLS = new Set(['app_read_page', 'app_find_on_page', 'app_click', 'app_type', 'app_scroll']);

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * A call Wasl handed back, checked against Sadim's own tools: a known name, only declared arguments, each of its
 * type and within its size. `{ ok: true, name, args }` with the arguments copied, or `{ ok: false, reason }`.
 */
export function checkCall(call) {
  const tool = typeof call?.name === 'string' ? TOOLS.get(call.name) : undefined;
  if (!tool) return { ok: false, reason: 'unknown_tool' };
  const args = isPlainObject(call.args) ? call.args : {};
  const { properties, required = [] } = tool.parameters;
  const clean = {};
  for (const [key, value] of Object.entries(args)) {
    const spec = Object.hasOwn(properties, key) ? properties[key] : null;
    if (!spec) return { ok: false, reason: 'bad_args' };
    if (spec.type === 'integer' && !(Number.isSafeInteger(value) && value >= 1)) return { ok: false, reason: 'bad_args' };
    if (spec.type === 'boolean' && typeof value !== 'boolean') return { ok: false, reason: 'bad_args' };
    if (spec.type === 'string' && typeof value !== 'string') return { ok: false, reason: 'bad_args' };
    if (spec.enum && !spec.enum.includes(value)) return { ok: false, reason: 'bad_args' };
    clean[key] = value;
  }
  for (const key of required) if (!Object.hasOwn(clean, key)) return { ok: false, reason: 'bad_args' };
  if (tool.name === 'app_click' && clean.element === undefined && !clean.text?.trim()) return { ok: false, reason: 'bad_args' };
  if (tool.name === 'app_find_on_page' && (!clean.text.trim() || clean.text.length > MAX_FIND_CHARS)) return { ok: false, reason: 'bad_args' };
  if (tool.name === 'app_type' && clean.text.length > MAX_TYPED_CHARS) return { ok: false, reason: 'bad_args' };
  if (tool.name === 'app_click' && typeof clean.text === 'string' && clean.text.length > MAX_LABEL_CHARS * 4) return { ok: false, reason: 'bad_args' };
  if (tool.name === 'app_open_url' && !openableUrl(clean.url)) return { ok: false, reason: 'bad_url' };
  return { ok: true, name: tool.name, args: clean };
}

/** An address app_open_url may open: http or https, no user name or password, not too long. Null otherwise. */
export function openableUrl(input) {
  if (typeof input !== 'string' || input.length > MAX_URL_CHARS) return null;
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname || url.username || url.password) return null;
  return url.href;
}

/**
 * A tab the add-on may run page code in: an http or https page in a normal window, never Wasl's own connect pages.
 * about:, moz-extension:, file:, view-source: and every other scheme are refused by the http and https check.
 */
export function isBrowsable(tab, server) {
  if (!tab || tab.incognito) return false;
  let url;
  try {
    url = new URL(tab.url);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  return !isConnectPage(tab.url, server);
}

/** The host to show on a card, for a check that is about what the user sees, not about trust. */
export function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

const clip = (text, max) => (text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text);

/**
 * app_read_page's result as the text Wasl reads, within CLIENT_RESULT_CHARS: the title and address, the numbered
 * links, buttons and fields, then as much of the visible text as fits.
 */
export function readOutput(result) {
  const title = clip(String(result?.title ?? ''), 300);
  const url = clip(String(result?.url ?? ''), 500);
  const elements = Array.isArray(result?.elements) ? result.elements.slice(0, MAX_ELEMENTS) : [];
  const lines = elements.map((el) => `[${el.n}] ${el.kind}: ${clip(String(el.label ?? ''), MAX_LABEL_CHARS) || '(no label)'}`);
  const head = `Title: ${title}\nAddress: ${url}\n\nLinks, buttons and fields:\n${lines.join('\n') || '(none)'}\n\nVisible text:\n`;
  const room = CLIENT_RESULT_CHARS - head.length - 60;
  const text = String(result?.text ?? '').slice(0, MAX_PAGE_CHARS);
  const cut = text.length > room || (Number.isSafeInteger(result?.total) && result.total > text.length);
  return `${head}${text.slice(0, Math.max(0, room))}${cut ? '\n[The page continues; only the start was read.]' : ''}`;
}

/** app_find_on_page's result as text. */
export function findOutput(query, result) {
  const matches = Array.isArray(result?.matches) ? result.matches : [];
  if (!matches.length) return `No match for "${clip(query, MAX_FIND_CHARS)}" on this page.`;
  const total = Number.isSafeInteger(result?.count) ? result.count : matches.length;
  const body = matches.map((m, i) => `${i + 1}. …${clip(String(m), 300)}…`).join('\n');
  return clip(`${total} match${total === 1 ? '' : 'es'} for "${clip(query, MAX_FIND_CHARS)}"${total > matches.length ? `, the first ${matches.length}` : ''}:\n${body}`, CLIENT_RESULT_CHARS);
}

/** What the model reads when a step did not run: the reason in a sentence, never page content. */
export const STEP_FAILURES = {
  skipped: 'The user chose Skip, so this action did not run. Do not try it again unless the user asks.',
  unknown_tool: 'Sadim has no such tool.',
  bad_args: 'The arguments do not match the tool.',
  bad_url: 'Only full http and https addresses can be opened.',
  not_a_page: 'Wasl cannot act on the open tab: it is not a web page, or it is one of Wasl\'s own sign-in pages.',
  page_unreadable: 'Sadim could not run this on the page.',
  no_read: 'There is no numbered list for this page yet. Call app_read_page first.',
  changed: 'The page changed since it was read. Call app_read_page again.',
  not_found: 'No link, button or field matches. Call app_read_page to see what is on the page.',
  not_a_field: 'That number is not a field you can type into.',
  password: 'Sadim never types into password fields. Ask the user to type it themselves.',
  sensitive_form: 'Sadim never sends a form with a password or payment field. Ask the user to do it themselves.',
  no_form: 'That field is not in a form, so there is nothing to send.',
  file_input: 'Sadim never opens a file picker for Wasl.',
  no_history: 'There is no earlier page in this tab.',
};

export function failureOutput(reason) {
  return Object.hasOwn(STEP_FAILURES, reason) ? STEP_FAILURES[reason] : STEP_FAILURES.page_unreadable;
}
