/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A device, as far as the server can tell: a token, a key, and the four
// collections a person actually cares about. It encrypts before it sends and
// decrypts after it fetches, so a test that reads the server's own rows sees
// what a server sees, which is nothing.

import { hawkHeaders, ORIGIN } from "./client.mjs";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function b64(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

function unb64(text) {
  return new Uint8Array(Buffer.from(text, "base64url"));
}

export class Device {
  constructor({ handler, token, key, name = "device", now = () => Date.now() }) {
    this.handler = handler;
    this.token = token;
    this.key = key;
    this.name = name;
    this.now = now;
    this.calls = 0;
  }

  async encrypt(value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      this.key,
      encoder.encode(JSON.stringify(value)),
    );
    return JSON.stringify({ iv: b64(iv), ct: b64(new Uint8Array(ciphertext)) });
  }

  async decrypt(payload) {
    const { iv, ct } = JSON.parse(payload);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, this.key, unb64(ct));
    return JSON.parse(decoder.decode(plain));
  }

  async call(method, path, body) {
    const url = `${ORIGIN}/1.5${path}`;
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const auth = await hawkHeaders({ token: this.token, method, url, body: payload, timestamp: this.now() });
    const response = await this.handler(
      new Request(url, {
        method,
        headers: { ...(payload ? { "Content-Type": "application/json" } : {}), ...auth },
        body: payload,
      }),
    );
    this.calls += 1;
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: response.status, headers: response.headers, body: json, text };
  }

  collections() {
    return this.call("GET", "/info/collections");
  }

  /** Write one item: encrypted payload, and the sortindex the collection uses. */
  async push(collection, id, value, { sortindex } = {}) {
    const payload = await this.encrypt(value);
    const body = { payload };
    if (sortindex !== undefined) body.sortindex = sortindex;
    return this.call("PUT", `/${collection}/${id}`, body);
  }

  /** Everything in a collection, decrypted. */
  async pull(collection) {
    const listed = await this.call("GET", `/${collection}?full=1`);
    if (listed.status !== 200) return { status: listed.status, items: [] };
    const items = [];
    for (const record of listed.body) {
      items.push({ id: record.id, value: await this.decrypt(record.payload) });
    }
    return { status: listed.status, items };
  }
}
