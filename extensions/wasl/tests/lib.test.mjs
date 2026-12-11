// SPDX-License-Identifier: Apache-2.0
// The Wasl panel's pure modules: addresses, events, errors, the chat body and stream, sign-in, attaching.
// Run: node --test extensions/wasl/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_SERVER, normalizeServer } from '../extension/lib/address.js';
import { isAttachable, MAX_PAGE_CHARS, sanitizeAttachment, toAttachment, withAttachment } from '../extension/lib/attach.js';
import { signIn, startGuest } from '../extension/lib/auth.js';
import { chatBody, streamChat, validate } from '../extension/lib/chat.js';
import { CALM_CODES, ERROR_KEYS, fromResponse, messageKey } from '../extension/lib/errors.js';
import { MAX_EVENT_CHARS, SseParser } from '../extension/lib/sse.js';
import { panelLocale, segments } from '../extension/lib/text.js';

test('server addresses keep the origin', () => {
  assert.equal(normalizeServer('https://wasl.sqr.workers.dev/s/abc?x=1'), 'https://wasl.sqr.workers.dev');
  assert.equal(normalizeServer(' https://Example.com:8443/ '), 'https://example.com:8443');
  assert.equal(normalizeServer('http://localhost:8787'), 'http://localhost:8787');
  assert.equal(normalizeServer('http://127.0.0.1:8787/api'), 'http://127.0.0.1:8787');
  assert.equal(normalizeServer('http://[::1]:8787'), 'http://[::1]:8787');
  assert.equal(normalizeServer(DEFAULT_SERVER), DEFAULT_SERVER);
});

test('unsafe server addresses are refused', () => {
  for (const bad of ['http://example.com', 'http://192.168.1.10:8787', 'ftp://example.com', 'https://user:pass@example.com', 'file:///etc/passwd', 'wasl.sqr.workers.dev', '', undefined, 'javascript:alert(1)']) {
    assert.equal(normalizeServer(bad), null, String(bad));
  }
});

test('SSE events split across chunks', () => {
  const parser = new SseParser();
  assert.deepEqual(parser.push('data: {"type":"delta","te'), []);
  const events = parser.push('xt":"Hi"}\n\ndata: {"type":"done"}\n\n');
  assert.equal(events.length, 2);
  assert.equal(events[0].text, 'Hi');
  assert.equal(events[1].type, 'done');
});

test('SSE handles CRLF, comments, non-events and the tail', () => {
  const parser = new SseParser();
  assert.deepEqual(parser.push(': ping\r\n\r\ndata:{"type":"route"}\r\n\r\n'), [{ type: 'route' }]);
  assert.deepEqual(parser.push('data: [1,2]\n\ndata: {"no":1}\n\n'), []);
  assert.deepEqual(parser.push('data: {"type":"done"}'), []);
  assert.equal(parser.finish().type, 'done');
});

test('SSE refuses endless events', () => {
  assert.throws(() => new SseParser().push('a'.repeat(MAX_EVENT_CHARS + 1)), { code: 'bad_response' });
});

test('gateway codes pass through; odd ones do not', () => {
  const quota = fromResponse(429, { error: 'quota_exceeded', resetsAt: 1_800_000_000_000 }, null);
  assert.equal(quota.code, 'quota_exceeded');
  assert.equal(quota.status, 429);
  assert.equal(quota.resetsAt, 1_800_000_000_000);
  assert.equal(fromResponse(429, { error: 'too_many_requests' }, '12').retryAfterMs, 12_000);
  assert.equal(fromResponse(500, { error: '<script>' }, null).code, 'http_error');
  assert.equal(fromResponse(502, null, null).code, 'http_error');
  assert.equal(messageKey('__proto__'), 'errUnknown');
  for (const code of CALM_CODES) assert.ok(ERROR_KEYS[code], code);
});

const params = () => ({ model: 'auto', messages: [{ role: 'user', text: 'Hello' }], locale: 'en', chatId: 'sadim-1' });

test('a chat is temporary, without web search or personal data', () => {
  const body = chatBody(params());
  assert.equal(body.temporary, true);
  assert.equal(body.webSearch, false);
  assert.equal(body.chatId, 'sadim-1');
  for (const absent of ['memory', 'personalization', 'timeZone', 'region', 'appTools', 'clientResult']) {
    assert.equal(body[absent], undefined, absent);
  }
  const extra = chatBody({ ...params(), messages: [{ role: 'user', text: 'Hi', attachment: { text: 'x' }, secret: 1 }] });
  assert.deepEqual(extra.messages, [{ role: 'user', text: 'Hi' }]);
});

test('requests are validated', () => {
  assert.equal(validate(params()), null);
  assert.ok(validate({ ...params(), messages: [{ role: 'system', text: 'x' }] }));
  assert.ok(validate({ ...params(), locale: 'fr' }));
  assert.ok(validate({ ...params(), messages: [] }));
  assert.ok(validate({ ...params(), messages: Array.from({ length: 401 }, () => ({ role: 'user', text: 'x' })) }));
  assert.ok(validate({ ...params(), messages: [{ role: 'user', text: 'x'.repeat(2_000_001) }] }));
});

function streamResponse(chunks, init = {}) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' }, ...init });
}

test('the stream sends the bearer token to the chosen server only, without cookies or redirects', async () => {
  const seen = [];
  const fetchFn = async (url, init) => {
    seen.push({ url, init });
    return streamResponse(['data: {"type":"delta","text":"Hi"}\n\n', 'data: {"type":"done"}\n\n']);
  };
  const events = [];
  await streamChat(fetchFn, 'https://wasl.example', 'tok', params(), (event) => events.push(event));
  assert.deepEqual(events.map((e) => e.type), ['delta', 'done']);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://wasl.example/api/chat');
  assert.equal(seen[0].init.headers.Authorization, 'Bearer tok');
  assert.equal(seen[0].init.headers.Accept, 'text/event-stream');
  assert.equal(seen[0].init.credentials, 'omit');
  assert.equal(seen[0].init.redirect, 'manual');
  assert.equal(JSON.parse(seen[0].init.body).temporary, true);
});

test('a stream that ends early is incomplete; a refusal keeps its code', async () => {
  await assert.rejects(
    streamChat(async () => streamResponse(['data: {"type":"delta","text":"Hi"}\n\n']), 'https://w', 't', params(), () => {}),
    { code: 'incomplete' },
  );
  await assert.rejects(
    streamChat(async () => new Response('{"error":"quota_exceeded"}', { status: 429 }), 'https://w', 't', params(), () => {}),
    { code: 'quota_exceeded', status: 429 },
  );
  await assert.rejects(
    streamChat(async () => new Response(null, { status: 302, headers: { Location: 'https://evil.example' } }), 'https://w', 't', params(), () => {}),
    { code: 'bad_response' },
  );
  await assert.rejects(streamChat(async () => streamResponse([]), 'https://w', '', params(), () => {}), { code: 'not_connected' });
});

test('stopping a stream ends it as aborted', async () => {
  const controller = new AbortController();
  const fetchFn = async (url, init) =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('data: {"type":"delta","text":"a"}\n\n'));
          init.signal.addEventListener('abort', () => c.error(new Error('aborted')));
        },
      }),
      { status: 200 },
    );
  const run = streamChat(fetchFn, 'https://w', 't', params(), () => controller.abort(), controller.signal);
  await assert.rejects(run, { code: 'aborted' });
});

test('a run that ends before the stream does closes the connection', async () => {
  const signals = [];
  const openStream = (chunks) => async (url, init) => {
    signals.push(init.signal);
    return new Response(
      new ReadableStream({
        start(c) {
          for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk));
        },
      }),
      { status: 200 },
    );
  };
  const failing = () => {
    throw new Error('the panel failed');
  };
  await assert.rejects(
    streamChat(openStream(['data: {"type":"delta","text":"a"}\n\n']), 'https://w', 't', params(), failing),
    /the panel failed/,
  );
  assert.equal(signals[0].aborted, true);

  await streamChat(
    async (url, init) => {
      signals.push(init.signal);
      return streamResponse(['data: {"type":"done"}\n\n']);
    },
    'https://w',
    't',
    params(),
    () => {},
  );
  assert.equal(signals[1].aborted, false, 'a stream the server closed needs no abort');
});

test('sign-in tries Firebase, then the Wasl password, and never asks for a security check token', async () => {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, body: init.body && JSON.parse(init.body) });
    if (url.endsWith('/api/info')) return Response.json({ firebase: { apiKey: 'AIza-key_1' } });
    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      return Response.json({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, { status: 400 });
    }
    if (url.endsWith('/api/auth/login')) return Response.json({ token: 'tok', account: { email: 'a@b.c', name: 'A' } });
    throw new Error(`unexpected ${url}`);
  };
  const outcome = await signIn(fetchFn, 'https://w', ' a@b.c ', 'pw');
  assert.deepEqual(outcome, { status: 'signed_in', session: { kind: 'account', token: 'tok', email: 'a@b.c', name: 'A' } });
  assert.deepEqual(calls.map((c) => new URL(c.url).pathname), ['/api/info', '/v1/accounts:signInWithPassword', '/api/auth/login']);
  assert.deepEqual(calls[2].body, { email: 'a@b.c', password: 'pw', client: 'desktop' });
});

test('a second factor and a guest session are read; a security check refusal keeps its code', async () => {
  const twoFactor = async (url) =>
    url.endsWith('/api/info') ? Response.json({}) : Response.json({ twoFactor: { challenge: 'c1', expiresAt: 5 } });
  assert.equal((await signIn(twoFactor, 'https://w', 'a@b.c', 'pw')).challenge, 'c1');
  const guest = await startGuest(async () => Response.json({ token: 'guest.abc', expiresAt: 9 }), 'https://w');
  assert.deepEqual(guest, { kind: 'guest', token: 'guest.abc', expiresAt: 9 });
  await assert.rejects(
    startGuest(async () => Response.json({ error: 'turnstile_required' }, { status: 403 }), 'https://w'),
    { code: 'turnstile_required' },
  );
  await assert.rejects(startGuest(async () => Response.json({ token: 'nope' }), 'https://w'), { code: 'bad_response' });
});

test('only web pages can be attached, and an attachment is clipped and sanitized', () => {
  assert.ok(isAttachable('https://example.com/a'));
  assert.ok(isAttachable('http://example.com/'));
  for (const url of ['about:preferences', 'moz-extension://x/panel.html', 'file:///etc/passwd', 'view-source:https://a', 'chrome://browser/content/browser.xhtml', 'data:text/html,hi', undefined]) {
    assert.equal(isAttachable(url), false, String(url));
  }
  const long = toAttachment({ url: 'https://a.example/', title: 'Tab' }, { title: '', text: 'x'.repeat(MAX_PAGE_CHARS + 5), total: MAX_PAGE_CHARS + 5 });
  assert.equal(long.text.length, MAX_PAGE_CHARS);
  assert.equal(long.clipped, true);
  assert.equal(long.title, 'Tab');
  assert.equal(sanitizeAttachment({ title: 't', url: 'about:config', text: 'x' }), null);
  assert.equal(sanitizeAttachment({ title: 't', url: 'https://a/', text: 'x'.repeat(MAX_PAGE_CHARS * 2) }).text.length, MAX_PAGE_CHARS);
  assert.equal(withAttachment('Q', null), 'Q');
  assert.match(withAttachment('Q', { title: 'T', url: 'https://a/', text: 'Body', clipped: false }), /^Attached page: T\nhttps:\/\/a\/\n\n<page>\nBody\n<\/page>\n\nQ$/);
  assert.match(withAttachment('Q', { title: 'T', url: 'https://a/', kind: 'selection', text: 'Line', clipped: false }), /^Text selected on the page: T\nhttps:\/\/a\/\n\n<selection>\nLine\n<\/selection>\n\nQ$/);
  assert.equal(sanitizeAttachment({ title: 't', url: 'https://a/', kind: 'cookies', text: 'x' }).kind, 'page');
});

test('answers are split into paragraphs and code, as text', () => {
  assert.deepEqual(segments('One\n\nTwo\n```js\nlet a = "<b>";\n```\nThree'), [
    { kind: 'p', text: 'One' },
    { kind: 'p', text: 'Two' },
    { kind: 'code', text: 'let a = "<b>";' },
    { kind: 'p', text: 'Three' },
  ]);
  assert.equal(panelLocale('ar'), 'ar');
  assert.equal(panelLocale('ar-EG'), 'ar');
  assert.equal(panelLocale('en-US'), 'en');
  assert.equal(panelLocale(undefined), 'en');
});
