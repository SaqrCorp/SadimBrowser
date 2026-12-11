#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# The owner's one-time release setup in one command (docs/RELEASING.md "Owner
# steps", docs/RELEASING-UPDATES.md sections 3 and 4, docs/SHIELD.md section
# 11). Run it from a clone of this repository (a GitHub Codespace on it works),
# signed in to gh as a repository and organisation admin. It needs bash, git,
# gh, curl, jq, Node 22 or later and OpenSSL 3.
#
# Usage: scripts/setup-release.sh [--safebrowsing <key-file>] [<key-directory>]
#
# It asks for one thing: a Cloudflare API token for the account that runs the
# Workers (docs/SHIELD.md section 11 lists its permissions). Then it does, in
# order, and stops at the first failure:
#   1. Actions settings: workflows may open pull requests (organisation and
#      repository), and pull requests from outside collaborators wait for
#      approval before their workflows run.
#   2. Creates the `release` environment (you as required reviewer, `main`
#      only) and the `shield` environment (`main` only, no reviewer: it
#      publishes on a schedule). Both come before any secret, so no key is
#      ever unprotected.
#   3. SShield: makes its Ed25519 signing key, finds or creates the report
#      form's Turnstile widget, makes the crawler's bearer token, and puts
#      them with the Cloudflare token into the `shield` environment; sets the
#      variables that turn publishing and the crawler on.
#   4. Makes both MAR key pairs with scripts/make-mar-keys.sh, puts the primary
#      private key in the `release` environment secret SADIM_MAR_KEY_PRIMARY
#      and sets the variable SADIM_RELEASE_ENV_PROTECTED.
#   5. With --safebrowsing, sets the SADIM_SAFEBROWSING_KEY repository secret
#      (optional: SShield's own list passes the release gate without it).
#   6. Opens one pull request with the public halves: the two MAR
#      certificates in updates/certs/ and SShield's key in PINNED_KEYS.
#   7. Deploys the crawler Worker (Deploy SShield crawler).
# The private keys stay in <key-directory> (default ~/sadim-keys) apart from
# the copies in the environment secrets. Afterwards copy that directory to two
# encrypted places kept apart, then delete it from this computer.
set -euo pipefail

repo="SaqrCorp/SadimBrowser"
org="SaqrCorp"
crawler_host="sadim-shield-crawler.sqr.workers.dev"
cf_api="https://api.cloudflare.com/client/v4"
sb_file=""
keys="$HOME/sadim-keys"
while [ $# -gt 0 ]; do
  case "$1" in
    --safebrowsing) sb_file="${2:?--safebrowsing needs a file}"; shift 2 ;;
    -h|--help) sed -n '7,37p' "$0"; exit 0 ;;
    *) keys="$1"; shift ;;
  esac
done

step() { printf '\n== %s\n' "$*"; }
die() { echo "error: $*" >&2; exit 1; }

# A Cloudflare API call with the token; prints the JSON body, dies on failure.
cf() {
  local method="$1" path="$2" out
  local args=(-sS -X "$method" "$cf_api$path" -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json")
  [ -z "${3:-}" ] || args+=(--data "$3")
  out="$(curl "${args[@]}")" || die "Cloudflare $method $path: no answer"
  [ "$(jq -r .success <<<"$out")" = true ] ||
    die "Cloudflare $method $path: $(jq -c '.errors' <<<"$out")"
  printf '%s' "$out"
}

# Environment with `main` as its only deployment branch.
main_only() {
  local env="$1"
  shift
  gh api -X PUT "repos/$repo/environments/$env" "$@" \
    -F "deployment_branch_policy[protected_branches]=false" \
    -F "deployment_branch_policy[custom_branch_policies]=true" >/dev/null
  if ! gh api "repos/$repo/environments/$env/deployment-branch-policies" \
    --jq '.branch_policies[] | select(.type == "branch") | .name' | grep -qx 'main'; then
    gh api -X POST "repos/$repo/environments/$env/deployment-branch-policies" \
      -f name=main -f type=branch >/dev/null
  fi
}

step "Checking tools and access"
cd "$(git rev-parse --show-toplevel)"
for tool in gh curl jq node; do
  command -v "$tool" >/dev/null || die "$tool is not installed"
done
openssl version | grep -q '^OpenSSL 3' || die "OpenSSL 3 is needed; found: $(openssl version)"
[ -z "$(git status --porcelain)" ] || die "this clone has uncommitted changes; commit or stash them first"
[ -z "$sb_file" ] || [ -s "$sb_file" ] || die "$sb_file is empty or missing"
mkdir -p "$keys"
[ -z "$(ls -A "$keys")" ] || die "$keys is not empty; refusing to overwrite keys"
login="$(gh api user --jq .login)"
user_id="$(gh api user --jq .id)"
[ "$(gh api "repos/$repo" --jq .permissions.admin)" = "true" ] ||
  die "$login is not an admin of $repo (in a Codespace: unset GITHUB_TOKEN, then gh auth login -s admin:org)"
echo "Signed in as $login, admin of $repo."

read -rsp "Paste the Cloudflare API token (input is hidden), then Enter: " CF_TOKEN
echo
[ -n "$CF_TOKEN" ] || die "no Cloudflare token given"
cf GET /user/tokens/verify >/dev/null
accounts="$(cf GET /accounts)"
if [ "$(jq '.result | length' <<<"$accounts")" = 1 ]; then
  cf_account="$(jq -r '.result[0].id' <<<"$accounts")"
else
  cf_account="$(jq -r '[.result[] | select(.name == "kimo")][0].id // empty' <<<"$accounts")"
fi
[ -n "$cf_account" ] || die "the token reaches several Cloudflare accounts and none is named kimo; limit it to one"
echo "Cloudflare token works; account $(jq -r --arg id "$cf_account" '.result[] | select(.id == $id) | .name' <<<"$accounts")."

step "1. Actions settings"
for scope in "orgs/$org" "repos/$repo"; do
  current="$(gh api "$scope/actions/permissions/workflow" --jq .default_workflow_permissions)"
  gh api -X PUT "$scope/actions/permissions/workflow" \
    -f default_workflow_permissions="$current" -F can_approve_pull_request_reviews=true >/dev/null
  echo "$scope: workflows may open pull requests (default token stays $current)."
done
gh api -X PUT "repos/$repo/actions/permissions/fork-pr-contributor-approval" \
  -f approval_policy=all_external_contributors >/dev/null
echo "Pull requests from outside collaborators wait for your approval before their workflows run."

step "2. The release and shield environments"
main_only release -F "reviewers[][type]=User" -F "reviewers[][id]=$user_id"
reviewers="$(gh api "repos/$repo/environments/release" \
  --jq '[.protection_rules[] | select(.type == "required_reviewers") | .reviewers[].reviewer.login] | join(",")')"
[ "$reviewers" = "$login" ] || die "the release environment's reviewers are '$reviewers', expected $login; no secret was set"
echo "release: required reviewer $login, branch main only."
main_only shield
echo "shield: branch main only."

step "3. SShield"
shield_pub="$(node shield/tools/sign.mjs keygen "$keys/shield_signing.key.pem")"
[ "$(printf '%s' "$shield_pub" | base64 -d | wc -c)" = 32 ] || die "sign.mjs keygen printed no Ed25519 public key"
echo "Signing key made; public key $shield_pub"
gh secret set SADIM_SHIELD_SIGNING_KEY --env shield --repo "$repo" < "$keys/shield_signing.key.pem"
printf '%s' "$CF_TOKEN" | gh secret set CLOUDFLARE_API_TOKEN --env shield --repo "$repo"
gh variable set CLOUDFLARE_ACCOUNT_ID --env shield --repo "$repo" --body "$cf_account"

widgets="$(cf GET "/accounts/$cf_account/challenges/widgets?per_page=50")"
sitekey="$(jq -r --arg h "$crawler_host" '[.result[] | select(.domains | index($h))][0].sitekey // empty' <<<"$widgets")"
if [ -z "$sitekey" ]; then
  widget="$(cf POST "/accounts/$cf_account/challenges/widgets" \
    "$(jq -nc --arg h "$crawler_host" '{name: "SShield report form", domains: [$h], mode: "managed"}')")"
  echo "Turnstile widget created for $crawler_host."
else
  widget="$(cf GET "/accounts/$cf_account/challenges/widgets/$sitekey")"
  echo "Turnstile widget for $crawler_host found."
fi
jq -r .result.secret <<<"$widget" | gh secret set TURNSTILE_SECRET_KEY --env shield --repo "$repo"
gh variable set SHIELD_TURNSTILE_SITE_KEY --repo "$repo" --body "$(jq -r .result.sitekey <<<"$widget")"

openssl rand -hex 32 | tr -d '\n' | gh secret set SHIELD_CRAWLER_TOKEN --env shield --repo "$repo"
gh variable set SHIELD_CRAWLER_ENABLED --repo "$repo" --body true
gh variable set SHIELD_PUBLISH_ENABLED --repo "$repo" --body true
echo "shield: signing key, Cloudflare token, Turnstile secret and crawler token set; publishing and the crawler on."

step "4. MAR keys"
scripts/make-mar-keys.sh "$keys/mar"
gh secret set SADIM_MAR_KEY_PRIMARY --env release --repo "$repo" < "$keys/mar/release_primary.key.pem"
gh variable set SADIM_RELEASE_ENV_PROTECTED --repo "$repo" --body true
echo "SADIM_MAR_KEY_PRIMARY set; signing in release.yml is on."

if [ -n "$sb_file" ]; then
  step "5. Safe Browsing key"
  gh secret set SADIM_SAFEBROWSING_KEY --repo "$repo" < "$sb_file"
  echo "SADIM_SAFEBROWSING_KEY set."
else
  step "5. Safe Browsing key: skipped (optional; SShield's list passes the release gate)"
fi

step "6. Public keys pull request"
git fetch -q origin
branch="$login/release-keys"
git switch -q -c "$branch" origin/main
cp "$keys/mar/release_primary.der" "$keys/mar/release_secondary.der" updates/certs/
rules=components/sadimshield/SadimShieldRules.sys.mjs
sed -i "s|^export const PINNED_KEYS = Object.freeze(\[\]);|export const PINNED_KEYS = Object.freeze([\"$shield_pub\"]);|" "$rules"
grep -qF "PINNED_KEYS = Object.freeze([\"$shield_pub\"]);" "$rules" || die "could not pin the key in $rules"
git add updates/certs/release_primary.der updates/certs/release_secondary.der "$rules"
git commit -q -m "Pin Sadim's release keys: MAR certificates and SShield's signing key"
git push -q -u origin "$branch"
pr="$(gh pr create --repo "$repo" --base main --head "$branch" \
  --title "Pin Sadim's release keys" \
  --body "Made by scripts/setup-release.sh. Replaces the placeholder MAR certificates in updates/certs/ and pins SShield's signing key \`$shield_pub\` in PINNED_KEYS. Compare the fingerprints the Update tools check prints with the ones the script printed. Once merged, Publish SShield bundle can sign a list the browser and the release gate accept.")"
echo "$pr"

step "7. Crawler deploy"
gh workflow run shield-crawler-deploy.yml --repo "$repo" --ref main
echo "Deploy SShield crawler started: https://github.com/$repo/actions/workflows/shield-crawler-deploy.yml"

cat <<EOF

Done. Three things only you can do now:
  1. Merge $pr once its checks pass. Then run Actions, Publish SShield bundle,
     on main (it also runs every 6 hours by itself).
  2. Copy $keys to two encrypted places kept apart (in a Codespace: right-click
     the folder, Download), then delete it here. Losing both copies of the MAR
     keys strands every install.
  3. Delete the Codespace if you used one.
EOF
