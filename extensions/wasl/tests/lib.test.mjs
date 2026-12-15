// SPDX-License-Identifier: Apache-2.0
// The Wasl panel's pure modules: addresses, events, errors, the chat body and stream, the PKCE sign-in, attaching,
// browse mode's tools and the page code they run.
// Run: node --test extensions/wasl/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_SERVER, FORMER_DEFAULT_SERVERS, normalizeServer, SAQR_ID_ORIGIN, serverFor } from '../extension/lib/address.js';
import { isAttachable, MAX_PAGE_CHARS, sanitizeAttachment, toAttachment, withAttachment } from '../extension/lib/attach.js';
import {
  accountOrigin,
  base64url,
  challengeFor,
  connectResult,
  connectUrl,
  exchangeCode,
  isConnectDone,
  isConnectPage,
  isVerifier,
  makeState,
  makeVerifier,
  signOutPageUrl,
} from '../extension/lib/auth.js';
import {
  APP_TOOL_LIMITS,
  APP_TOOLS,
  checkCall,
  CLIENT_RESULT_CHARS,
  findOutput,
  isBrowsable,
  openableUrl,
  PRESS_TOOLS,
  READ_TOOLS,
  readOutput,
} from '../extension/lib/browse.js';
import { chatBody, streamChat, validate } from '../extension/lib/chat.js';
import { CALM_CODES, canRetry, ERROR_KEYS, fromResponse, messageKey } from '../extension/lib/errors.js';
import { pageTool } from '../extension/lib/page.js';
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

test("Wasl's former address is Wasl's own service, other servers stay as they are", () => {
  assert.deepEqual(FORMER_DEFAULT_SERVERS, ['https://wasl.sqr.workers.dev']);
  assert.equal(serverFor('https://wasl.sqr.workers.dev'), DEFAULT_SERVER);
  assert.equal(serverFor('https://wasl.sqr.workers.dev/chat'), DEFAULT_SERVER);
  assert.equal(serverFor(DEFAULT_SERVER), DEFAULT_SERVER);
  assert.equal(serverFor('https://wasl.example'), 'https://wasl.example');
  assert.equal(serverFor('http://example.com'), null);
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
  assert.equal(canRetry('quota_exceeded'), false);
  assert.equal(canRetry('model_busy'), true);
  for (const gone of ['guest_limit', 'turnstile_required', 'invalid_credentials', 'firebase_unavailable', 'account_linked']) {
    assert.equal(messageKey(gone), 'errUnknown', `${gone} belongs to the old sign-in`);
  }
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

test('a follow-up carries the result, the earlier steps and the resume header, as Wasl asks', async () => {
  const call = { name: 'app_open_url', args: { url: 'https://example.com/' } };
  const first = { ...params(), appTools: APP_TOOLS, clientResult: { stepId: 's1', call, ok: true, output: 'Opened.' } };
  assert.equal(validate(first), null);
  const body = chatBody(first);
  assert.deepEqual(body.clientResult, { stepId: 's1', call, ok: true, output: 'Opened.' });
  assert.equal(body.appSteps, undefined);
  assert.equal(body.appTools, APP_TOOLS);

  const second = { ...first, appSteps: [{ call, ok: true, output: 'Opened.' }], clientResult: { stepId: 's2', call, ok: false, output: 'No.' } };
  assert.equal(validate(second), null);
  assert.deepEqual(chatBody(second).appSteps, [{ call, ok: true, output: 'Opened.' }]);

  assert.ok(validate({ ...params(), clientResult: first.clientResult }), 'a result needs the tools it answers');
  assert.ok(validate({ ...first, appSteps: Array.from({ length: APP_TOOL_LIMITS.steps }, () => ({ call, ok: true, output: '' })) }));
  assert.ok(validate({ ...first, clientResult: { ...first.clientResult, output: 'x'.repeat(CLIENT_RESULT_CHARS + 1) } }));
  assert.ok(validate({ ...first, clientResult: { ...first.clientResult, call: { name: 'run_python', args: {} } } }));
  assert.ok(validate({ ...params(), appTools: APP_TOOLS, appSteps: [{ call, ok: true, output: '' }] }), 'steps come with a result');

  const seen = [];
  await streamChat(async (url, init) => {
    seen.push(init);
    return streamResponse(['data: {"type":"done"}\n\n']);
  }, 'https://w', 't', second, () => {});
  assert.equal(seen[0].headers['x-wasl-resume'], 's2');
  await streamChat(async (url, init) => {
    seen.push(init);
    return streamResponse(['data: {"type":"done"}\n\n']);
  }, 'https://w', 't', params(), () => {});
  assert.equal(seen[1].headers['x-wasl-resume'], undefined);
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

/* Sign in with Saqr ID: PKCE (RFC 7636) and the connect page's answer */

/** A crypto whose random bytes are fixed, so the outputs can be checked exactly. */
const fixedCrypto = (byte) => ({ getRandomValues: (buffer) => buffer.fill(byte), subtle: globalThis.crypto.subtle });

test('verifiers and states are base64url from getRandomValues, of the lengths RFC 7636 asks', () => {
  assert.equal(base64url(new Uint8Array([251, 255, 191])), '-_-_');
  assert.equal(base64url(new Uint8Array([0])), 'AA');
  const verifier = makeVerifier();
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(isVerifier(verifier));
  assert.match(makeState(), /^[A-Za-z0-9_-]{32}$/);
  assert.notEqual(makeVerifier(), makeVerifier());
  assert.equal(makeVerifier(fixedCrypto(0)), 'A'.repeat(43));
  for (const bad of ['short', 'x'.repeat(129), `${'a'.repeat(43)}=`, `${'a'.repeat(43)}+`, undefined]) assert.equal(isVerifier(bad), false, String(bad));
});

test('the challenge is base64url(SHA-256(verifier)) without padding', async () => {
  // RFC 7636 appendix B.
  assert.equal(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  await assert.rejects(challengeFor('too-short'), { code: 'bad_request' });
});

test('the connect address names Sadim, the state and the S256 challenge', () => {
  const url = new URL(connectUrl('https://wasl.example', 'st_ate', 'chal-lenge'));
  assert.equal(`${url.origin}${url.pathname}`, 'https://wasl.example/connect');
  assert.deepEqual(Object.fromEntries(url.searchParams), { client: 'sadim', state: 'st_ate', code_challenge: 'chal-lenge', code_challenge_method: 'S256' });
});

test("Wasl's service signs in on Saqr ID's own site; a stand-in gateway keeps its own pages", () => {
  assert.match(SAQR_ID_ORIGIN, /^https:\/\/[a-z0-9.-]+$/);
  assert.notEqual(SAQR_ID_ORIGIN, DEFAULT_SERVER);
  assert.equal(accountOrigin(DEFAULT_SERVER), SAQR_ID_ORIGIN);
  assert.equal(accountOrigin('https://wasl.example'), 'https://wasl.example');
  assert.equal(accountOrigin('http://localhost:8787'), 'http://localhost:8787');
  const url = new URL(connectUrl(DEFAULT_SERVER, 'S'.repeat(32), 'chal-lenge'));
  assert.equal(`${url.origin}${url.pathname}`, `${SAQR_ID_ORIGIN}/connect`);
  assert.equal(url.searchParams.get('client'), 'sadim');
  assert.equal(url.searchParams.get('prompt'), null, 'a sign-in the user asked for is never silent');
  const out = new URL(signOutPageUrl());
  assert.equal(`${out.origin}${out.pathname}`, `${SAQR_ID_ORIGIN}/signout`);
  assert.deepEqual(Object.fromEntries(out.searchParams), { client: 'sadim' });
});

test("for Wasl's service, only Wasl's and Saqr ID's done pages end a sign-in", () => {
  const state = 'S'.repeat(32);
  for (const origin of [DEFAULT_SERVER, SAQR_ID_ORIGIN]) {
    const url = `${origin}/connect/done#code=abc&state=${state}`;
    assert.ok(isConnectDone(url, DEFAULT_SERVER), origin);
    assert.deepEqual(connectResult(url, DEFAULT_SERVER, state), { code: 'abc' }, origin);
  }
  const saqrIdHost = new URL(SAQR_ID_ORIGIN).host;
  for (const url of [
    `https://${saqrIdHost}.evil.example/connect/done#code=a&state=${state}`,
    `http://${saqrIdHost}/connect/done#code=a&state=${state}`,
    `${SAQR_ID_ORIGIN}/connect/done?code=a&state=${state}`,
    `${SAQR_ID_ORIGIN}/connect#code=a&state=${state}`,
    `https://evil.example/connect/done#code=a&state=${state}`,
  ]) {
    assert.equal(isConnectDone(url, DEFAULT_SERVER), false, url);
    assert.equal(connectResult(url, DEFAULT_SERVER, state).error.code, 'connect_failed', url);
  }
  // A stand-in gateway's sign-in ends only on its own done page.
  assert.equal(isConnectDone(`${SAQR_ID_ORIGIN}/connect/done#code=a&state=${state}`, 'https://wasl.example'), false);
  assert.equal(isConnectDone(`${DEFAULT_SERVER}/connect/done#code=a&state=${state}`, 'https://wasl.example'), false);
});

test('every Saqr ID page is a sign-in page, where no page code runs', () => {
  for (const server of [DEFAULT_SERVER, 'https://wasl.example']) {
    for (const url of [SAQR_ID_ORIGIN, `${SAQR_ID_ORIGIN}/`, `${SAQR_ID_ORIGIN}/account`, `${SAQR_ID_ORIGIN}/signout?client=sadim`, `${SAQR_ID_ORIGIN}/connect?client=sadim`]) {
      assert.ok(isConnectPage(url, server), `${url} with ${server}`);
      assert.equal(isBrowsable({ url, incognito: false }, server), false, url);
    }
  }
  assert.ok(isConnectPage(`${DEFAULT_SERVER}/connect/done#code=a`, DEFAULT_SERVER));
  assert.equal(isConnectPage(`${DEFAULT_SERVER}/c/123`, DEFAULT_SERVER), false, "Wasl's own pages stay browsable");
  assert.equal(isConnectPage(`${SAQR_ID_ORIGIN}.evil.example/account`, DEFAULT_SERVER), false);
});

test('only the Wasl address ends a sign-in, and its connect pages are known', () => {
  const server = 'https://wasl.example';
  assert.ok(isConnectDone('https://wasl.example/connect/done#code=a&state=b', server));
  for (const url of [
    'https://wasl.example/connect/done?code=a&state=b',
    'https://wasl.example.evil.com/connect/done#code=a',
    'https://evil.example/connect/done#code=a',
    'http://wasl.example/connect/done#code=a',
    undefined,
  ]) {
    assert.equal(isConnectDone(url, server), false, String(url));
  }
  for (const url of ['https://wasl.example/connect', 'https://wasl.example/connect?client=sadim', 'https://wasl.example/connect/done#x']) {
    assert.ok(isConnectPage(url, server), url);
  }
  for (const url of ['https://wasl.example/', 'https://wasl.example/connections', 'https://other.example/connect']) {
    assert.equal(isConnectPage(url, server), false, url);
  }
});

test("the done page's fragment: a code with the right state, Cancel, or a refusal", () => {
  const server = 'https://wasl.example';
  const done = (fragment) => connectResult(`${server}/connect/done#${fragment}`, server, 'S'.repeat(32));
  assert.deepEqual(done(`code=abc-1.2_3~&state=${'S'.repeat(32)}`), { code: 'abc-1.2_3~' });
  assert.deepEqual(done(`state=${'S'.repeat(32)}&code=xyz`), { code: 'xyz' });
  assert.equal(done(`error=access_denied&state=${'S'.repeat(32)}`).error.code, 'connect_denied');
  assert.equal(done(`code=abc&state=${'T'.repeat(32)}`).error.code, 'connect_state');
  assert.equal(done('code=abc').error.code, 'connect_state');
  assert.equal(done(`error=access_denied&state=other`).error.code, 'connect_state', 'Cancel for another request is not this one');
  assert.equal(done(`error=server_error&state=${'S'.repeat(32)}`).error.code, 'connect_failed');
  assert.equal(done(`state=${'S'.repeat(32)}`).error.code, 'connect_failed');
  assert.equal(done(`code=${encodeURIComponent('<b>')}&state=${'S'.repeat(32)}`).error.code, 'connect_failed');
  assert.equal(done(`code=${'a'.repeat(513)}&state=${'S'.repeat(32)}`).error.code, 'connect_failed');
  assert.equal(connectResult('https://evil.example/connect/done#code=a&state=b', server, 'b').error.code, 'connect_failed');
});

test('the code and the verifier go to the token endpoint only, without cookies; a refused code is invalid_code', async () => {
  const verifier = makeVerifier();
  const seen = [];
  const session = await exchangeCode(
    async (url, init) => {
      seen.push({ url, init });
      return Response.json({ account: { email: 'a@b.c', name: 'A' }, token: 'tok' });
    },
    'https://w',
    'the-code',
    verifier,
  );
  assert.deepEqual(session, { kind: 'account', token: 'tok', email: 'a@b.c', name: 'A' });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://w/api/auth/connect/token');
  assert.deepEqual(JSON.parse(seen[0].init.body), { code: 'the-code', codeVerifier: verifier });
  assert.equal(seen[0].init.credentials, 'omit');
  assert.equal(seen[0].init.redirect, 'manual');
  assert.equal(seen[0].init.headers.Authorization, undefined);

  for (const status of [400, 401]) {
    await assert.rejects(exchangeCode(async () => Response.json({ error: 'invalid_code' }, { status }), 'https://w', 'c', verifier), { code: 'invalid_code', status });
    await assert.rejects(exchangeCode(async () => Response.json({}, { status }), 'https://w', 'c', verifier), { code: 'invalid_code' });
  }
  await assert.rejects(exchangeCode(async () => Response.json({ token: 'tok' }), 'https://w', 'c', verifier), { code: 'bad_response' });
  await assert.rejects(exchangeCode(async () => new Response(null, { status: 302, headers: { Location: 'https://evil.example' } }), 'https://w', 'c', verifier), { code: 'bad_response' });
  await assert.rejects(exchangeCode(async () => Response.json({}), 'https://w', 'c', 'short'), { code: 'bad_request' });
  await assert.rejects(exchangeCode(async () => Response.json({ error: 'too_many_attempts' }, { status: 429 }), 'https://w', 'c', verifier), { code: 'too_many_attempts' });
});

test("Wasl's service trades the code at Saqr ID", async () => {
  const seen = [];
  await exchangeCode(
    async (url) => {
      seen.push(url);
      return Response.json({ account: { email: 'a@b.c' }, token: 'tok' });
    },
    DEFAULT_SERVER,
    'the-code',
    makeVerifier(),
  );
  assert.deepEqual(seen, [`${SAQR_ID_ORIGIN}/api/auth/connect/token`]);
});

/* Browse mode: the tools Sadim declares and how a call is checked */

test("Sadim's app tools fit Wasl's AppToolSchema and APP_TOOL_LIMITS", () => {
  assert.ok(APP_TOOLS.length <= APP_TOOL_LIMITS.tools);
  assert.equal(new Set(APP_TOOLS.map((t) => t.name)).size, APP_TOOLS.length);
  for (const tool of APP_TOOLS) {
    assert.match(tool.name, /^app_[a-z][a-z0-9_]{0,43}$/);
    assert.ok(tool.description.trim().length > 0 && tool.description.length <= APP_TOOL_LIMITS.descriptionChars, tool.name);
    assert.equal(tool.parameters.type, 'object');
    const props = Object.entries(tool.parameters.properties);
    assert.ok(props.length <= APP_TOOL_LIMITS.properties);
    for (const [key, spec] of props) {
      assert.match(key, /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/);
      assert.deepEqual(Object.keys(spec).filter((k) => !['type', 'description', 'enum', 'items'].includes(k)), [], `${tool.name}.${key}`);
      assert.ok(['string', 'number', 'integer', 'boolean', 'array', 'object'].includes(spec.type));
      assert.ok((spec.description ?? '').length <= APP_TOOL_LIMITS.propertyDescriptionChars);
    }
    for (const key of tool.parameters.required ?? []) assert.ok(Object.hasOwn(tool.parameters.properties, key));
    assert.ok(JSON.stringify(tool.parameters).length <= APP_TOOL_LIMITS.schemaChars);
  }
  assert.deepEqual([...READ_TOOLS].sort(), ['app_find_on_page', 'app_read_page']);
  assert.deepEqual([...PRESS_TOOLS].sort(), ['app_back', 'app_click', 'app_open_url', 'app_scroll', 'app_type']);
});

test('a call is checked against the tools: name, argument names, types and sizes', () => {
  assert.deepEqual(checkCall({ name: 'app_open_url', args: { url: 'https://example.com/' } }), { ok: true, name: 'app_open_url', args: { url: 'https://example.com/' } });
  assert.equal(checkCall({ name: 'app_read_page' }).ok, true);
  assert.equal(checkCall({ name: 'app_close_tabs', args: {} }).reason, 'unknown_tool');
  assert.equal(checkCall({ name: 'run_python', args: {} }).reason, 'unknown_tool');
  assert.equal(checkCall({ name: 'app_scroll', args: { direction: 'sideways' } }).reason, 'bad_args');
  assert.equal(checkCall({ name: 'app_scroll', args: {} }).reason, 'bad_args');
  assert.equal(checkCall({ name: 'app_click', args: {} }).reason, 'bad_args');
  assert.equal(checkCall({ name: 'app_click', args: { element: 0 } }).reason, 'bad_args');
  assert.equal(checkCall({ name: 'app_click', args: { element: 1.5 } }).reason, 'bad_args');
  assert.equal(checkCall({ name: 'app_click', args: { element: 2, script: 'x' } }).reason, 'bad_args');
  assert.equal(checkCall({ name: 'app_type', args: { element: 1, text: 'x'.repeat(501) } }).reason, 'bad_args');
  assert.equal(checkCall({ name: 'app_type', args: { element: 1, text: 'a', submit: 'yes' } }).reason, 'bad_args');
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'about:config', 'https://u:p@example.com/', 'example.com', `https://a.example/${'x'.repeat(2048)}`]) {
    assert.equal(checkCall({ name: 'app_open_url', args: { url } }).ok, false, url);
  }
  assert.equal(openableUrl(' http://example.com/a?b=1 '), 'http://example.com/a?b=1');
});

test('page code runs only in a web page in a normal window, never on Wasl\'s connect pages', () => {
  const server = 'https://wasl.example';
  assert.ok(isBrowsable({ url: 'https://news.example/', incognito: false }, server));
  assert.ok(isBrowsable({ url: 'https://wasl.example/c/123' }, server));
  for (const url of ['about:newtab', 'moz-extension://uuid/panel/panel.html', 'file:///home/a.html', 'view-source:https://a.example/', 'chrome://browser/content/browser.xhtml', 'data:text/html,x', 'https://wasl.example/connect?client=sadim', 'https://wasl.example/connect/done#code=a']) {
    assert.equal(isBrowsable({ url }, server), false, url);
  }
  assert.equal(isBrowsable({ url: 'https://news.example/', incognito: true }, server), false, 'private windows');
  assert.equal(isBrowsable(undefined, server), false);
});

test('what Wasl reads back stays within CLIENT_RESULT_CHARS', () => {
  const read = readOutput({ title: 'T', url: 'https://a/', text: 'x'.repeat(50_000), total: 50_000, elements: Array.from({ length: 60 }, (_, i) => ({ n: i + 1, kind: 'link', label: 'y'.repeat(100) })) });
  assert.ok(read.length <= CLIENT_RESULT_CHARS, String(read.length));
  assert.match(read, /^Title: T\nAddress: https:\/\/a\/\n\nLinks, buttons and fields:\n\[1\] link: y+…/);
  assert.ok(!read.includes('[41]'), 'at most 40 elements');
  assert.match(read, /only the start was read/);
  assert.equal(findOutput('cat', { matches: [], count: 0 }), 'No match for "cat" on this page.');
  assert.match(findOutput('cat', { matches: ['a cat sat'], count: 3 }), /^3 matches for "cat", the first 1:\n1\. …a cat sat…$/);
});

/* The page code, against a small fake page */

function fakePage(nodes, { title = 'Shop', href = 'https://shop.example/', text = 'Welcome to the shop.\n\n\n\nCats and more cats.' } = {}) {
  const events = [];
  const make = (spec) => {
    const el = {
      tagName: spec.tag.toUpperCase(),
      type: spec.type ?? (spec.tag === 'button' ? 'submit' : spec.tag === 'input' ? 'text' : ''),
      value: spec.value ?? '',
      disabled: false,
      id: spec.id ?? '',
      innerText: spec.text ?? '',
      labels: spec.label ? [{ innerText: spec.label }] : [],
      form: null,
      clicked: 0,
      getAttribute: (name) => spec.attrs?.[name] ?? null,
      getClientRects: () => (spec.hidden ? [] : [{}]),
      closest: () => null,
      click() {
        this.clicked += 1;
      },
      focus() {},
      dispatchEvent(event) {
        events.push([spec.id, event.type]);
      },
    };
    return el;
  };
  const els = nodes.map(make);
  const forms = new Map();
  nodes.forEach((spec, i) => {
    if (!spec.form) return;
    if (!forms.has(spec.form)) {
      const fields = [];
      forms.set(spec.form, {
        fields,
        submitted: 0,
        querySelectorAll: () => fields.filter((f) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(f.tagName)),
        requestSubmit() {
          this.submitted += 1;
        },
      });
    }
    const form = forms.get(spec.form);
    form.fields.push(els[i]);
    els[i].form = form;
  });
  globalThis.document = { title, body: { innerText: text }, documentElement: { scrollHeight: 4000 }, querySelectorAll: () => els };
  globalThis.location = { href };
  return { els, forms, events };
}

const SHOP = [
  { tag: 'a', text: 'Home' },
  { tag: 'input', type: 'hidden', id: 'csrf', value: 'secret' },
  { tag: 'a', text: 'Hidden link', hidden: true },
  { tag: 'input', id: 'q', attrs: { placeholder: 'Search' }, value: 'typed by the user', form: 'search' },
  { tag: 'button', text: 'Go', form: 'search' },
  { tag: 'input', id: 'email', type: 'email', label: 'Email', form: 'login' },
  { tag: 'input', id: 'pw', type: 'password', label: 'Password', value: 'hunter2', form: 'login' },
  { tag: 'button', text: 'Sign in', form: 'login' },
  { tag: 'input', id: 'card', attrs: { autocomplete: 'cc-number', name: 'card' }, label: 'Card number', form: 'pay' },
  { tag: 'input', id: 'note', label: 'Note', form: 'pay' },
  { tag: 'input', type: 'submit', value: 'Pay now', form: 'pay' },
  { tag: 'input', type: 'file', id: 'upload', label: 'Upload' },
];

/** What the last read said of element n of SHOP, as the background passes it along. */
const SHOP_READ = [
  ['link', 'Home'],
  ['field', 'Search'],
  ['button', 'Go'],
  ['field', 'Email'],
  ['password field', 'Password'],
  ['button', 'Sign in'],
  ['field', 'Card number'],
  ['field', 'Note'],
  ['button', 'Pay now'],
  ['file field', 'Upload'],
];
const expect = (n) => ({ element: n, expect: { kind: SHOP_READ[n - 1][0], label: SHOP_READ[n - 1][1] } });

test('read numbers the visible links, buttons and fields and never reads a field value', () => {
  fakePage(SHOP);
  const read = pageTool('read', { max: 1000 });
  assert.equal(read.ok, true);
  assert.equal(read.title, 'Shop');
  assert.equal(read.url, 'https://shop.example/');
  assert.equal(read.text, 'Welcome to the shop.\n\nCats and more cats.');
  assert.deepEqual(read.elements, SHOP_READ.map(([kind, label], i) => ({ n: i + 1, kind, label })));
  const json = JSON.stringify(read);
  for (const secret of ['secret', 'typed by the user', 'hunter2']) assert.ok(!json.includes(secret), secret);
  const found = pageTool('find', { text: 'CATS' });
  assert.equal(found.count, 2);
  assert.match(found.matches[0], /Cats and more cats/);
});

test('click: by number only when the page still matches the last read, or by visible text', () => {
  const { els } = fakePage(SHOP);
  assert.deepEqual(pageTool('click', { element: 1, expect: { kind: 'link', label: 'Home' } }), { ok: true, kind: 'link', label: 'Home' });
  assert.equal(els[0].clicked, 1);
  assert.equal(pageTool('click', { element: 1, expect: { kind: 'link', label: 'Other' } }).reason, 'changed');
  assert.equal(pageTool('click', { element: 1 }).reason, 'changed');
  assert.equal(pageTool('click', { element: 99, expect: { kind: 'link', label: 'Home' } }).reason, 'not_found');
  assert.equal(pageTool('click', { text: 'go' }).ok, true);
  assert.equal(els[4].clicked, 1);
  assert.equal(pageTool('click', { text: 'Nothing like it' }).reason, 'not_found');
});

test('click never sends a form with a password or payment field, and never opens a file picker', () => {
  const page = fakePage(SHOP);
  assert.equal(pageTool('click', expect(6)).reason, 'sensitive_form', 'Sign in, next to a password');
  assert.equal(pageTool('click', expect(9)).reason, 'sensitive_form', 'Pay now, next to a card number');
  assert.equal(page.els[7].clicked + page.els[10].clicked, 0);
  assert.equal(pageTool('click', expect(10)).reason, 'file_input');
  assert.equal(pageTool('click', { text: 'Sign in' }).reason, 'sensitive_form');
});

test('type: never into a password or payment field, and sends only a form without them', () => {
  let page = fakePage(SHOP);
  assert.equal(pageTool('type', { ...expect(5), value: 'x' }).reason, 'password');
  assert.equal(pageTool('type', { ...expect(7), value: '4111' }).reason, 'sensitive_form');
  assert.equal(pageTool('type', { ...expect(1), value: 'x' }).reason, 'not_a_field');
  assert.equal(pageTool('type', { ...expect(10), value: 'x' }).reason, 'not_a_field');

  page = fakePage(SHOP);
  assert.equal(pageTool('type', { ...expect(8), value: 'gift', submit: true }).reason, 'sensitive_form', 'the note is in the payment form');
  assert.equal(page.els[9].value, '', 'nothing typed before the refusal');
  assert.equal(pageTool('type', { ...expect(4), value: 'me@b.c', submit: true }).reason, 'sensitive_form', 'the email is in the sign-in form');

  page = fakePage(SHOP);
  const typed = pageTool('type', { ...expect(2), value: 'cats', submit: true });
  assert.deepEqual(typed, { ok: true, kind: 'field', label: 'Search', submitted: true });
  assert.equal(page.els[3].value, 'cats');
  assert.equal(page.forms.get('search').submitted, 1);
  assert.deepEqual(page.events, [['q', 'input'], ['q', 'change']]);
});

test('scroll moves by most of a screen, or to either end', () => {
  const moves = [];
  fakePage(SHOP);
  globalThis.innerHeight = 1000;
  globalThis.scrollY = 0;
  globalThis.scrollBy = (o) => moves.push(['by', o.top]);
  globalThis.scrollTo = (o) => moves.push(['to', o.top]);
  for (const direction of ['down', 'up', 'top', 'bottom']) assert.equal(pageTool('scroll', { direction }).ok, true);
  assert.deepEqual(moves, [['by', 800], ['by', -800], ['to', 0], ['to', 4000]]);
  assert.equal(pageTool('scroll', { direction: 'left' }).ok, false);
  assert.equal(pageTool('eval', {}).ok, false);
});
