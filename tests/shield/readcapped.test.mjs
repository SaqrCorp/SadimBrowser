/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's download size ceiling, with no browser.
// Run: node --test tests/shield/readcapped.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { readCapped } from "../../components/sadimshield/SadimShieldCapped.sys.mjs";

function streamed(chunks) {
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(new Uint8Array(chunk));
        }
        controller.close();
      },
    })
  );
}

test("a body within the limit is returned in one piece", async () => {
  const bytes = await readCapped(streamed([[1, 2, 3], [4, 5]]), 5);
  assert.deepEqual([...bytes], [1, 2, 3, 4, 5]);
});

test("a streamed body with no Content-Length stops at the limit and cancels", async () => {
  let pulled = 0;
  let cancelled = false;
  const response = new Response(
    new ReadableStream({
      pull(controller) {
        pulled++;
        controller.enqueue(new Uint8Array(4));
      },
      cancel() {
        cancelled = true;
      },
    })
  );
  const bytes = await readCapped(response, 10);
  assert.equal(bytes, null, "the caller refuses the update");
  assert.ok(cancelled, "the stream is cancelled at the limit, not drained");
  assert.ok(pulled < 40, `the reader stopped early (pulled ${pulled} chunks)`);
});

test("a response without a readable stream falls back to arrayBuffer with the same limit", async () => {
  const big = new Response(new Uint8Array(11));
  Object.defineProperty(big, "body", { value: null });
  assert.equal(await readCapped(big, 10), null);
  const small = new Response(new Uint8Array(10));
  Object.defineProperty(small, "body", { value: null });
  assert.equal((await readCapped(small, 10)).length, 10);
});
