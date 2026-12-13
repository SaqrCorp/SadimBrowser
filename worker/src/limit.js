// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Per-sender counting for the Worker's paths that write to D1 (the crash
// intake and the waitlist form). A sender is its connection's address cut to
// a bucket: the whole address for IPv4, the /64 network for IPv6, since one
// IPv6 host can use every address in its /64. The bucket is held only in this
// isolate's memory, or hashed before it reaches Workers' Rate Limiting
// binding, whose counts last a minute; it is never written to D1, KV or a log.

// The address of the request's connection, cut to its bucket; "" when
// Cloudflare sent none (local tests and `wrangler dev` without one).
export function senderBucket(request) {
  return bucket(request.headers.get("cf-connecting-ip") ?? "");
}

export function bucket(address) {
  const ip = String(address).trim().toLowerCase();
  if (!ip.includes(":")) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return mapped[1];
  // IPv6, possibly with "::" and an IPv4 tail: expand to eight groups, keep four.
  const [head, tail = ""] = ip.split("::", 2);
  const part = (s) => (s ? s.split(":") : []);
  const v4 = (groups) => {
    const last = groups[groups.length - 1] ?? "";
    if (!last.includes(".")) return groups;
    const b = last.split(".").map(Number);
    return [...groups.slice(0, -1), ((b[0] << 8) | b[1]).toString(16), ((b[2] << 8) | b[3]).toString(16)];
  };
  const left = part(head);
  const right = v4(part(tail));
  const all = ip.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : v4(left);
  return `${all.slice(0, 4).map((g) => (Number.parseInt(g, 16) || 0).toString(16)).join(":")}::/64`;
}

// A sliding window of `limit` events per `ms` for each key, in memory only.
// Cloudflare runs several isolates and replaces them, so a sender spread over
// many of them gets more; the daily caps in D1 bound the total either way.
export class MemoryWindow {
  #tries = new Map();
  constructor(limit, ms, maxTracked = 10_000) {
    this.limit = limit;
    this.ms = ms;
    this.maxTracked = maxTracked;
  }

  allow(key, now) {
    const recent = (this.#tries.get(key) ?? []).filter((t) => now - t < this.ms);
    if (recent.length >= this.limit) {
      this.#tries.set(key, recent);
      return false;
    }
    // A bound on the memory the counts take; past it they start over.
    if (!this.#tries.has(key) && this.#tries.size >= this.maxTracked) this.#tries.clear();
    this.#tries.set(key, [...recent, now]);
    return true;
  }

  clear() {
    this.#tries.clear();
  }
}

// The key Workers' Rate Limiting binding counts by: a hash of the bucket and
// the path's name, so the binding never holds an address.
export async function limiterKey(name, sender) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${name}|${sender}`));
  return [...new Uint8Array(digest).slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
