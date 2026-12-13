# Paid features waitlist

`features.json` lists the features on the website's waitlist page (`/<lang>/waitlist/`): each feature's `id`, its
name in English and Arabic as an email names it, the `link` that email gives, and `open`.

When a feature ships, set its `open` to `true` in the same pull request. Once the merge deploys
(`.github/workflows/deploy-site.yml`), the Worker lists an "it is open" email for every confirmed address on that
feature's list, and Wasl sends them. Nobody writes to anyone by hand.

A new feature needs a row here, a row in `site/lib/copy.mjs` `waitlistFeatures` in both languages with the same `id`,
and nothing else: `worker/test/waitlist.test.js` and `site/tests/build.test.mjs` check that the lists match.

How it works, what is kept and for how long: `worker/src/waitlist.js`, `docs/DEPLOYMENT.md` (Paid features waitlist)
and `docs/PRIVACY.md`.
