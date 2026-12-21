# The first dev channel, and the first release

For the two runs that give Sadim a test build that updates itself (row ط1) and a next version that is a
release rather than a beta (row ط2). Written 2026-12-21 to be followed by someone who has the repository
admin rights and the signing key, without asking a question. The design is `docs/RELEASING-UPDATES.md`;
this is only the order of the steps and what to look at after each one.

Nothing in the repository has to change for either run. What is missing is three settings that live in
GitHub, not in the tree, and they are listed first because a run started without them builds a browser
and publishes nothing that can update.

## 0. What was already proven, without the real key

The signing path was run end to end in a scratch copy on 2026-12-21 with a throwaway 4096-bit RSA key and
a throwaway certificate in place of `updates/certs/release_primary.der`. The real certificate and the real
key were not used and the repository was not touched.

| Step | Result |
| --- | --- |
| `scripts/sign-mar.sh sign` with the throwaway key on a MAR carrying the channel `sadim-dev` | signed, then verified: `Signed: signed.mar with the key for release_primary.der` |
| `scripts/sign-mar.sh verify` against that certificate | `Verified: signed.mar against release_primary.der` |
| The same MAR against the real `release_primary.der` | refused: `does not verify against /tmp/real_primary.der` |
| A 2048-bit key | refused: `the signing key must be 4096-bit RSA (got: 2048)` |
| A 4096-bit key that is not the certificate's | refused: `the signing key matches neither updates/certs/release_primary.der nor release_secondary.der` |
| `scripts/make-update-xml.py write` on the real b3 Linux MAR | the XML's `hashValue` and `size` match the entry already in `updates/channels.json` for b3 |

So the workflow's signing and update-file steps are known to work before the real key exists. What has
never run is the GitHub side of them: the environment, the variable, the secret, and the two dispatches.

## 1. The three settings outside the repository

Do them in this order. The first two are admin-only; the third needs the key itself.

1. **The protected environment.** GitHub, the repository, Settings, Environments, "New environment",
   name it `release`. In it: "Required reviewers" and add the owner's account; "Deployment branches and
   tags", "Selected branches and tags", add `main`. This is what keeps the key out of reach of any other
   workflow: `.github/workflows/release.yml` gives the sign job `environment: release`.
2. **The variable that lets the sign job run at all.** Settings, Secrets and variables, Actions, the
   **Variables** tab, "New repository variable": name `SADIM_RELEASE_ENV_PROTECTED`, value `true`. Until
   this exists the sign job is skipped by its own `if:` (`release.yml`, the `sign` job), the build still
   runs, and the release it makes has no signed MAR and no update file. This is the step that would look
   like a successful run and behave like a dead channel.
3. **The key.** Settings, Environments, `release`, "Environment secrets", "Add secret": name
   `SADIM_MAR_KEY_PRIMARY`, value the PEM private key, pasted whole including the BEGIN and END lines.
   The same key for `SADIM_MAR_KEY_SECONDARY` only when rotating, which is `docs/RELEASING-UPDATES.md`
   section 3. The key must be 4096-bit RSA and its public key must be the one in
   `updates/certs/release_primary.der`; a key that is not is refused at signing time with the message in
   section 0, not silently.

Check the key against the certificate before pasting it anywhere, on your own machine:

```sh
openssl pkey -in the-key.pem -pubout | diff - \
  <(openssl x509 -inform DER -in updates/certs/release_primary.der -noout -pubkey) && echo "the key is the certificate's"
```

## 2. Run one: the dev channel (row ط1)

Actions, Release, "Run workflow", branch `main`, channel `dev`, Run. Nothing else to fill in: the channel
is the workflow's only input, and its default is `beta`, so change it.

`scripts/sadim-version.py` names the build from `version.txt`. On today's tags a dev build is
`153.9.0.1a1`, tag `v153.9.0.1a1`, MAR channel id `sadim-dev`, and it replaces the rolling `dev`
prerelease and its update files in one go, with no draft in between.

What to see when it worked, in this order:

- The run's jobs: `Plan`, `Windows`, `Linux`, `Sign and stage` ran; `partials` is skipped for dev.
- The `dev` prerelease on the Releases page holds the Linux `tar.xz`, the Windows `zip` and installer, a
  complete MAR per platform, `SHA256SUMS`, and `channels.json`.
- The `updates` prerelease holds `dev-WINNT_x86_64-msvc-x64.xml` and `dev-Linux_x86_64-gcc3.xml`, each
  with one `<patch type="complete">` whose `URL` is the MAR on the `dev` release, whose `hashValue` is that
  MAR's sha512 and whose `size` is its byte count.
- The MAR's channel id is the channel it was signed for:
  `python3 -c 'import sys; from mardor.cli import main; sys.exit(main(sys.argv[1:]))' -T <mar>` prints
  `MAR channel name: sadim-dev`.
- The signature verifies against the committed certificate:
  `scripts/sign-mar.sh verify <mar>` prints `Verified: <mar> against release_primary.der`.
- On the install itself: Help, About shows the version, and the update check finds the same version and
  offers nothing new (it is the version you are on). The next dev build is the first one it will take.

If it did not work, the run says which of the three settings is missing:

| What you see | What it means |
| --- | --- |
| `Sign and stage` is skipped | `SADIM_RELEASE_ENV_PROTECTED` is not `true` |
| `Sign and stage` logs `Signing skipped ... The SADIM_MAR_KEY_PRIMARY secret is not set` and stops | the environment secret is missing |
| `error: the signing key matches neither updates/certs/release_primary.der nor release_secondary.der` | the key in the secret is not the certificate's |
| `error: the signing key must be 4096-bit RSA` | the key is the wrong size |
| `error: <mar> does not verify against updates/certs/release_primary.der` | the build was made with a different certificate than the one committed |
| the run is green but the `updates` release still has no `dev-*.xml` | the sign job did not run, so nothing wrote them; the channel offers nothing and no install will update |

## 3. Run two: the release (row ط2)

The same workflow, channel `release`. On today's tags that is version `153.9.0.1`, display name `1.0esr`
(`release-names.json`), tag `v153.9.0.1`, MAR channel id `sadim-release`, and it makes a **draft** release;
a release run is refused if the tag already exists.

What to see:

- A draft `v153.9.0.1` with both platforms' files, the signed MARs, and `release/channels.json` beside
  them. Its `release` and `beta` entries name this build.
- Nothing is on the `release` update file yet, on purpose. The owner publishes the draft, then merges
  `release/channels.json` into `updates/channels.json` in a pull request. That merge runs
  `publish-updates.yml`, which writes `release-*.xml` and `beta-*.xml` and puts them on the `updates`
  release. From that moment beta installs move on to the release, and release installs start updating.
- The release's MAR channel id is `sadim-release`, and it verifies against the committed certificate the
  same way as in section 2.

Stop a channel at any time without a new build: Actions, "Publish update files", Run workflow, with the
channel to halt. Its update files are emptied and every install on it stops hearing about updates.

## 4. The thing that surprises people

**A dev build only ever updates from dev.** The channel id is inside the signed MAR (`sadim-dev`,
`sadim-beta`, `sadim-release`) and the updater refuses a MAR from another channel. A beta install cannot
be moved onto dev, and a dev install is never offered the beta or release files. So the first dev install
is a fresh download from the `dev` release; after that it updates itself in place, and the only way back
to beta or release is a fresh install of that build.
