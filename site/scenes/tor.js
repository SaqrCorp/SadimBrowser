// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The Tor scene (tor.svg): three relays light up; the request leaves the
// window in three layers and hops relay to relay along the route, each
// relay peeling its own layer; the bare request reaches the site, whose
// badge shows the last relay. Done at 4.49 s.
Motion.add("tor", ({ ends }) => {
  // The route runs from the window's edge through the three relays to the
  // site's badge, one low arc a hop: where each hop ends, as a share of it.
  const at = ends("tor-route");
  const init = {};
  const tl = [];
  ["r1", "r2", "r3"].forEach((name, i) => {
    init[name] = { o: 0.3 };
    init[name + "sel"] = { o: 0, s: 0.6 };
    tl.push([name, 300 + i * 140, 300, "standard", { o: 1 }]);
  });
  init.parcel = { s: 0 };
  init.trail = { d: 0 };
  tl.push(["parcel", 900, 320, "settle", { s: 1 }]);
  // Four hops; at each relay one layer comes off and the relay keeps a
  // violet disc. At the site the core fades and the badge arrives.
  const hop = 600;
  for (let k = 1; k <= 4; k++) {
    const t = 1150 + (k - 1) * (hop + 180);
    const arrive = t + hop;
    tl.push(["parcel", t, hop, "standard", { a: at[k] }], ["trail", t, hop, "standard", { d: at[k] }]);
    if (k < 4) {
      tl.push(
        ["l" + k, arrive, 300, "out", { s: 1.5, o: 0 }],
        ["r" + k, arrive, 110, "out", { s: 1.08 }],
        ["r" + k, arrive + 110, 280, "settle", { s: 1 }],
        ["r" + k + "sel", arrive, 320, "settle", { o: 1, s: 1 }],
      );
    } else {
      init.seen = { o: 0, s: 0.4 };
      tl.push(["core", arrive, 200, "in", { s: 0.4, o: 0 }], ["seen", arrive + 60, 340, "settle", { o: 1, s: 1 }]);
    }
  }
  return { init, tl };
});
