// The publish job died on 2026-12-31 with an undici assertion instead of an
// error about a list: "AssertionError: assert(!this.paused)" from
// Parser.finish, after a request had been aborted while its body was being
// read. A scheduled job that reports a broken HTTP client tells you nothing
// about which list failed, so the timeout is translated here.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchList } from "../../shield/tools/fetch.mjs";

const source = { id: "example", url: "https://lists.example/x.txt", maxBytes: 1_000_000 };

// fetch, asked for a body, that only gives up when the signal fires: the shape
// undici takes when a timeout lands mid-body.
function stalled(throwOnAbort) {
  return async (url, options) => {
    await new Promise((resolve) => options.signal.addEventListener("abort", resolve, { once: true }));
    throw throwOnAbort;
  };
}

test("a list that does not answer is a timeout, not an assertion", async () => {
  const assertion = new Error("The expression evaluated to a falsy value: assert(!this.paused)");
  assertion.name = "AssertionError";
  assertion.code = "ERR_ASSERTION";
  await assert.rejects(
    fetchList(source, "", stalled(assertion), {}, { timeoutMs: 5 }),
    /example: no answer within/,
  );
});

test("a list that does not answer is a timeout, even when fetch says so properly", async () => {
  const abort = new Error("The operation was aborted due to timeout");
  abort.name = "TimeoutError";
  await assert.rejects(fetchList(source, "", stalled(abort), {}, { timeoutMs: 5 }), /example: no answer within/);
});

test("an answer that never finishes its body is a timeout too", async () => {
  const fetchImpl = async () => ({
    status: 200,
    ok: true,
    headers: { get: () => "" },
    body: { getReader: () => ({ read: () => new Promise(() => {}), cancel: async () => {} }) },
  });
  await assert.rejects(fetchList(source, "", fetchImpl, {}, { timeoutMs: 5 }), /example: no answer within/);
});
