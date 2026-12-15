// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// SShield's security baseline for Saqr Tech's own sites, checked daily by the
// watcher in SaqrCorp/SShield-Extended. Static assets get these from the
// /* block of site/dist/_headers (site/build.mjs, the same values; the site's
// tests compare them). An answer the Worker makes itself gets nothing from
// _headers, so src/index.js adds each one the answer does not set already:
// the 404 and leave pages keep their own policy and referrer rules.
export const BASELINE_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
  // For the plain text, JSON and redirects, which load nothing.
  "content-security-policy": "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

export function withBaseline(response) {
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(BASELINE_HEADERS)) {
    if (!out.headers.has(name)) out.headers.set(name, value);
  }
  return out;
}
