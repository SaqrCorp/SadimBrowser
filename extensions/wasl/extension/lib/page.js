// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * The page side of browse mode (lib/browse.js). `pageTool` runs inside the tab through
 * `scripting.executeScript({ func: pageTool, args: [op, args] })`, in the add-on's isolated content-script world, so
 * it must not use anything from this module or the page's own script: everything it needs is inside it.
 *
 * What it never does: read a field's value (only button labels), type into a password field, or send a form (by
 * typing with submit, or by clicking its submit button) that holds a password or payment field. It changes nothing
 * in the page for `read` and `find`, and leaves no mark in the page: a numbered element is found again by walking
 * the page the same way and checking it still has the label the last read gave it.
 */
export function pageTool(op, args = {}) {
  const MAX_ELEMENTS = 40;
  const MAX_LABEL = 60;
  const SELECTOR = 'a[href], button, input, select, textarea, [role="button"], [role="link"]';
  const TEXT_TYPES = ['', 'text', 'search', 'email', 'url', 'tel', 'number'];
  const BUTTON_TYPES = ['submit', 'button', 'reset', 'image'];
  const squash = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const tagOf = (el) => String(el.tagName ?? '').toLowerCase();
  const typeOf = (el) => String(el.type ?? '').toLowerCase();
  const fail = (reason) => ({ ok: false, reason });

  function kindOf(el) {
    const tag = tagOf(el);
    if (tag === 'input') {
      const type = typeOf(el);
      if (type === 'hidden') return null;
      if (BUTTON_TYPES.includes(type)) return 'button';
      if (type === 'password') return 'password field';
      if (type === 'file') return 'file field';
      if (type === 'checkbox' || type === 'radio') return type;
      return TEXT_TYPES.includes(type) ? 'field' : `${type} field`;
    }
    if (tag === 'textarea') return 'field';
    if (tag === 'select') return 'list';
    if (tag === 'a') return 'link';
    if (tag === 'button') return 'button';
    const role = el.getAttribute('role');
    return role === 'link' || role === 'button' ? role : null;
  }

  function visible(el) {
    if (el.disabled) return false;
    if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
    return !el.closest?.('[aria-hidden="true"], [inert]');
  }

  /** A short name for the element. A field's own value is never read; a button input's value is its label. */
  function labelOf(el, kind) {
    let text = el.getAttribute('aria-label') || '';
    if (!text && (kind === 'link' || kind === 'button') && tagOf(el) !== 'input') text = el.innerText || el.textContent || '';
    if (!text && kind === 'button' && tagOf(el) === 'input') text = el.value || '';
    if (!text && el.labels?.length) text = el.labels[0].innerText || el.labels[0].textContent || '';
    if (!text) {
      text = el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('alt') || el.getAttribute('name') || '';
    }
    return squash(text).slice(0, MAX_LABEL);
  }

  function elements() {
    const out = [];
    for (const el of Array.from(document.querySelectorAll(SELECTOR))) {
      const kind = kindOf(el);
      if (!kind || !visible(el)) continue;
      out.push({ n: out.length + 1, kind, label: labelOf(el, kind), el });
      if (out.length >= MAX_ELEMENTS) break;
    }
    return out;
  }

  function isSensitiveField(field) {
    const type = typeOf(field);
    const auto = String(field.getAttribute?.('autocomplete') ?? '').toLowerCase();
    const names = `${field.getAttribute?.('name') ?? ''} ${field.id ?? ''}`.toLowerCase();
    return (
      type === 'password' ||
      /(^|\s)cc-|current-password|new-password|one-time-code/.test(auto) ||
      /(card|cc)[-_ ]?(num|no)|cvc|cvv|csc|iban|expir|security[-_ ]?code/.test(names)
    );
  }

  function sensitiveForm(form) {
    return Boolean(form) && Array.from(form.querySelectorAll('input, select, textarea')).some(isSensitiveField);
  }

  function formOf(el) {
    return el.form ?? el.closest?.('form') ?? null;
  }

  /** The element a step names: by number (checked against the last read's label), or by its visible text. */
  function pick() {
    const list = elements();
    if (Number.isSafeInteger(args.element)) {
      const entry = list[args.element - 1];
      if (!entry) return fail('not_found');
      const expect = args.expect;
      if (!expect || expect.kind !== entry.kind || expect.label !== entry.label) return fail('changed');
      return { ok: true, entry };
    }
    const wanted = squash(args.text).toLowerCase();
    if (!wanted) return fail('not_found');
    const clickable = list.filter((e) => e.kind === 'link' || e.kind === 'button');
    const entry = clickable.find((e) => e.label.toLowerCase() === wanted) ?? clickable.find((e) => e.label.toLowerCase().includes(wanted));
    return entry ? { ok: true, entry } : fail('not_found');
  }

  const pageText = () => String(document.body?.innerText ?? '').replace(/\n{3,}/g, '\n\n').trim();

  if (op === 'read') {
    const text = pageText();
    const max = Number.isSafeInteger(args.max) ? args.max : 24000;
    return {
      ok: true,
      title: String(document.title ?? '').slice(0, 300),
      url: String(location.href),
      text: text.slice(0, max),
      total: text.length,
      elements: elements().map(({ n, kind, label }) => ({ n, kind, label })),
    };
  }

  if (op === 'find') {
    const query = squash(args.text).toLowerCase();
    if (!query) return fail('not_found');
    const text = squash(pageText());
    const lower = text.toLowerCase();
    const matches = [];
    let count = 0;
    for (let at = lower.indexOf(query); at !== -1 && count < 1000; at = lower.indexOf(query, at + query.length)) {
      count += 1;
      if (matches.length < 10) matches.push(text.slice(Math.max(0, at - 60), at + query.length + 60));
    }
    return { ok: true, count, matches };
  }

  if (op === 'click') {
    const picked = pick();
    if (!picked.ok) return picked;
    const { el, kind, label } = picked.entry;
    if (kind === 'file field') return fail('file_input');
    const type = typeOf(el);
    const submits = (tagOf(el) === 'button' && (type === 'submit' || type === '')) || (tagOf(el) === 'input' && (type === 'submit' || type === 'image'));
    if (submits && sensitiveForm(formOf(el))) return fail('sensitive_form');
    el.click();
    return { ok: true, kind, label };
  }

  if (op === 'type') {
    const picked = pick();
    if (!picked.ok) return picked;
    const { el, kind, label } = picked.entry;
    if (kind === 'password field' || isSensitiveField(el)) return fail(kind === 'password field' ? 'password' : 'sensitive_form');
    if (kind !== 'field') return fail('not_a_field');
    const form = formOf(el);
    if (args.submit === true) {
      if (!form) return fail('no_form');
      if (sensitiveForm(form)) return fail('sensitive_form');
    }
    el.focus?.();
    el.value = String(args.value ?? '').slice(0, 500);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (args.submit === true) {
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.submit();
    }
    return { ok: true, kind, label, submitted: args.submit === true };
  }

  if (op === 'scroll') {
    const step = Math.round((globalThis.innerHeight || 600) * 0.8);
    const height = document.documentElement?.scrollHeight ?? 0;
    if (args.direction === 'down') globalThis.scrollBy({ top: step });
    else if (args.direction === 'up') globalThis.scrollBy({ top: -step });
    else if (args.direction === 'top') globalThis.scrollTo({ top: 0 });
    else if (args.direction === 'bottom') globalThis.scrollTo({ top: height });
    else return fail('bad_args');
    return { ok: true, y: Math.round(globalThis.scrollY || 0), height };
  }

  return fail('bad_args');
}
