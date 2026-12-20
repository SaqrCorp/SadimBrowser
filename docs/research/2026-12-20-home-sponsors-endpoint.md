# The home page's Worker request, and what a sponsors dashboard still needs

2026-12-20. The question was whether the new tab's existing Worker request is already the shape a
dashboard-driven sponsors strip needs, so that the sponsors work is an extension rather than a new
service. It is not, and this note records exactly which half is there and which is missing.

## What exists

The new tab makes one request for its daily content, and it is a good citizen:

- **Address.** `sadim.home.here.endpoint` is `https://search.nourengine.workers.dev/api/v1/here`
  (`settings/prefs.js`), a GET that takes the city the user picked, or none.
- **Nothing identifying.** `credentials: "omit"` and `referrerPolicy: "no-referrer"` in
  `SadimHomeFeed.sys.mjs`'s `fetch()`; no cookies are sent or kept, no geolocation is asked for, and
  no other service is asked where the reader is. The Worker sees the connection's address, as any
  server sees the address of the client that connects to it, and keeps nothing.
- **Bounded.** 15 s deadline (`FETCH_TIMEOUT_MS`), 4 MB ceiling (`FETCH_MAX_BYTES`), https only,
  redirects followed only while they stay on https.
- **Cacheable.** The answer is kept in the profile for 30 minutes (`HERE_CACHE_MS`,
  `sadim.home.here.cache`), so opening new tabs sends nothing until it goes stale.
- **Off where it should be.** Nothing is fetched for a block that is off, and nothing at all in a
  private or Tor window.

## What is missing

- **No signature.** Nothing in the client verifies who produced the payload. `parseHere` and
  `parsePotd` check its shape, not its authorship. A signed payload needs a public key in the build,
  a verification step before anything is parsed into the page, and a defined answer when the
  signature does not check out: show nothing, log one line, and leave the static page in place.
- **No dashboard.** Nothing publishes a sponsors list. Today's one sponsored shortcut is Firefox's
  own, fed by `sponsored/SadimSponsored.sys.mjs` from a local list, and it is off
  (`browser.newtabpage.activity-showSponsoredTopSites` false) until a list exists.

## What that means for the item

The sponsors strip is two pieces of work, not one extension:

1. **Server side.** A dashboard that publishes the payload, and the key that signs it. That is a
   SaqrCorp service decision: which repository hosts it, who may publish, and how the public key
   reaches the build.
2. **Client side.** Verification before parsing, the same cache rules as the weather, a strip that
   renders nothing when the payload is absent, stale, unsigned or badly signed, and a comment in the
   code saying in those words that it must fail silently to the static page, that it must be
   cacheable, and that it must carry nothing identifying.

The client half can be built and tested without the service: the payload's shape, the verification
step and the fallback are all local, and a test can feed it a good payload, a tampered one and no
payload at all. The service half needs a decision first, and it is not mine to make.
