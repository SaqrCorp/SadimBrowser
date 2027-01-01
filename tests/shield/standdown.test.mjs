/* Standing down for another blocker: the predicate, without a browser. */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  COMPETING_ADDONS,
  detectStandDown,
  standDownReason,
} from "../../components/sadimshield/SadimShieldStandDown.sys.mjs";

const UBO = "uBlock0@raymondhill.net";

test("an active uBlock Origin stands SShield down", () => {
  const reason = standDownReason([{ id: UBO, active: true }]);
  assert.equal(reason?.id, UBO);
  assert.equal(reason?.name, "uBlock Origin");
});

test("an installed but disabled blocker does not", () => {
  assert.equal(standDownReason([{ id: UBO, active: false }]), null);
});

test("no competing add-on means no stand-down", () => {
  assert.equal(standDownReason([]), null);
  assert.equal(standDownReason(null), null);
});

test("the reader can keep SShield on anyway", () => {
  assert.equal(standDownReason([{ id: UBO, active: true }], { allowed: false }), null);
});

test("SShield that is already off has nothing to stand down for", () => {
  assert.equal(standDownReason([{ id: UBO, active: true }], { enabled: false }), null);
});

test("every listed id is an add-on id, never a display name", () => {
  for (const { id, name } of COMPETING_ADDONS) {
    assert.match(id, /^[^ ]+$/, `${name} has a space in its id`);
    assert.ok(id !== name, `${name} uses its display name as an id`);
  }
});

test("detectStandDown reads AddonManager and ignores what it cannot read", async () => {
  const manager = {
    async getAddonByID(id) {
      if (id === UBO) {
        return { id, isActive: true, userDisabled: false };
      }
      if (id === "AdGuard@adguard.com") {
        throw new Error("lookup failed");
      }
      return null;
    },
  };
  const reason = await detectStandDown(manager);
  assert.equal(reason?.id, UBO);
});

test("a disabled add-on reported as installed is not active", async () => {
  const manager = {
    async getAddonByID(id) {
      return id === UBO ? { id, isActive: false, userDisabled: true } : null;
    },
  };
  assert.equal(await detectStandDown(manager), null);
});

test("no manager, or one without lookups, stands down for nothing", async () => {
  assert.equal(await detectStandDown(null), null);
  assert.equal(await detectStandDown({}), null);
});
