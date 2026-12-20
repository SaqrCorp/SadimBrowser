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

1. **A service that publishes and signs the document.** Two facts narrow it, and neither is a design question:
   - **The key is not a repository question.** The private half is generated once and held as a secret on whichever
     Worker publishes the document (a `wrangler secret`), and it never appears in any tree, public or private. The
     public half ships in the build, which is safe because a public key is public by definition. The only step that
     needs a person is running the command that sets the secret, the same shape as setting a count token.
   - **The repository question has one consequence to weigh.** `SaqrCorp/SadimBrowser` is public, and its `worker/`
     directory is public today. A dashboard that holds campaign data, pricing or a rotation schedule should not be
     public. So there are two honest options: the dashboard lives in a private repository, or it lives in the public
     one and carries nothing that would embarrass SaqrCorp if a competitor read it. That tradeoff is the one question
     worth putting to the owner.
2. **A client that draws nothing it has not verified.** Built and tested on dev2 (`homepage/lib/SadimHomeSponsors.mjs`
   and `homepage/tests/sponsors.test.mjs`): the signature is ECDSA P-256 over SHA-256 of the document's exact bytes,
   the public key ships as a JWK, a document that is missing, stale, badly shaped or badly signed draws nothing at
   all, only `https` campaigns are read, only live ones are drawn, and at most three. The fetch keeps the weather's
   rules: https only, credentials omitted, no referrer, a deadline, a size ceiling, a profile cache, and nothing in a
   private or Tor window.

The page's strip itself, and the fetch that feeds it, are the remaining client work; the verification, the shape and
the fallback are in place and tested.
