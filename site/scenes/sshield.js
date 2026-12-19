// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// SShield's scene (sshield.svg): the page's own parts arrive; an ad and two
// trackers rush in one at a time and a shield on the page's edge stops each;
// then SShield's button takes its check. Done at 3.92 s.
Motion.add("sshield", () => {
  const init = {};
  const tl = [];
  // The page's own parts arrive in place: the site's arrive motion.
  ["hero", "text", "cardA", "cardB"].forEach((name, i) => {
    init[name] = { o: 0, y: 24 };
    tl.push([name, 150 + i * 80, 500, "out", { o: 1, y: 0 }]);
  });
  // Something from outside rushes in; the shield rises on the page's edge
  // just before it lands, takes the hit and gives a little; the thing
  // squashes, falls back and dims. A tracker looks at the page on the way
  // in, and away once stopped.
  function attempt(name, shield, at, start, contact, pupil) {
    const hit = at + 440;
    init[name] = { x: start };
    init[shield] = { o: 0, s: 0.5 };
    tl.push(
      [name, at, 440, "in", { x: contact }],
      [name, hit, 70, "out", { sx: 0.86, sy: 1.08 }],
      [name, hit + 70, 320, "settle", { sx: 1, sy: 1 }],
      [name, hit + 20, 600, "out", { x: 0 }],
      [name, hit + 160, 420, "standard", { o: 0.4 }],
      [shield, hit - 120, 240, "settle", { o: 1, s: 1 }],
      [shield, hit, 70, "out", { x: 8 / 6 }],
      [shield, hit + 70, 300, "settle", { x: 0 }],
    );
    if (pupil) tl.push([pupil, at, 300, "out", { x: 2.2 }], [pupil, hit + 260, 360, "standard", { x: -1.6, y: 1.6 }]);
  }
  attempt("ad", "sh1", 1200, -346, 106);
  attempt("eye1", "sh2", 1900, -306, 144, "pupil1");
  attempt("eye2", "sh3", 2600, -306, 144, "pupil2");
  // SShield did it: its button in the address field takes its check.
  init.shieldTint = { o: 0 };
  init.shieldOn = { o: 0 };
  init.check = { d: 0 };
  tl.push(["shieldTint", 3500, 150, "standard", { o: 1 }], ["shieldOn", 3500, 150, "standard", { o: 1 }], ["check", 3560, 360, "out", { d: 1 }]);
  return { init, tl };
});
