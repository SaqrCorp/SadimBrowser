// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * Attaching a tab: the only way a page reaches Wasl. The background reads a tab only when the panel asks
 * after the user pressed Attach, and only a web page (http or https); the text goes into the user's next
 * message and nowhere else (internal architecture notes section 4).
 */

/** Characters of a page sent with a message. Wasl accepts 200,000 per turn; a page rarely needs more. */
export const MAX_PAGE_CHARS = 24_000;

export function isAttachable(url) {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Runs inside the page through scripting.executeScript, so it must not use anything from this module.
 * Reads the visible text only: no form values, no hidden elements, no cookies or storage.
 */
export function readPage(max) {
  const text = (document.body?.innerText ?? '').replace(/\n{3,}/g, '\n\n').trim();
  return {
    title: document.title.slice(0, 300),
    text: text.slice(0, max),
    total: text.length,
  };
}

/**
 * The attachment as the panel may hold it: what was read (the page or the selection), from where, and how much
 * was cut.
 */
export function toAttachment(tab, result, kind = 'page') {
  const text = typeof result?.text === 'string' ? result.text.slice(0, MAX_PAGE_CHARS) : '';
  const total = Number.isSafeInteger(result?.total) ? result.total : text.length;
  return {
    title: (typeof result?.title === 'string' && result.title) || tab.title || tab.url,
    url: tab.url,
    kind: kind === 'selection' ? 'selection' : 'page',
    text,
    clipped: total > text.length,
  };
}

/** An attachment the panel sends back with a message, held to the same shape and size; anything else is none. */
export function sanitizeAttachment(value) {
  if (!value || typeof value !== 'object') return null;
  const { title, url, kind, text, clipped } = value;
  if (typeof title !== 'string' || typeof text !== 'string' || !isAttachable(url)) return null;
  return {
    title: title.slice(0, 300),
    url,
    kind: kind === 'selection' ? 'selection' : 'page',
    text: text.slice(0, MAX_PAGE_CHARS),
    clipped: clipped === true,
  };
}

/** The user's turn with the attached page or selection before the question, so Wasl reads it first. */
export function withAttachment(question, attachment) {
  if (!attachment) return question;
  if (attachment.kind === 'selection') {
    const cut = attachment.clipped ? '\n[The selection continues; only the start was attached.]' : '';
    return `Text selected on the page: ${attachment.title}\n${attachment.url}\n\n<selection>\n${attachment.text}${cut}\n</selection>\n\n${question}`;
  }
  const cut = attachment.clipped ? '\n[The page continues; only the start was attached.]' : '';
  return `Attached page: ${attachment.title}\n${attachment.url}\n\n<page>\n${attachment.text}${cut}\n</page>\n\n${question}`;
}
