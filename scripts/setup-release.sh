#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# The owner's one-time release setup in one command (docs/RELEASING-UPDATES.md
# sections 3 and 4, docs/RELEASING.md "Owner steps"). Run it on your own
# computer from a clone of this repository, signed in to gh as a repository
# and organisation admin. It needs bash, git, gh and OpenSSL 3 (Git Bash on
# Windows has all but gh).
#
# Usage: scripts/setup-release.sh [--safebrowsing <key-file>] [<key-directory>]
#
# It does, in order, and stops at the first failure:
#   1. Actions settings: workflows may open pull requests (organisation and
#      repository), and pull requests from outside collaborators wait for
#      approval before their workflows run.
#   2. Creates the `release` environment: you as required reviewer, the `main`
#      branch only (release.yml runs by hand on main). This comes before any secret, so the key is never unprotected.
#   3. Makes both MAR key pairs with scripts/make-mar-keys.sh in
#      <key-directory> (default ~/sadim-mar-keys).
#   4. Puts the primary private key in the `release` environment secret
#      SADIM_MAR_KEY_PRIMARY and sets the variable SADIM_RELEASE_ENV_PROTECTED.
#   5. With --safebrowsing, sets the SADIM_SAFEBROWSING_KEY repository secret.
#   6. Commits the two public certificates to a new branch and opens a pull
#      request that replaces the placeholders in updates/certs/.
# The private keys never leave <key-directory> except the primary, into the
# environment secret. Afterwards copy that directory to two encrypted USB
# drives kept apart, then delete it from this computer.
set -euo pipefail

repo="SaqrCorp/SadimBrowser"
org="SaqrCorp"
sb_file=""
keys="$HOME/sadim-mar-keys"
while [ $# -gt 0 ]; do
  case "$1" in
    --safebrowsing) sb_file="${2:?--safebrowsing needs a file}"; shift 2 ;;
    -h|--help) sed -n '7,29p' "$0"; exit 0 ;;
    *) keys="$1"; shift ;;
  esac
done

step() { printf '\n== %s\n' "$*"; }
die() { echo "error: $*" >&2; exit 1; }

step "Checking tools and access"
cd "$(git rev-parse --show-toplevel)"
command -v gh >/dev/null || die "gh is not installed: https://cli.github.com/"
openssl version | grep -q '^OpenSSL 3' || die "OpenSSL 3 is needed; found: $(openssl version)"
[ -z "$(git status --porcelain)" ] || die "this clone has uncommitted changes; commit or stash them first"
[ -z "$sb_file" ] || [ -s "$sb_file" ] || die "$sb_file is empty or missing"
login="$(gh api user --jq .login)"
user_id="$(gh api user --jq .id)"
[ "$(gh api "repos/$repo" --jq .permissions.admin)" = "true" ] || die "$login is not an admin of $repo"
echo "Signed in as $login, admin of $repo."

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

step "2. The release environment"
gh api -X PUT "repos/$repo/environments/release" \
  -F "reviewers[][type]=User" -F "reviewers[][id]=$user_id" \
  -F "deployment_branch_policy[protected_branches]=false" \
  -F "deployment_branch_policy[custom_branch_policies]=true" >/dev/null
if ! gh api "repos/$repo/environments/release/deployment-branch-policies" \
  --jq '.branch_policies[] | select(.type == "branch") | .name' | grep -qx 'main'; then
  gh api -X POST "repos/$repo/environments/release/deployment-branch-policies" \
    -f name=main -f type=branch >/dev/null
fi
reviewers="$(gh api "repos/$repo/environments/release" \
  --jq '[.protection_rules[] | select(.type == "required_reviewers") | .reviewers[].reviewer.login] | join(",")')"
[ "$reviewers" = "$login" ] || die "the release environment's reviewers are '$reviewers', expected $login; no secret was set"
echo "release: required reviewer $login, branch main only."

step "3. MAR keys"
scripts/make-mar-keys.sh "$keys"

step "4. Primary key into the release environment"
gh secret set SADIM_MAR_KEY_PRIMARY --env release --repo "$repo" < "$keys/release_primary.key.pem"
gh variable set SADIM_RELEASE_ENV_PROTECTED --repo "$repo" --body true
echo "SADIM_MAR_KEY_PRIMARY set; signing in release.yml is on."

if [ -n "$sb_file" ]; then
  step "5. Safe Browsing key"
  gh secret set SADIM_SAFEBROWSING_KEY --repo "$repo" < "$sb_file"
  echo "SADIM_SAFEBROWSING_KEY set."
else
  step "5. Safe Browsing key: skipped (run again later with only --safebrowsing <file>, or use the gh command in docs/RELEASING-UPDATES.md)"
fi

step "6. Public certificates"
git fetch -q origin
base="main"
git cat-file -e origin/main:updates/certs/release_primary.der 2>/dev/null || base="iiGreenFOXYT/sadim-combined"
branch="$login/release-certs"
git switch -q -c "$branch" "origin/$base"
cp "$keys/release_primary.der" "$keys/release_secondary.der" updates/certs/
git add updates/certs/release_primary.der updates/certs/release_secondary.der
git commit -q -m "updates: replace the placeholder MAR certificates with Sadim's release keys"
git push -q -u origin "$branch"
gh pr create --repo "$repo" --base "$base" --head "$branch" \
  --title "updates: Sadim's release MAR certificates" \
  --body "Replaces the placeholder certificates in updates/certs/ with the public halves of the keys made by scripts/setup-release.sh. Compare the fingerprints the Update tools check prints with the ones the script printed."

cat <<EOF

Done. Two things only you can do now:
  1. Copy $keys to two encrypted USB drives kept in different places,
     then delete it from this computer. Losing both copies strands every install.
  2. Merge the certificates pull request above once its checks pass.
EOF
