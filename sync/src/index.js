/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The Worker: one entry point, two answers. A client asks for a token, then
// stores records with it. Everything else is the storage server.

import { createHandler } from "./api.js";
import { createConnectDoneHandler, createConnectStartHandler } from "./connect.js";
import { createSaqrIdentity, keysFromJwks } from "./assertion.js";
import { Store } from "./store.js";
import { createRevokeHandler } from "./revoke.js";
import { createTokenHandler } from "./tokenserver.js";

/** Everything that decides who is asking, built once per request. */
function wiring(env, origin) {
  const secrets = JSON.parse(env.SYNC_SECRETS ?? "null") ?? { "1": env.SYNC_SHARED_SECRET };
  const activeKid = env.SYNC_ACTIVE_KID ?? "1";
  const keys = keysFromJwks(env.SAQR_ID_JWKS ?? "");
  const store = new Store(env.DB);

  const identity = createSaqrIdentity({
    keys,
    issuer: env.SAQR_ID_ISSUER ?? "https://id.saqrcorp.tech",
    audience: env.SYNC_AUDIENCE ?? "sync.saqrcorp.tech",
    isRevoked: (uid) => store.isRevoked(uid),
  });

  const connectStart = createConnectStartHandler({
    db: env.DB,
    issuer: env.SAQR_ID_ISSUER ?? "https://id.saqrcorp.tech",
  });

  const connectDone = createConnectDoneHandler({
    db: env.DB,
    secret: env.SYNC_CONNECT_SECRET,
    keys,
    issuer: env.SAQR_ID_ISSUER ?? "https://id.saqrcorp.tech",
    audience: env.SYNC_AUDIENCE ?? "sync.saqrcorp.tech",
  });

  return {
    secrets,
    activeKid,
    connectStart,
    connectDone,
    isRevoked: (uid) => store.isRevoked(uid),
    tokens: createTokenHandler({
      identify: identity,
      secrets,
      activeKid,
      node: env.SYNC_NODE ?? `${origin}/1.5`,
    }),
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { secrets, isRevoked, tokens, connectStart, connectDone } = wiring(env, url.origin);
    const storage = createHandler({ db: env.DB, secrets, isRevoked });

    if (url.pathname === "/1.0/sync/1.5" || url.pathname === "/1.0/sync/1.5/") {
      return tokens(request);
    }
    if (url.pathname === "/connect/start" || url.pathname === "/connect/start/") {
      return connectStart(request);
    }
    if (url.pathname === "/connect/done" || url.pathname === "/connect/done/") {
      return connectDone(request);
    }
    if (url.pathname === "/__revoke") {
      const revoke = createRevokeHandler({ db: env.DB, secret: env.SYNC_REVOKE_SECRET });
      return revoke(request);
    }
    return storage(request);
  },
};
