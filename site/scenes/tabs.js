// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The tabs scene (tabs.svg): the pointer picks the sidebar, the tabs fly
// into it, the strip folds away and the address bar rises; then the pointer
// picks the second space and its tabs replace the first space's. Done at
// 3.8 s.
Motion.add("tabs", () => {
  const init = {};
  const tl = [];
  const press = (at) => tl.push(["pointer", at, 90, "out", { s: 0.86 }], ["pointer", at + 90, 200, "settle", { s: 1 }]);
  // The pointer comes in and picks the sidebar; the knob answers as a
  // control does, in 150 ms.
  init.pointer = { x: 760, y: 610, o: 0 };
  init.topOff = { o: 0 };
  init.sideOn = { o: 0 };
  tl.push(["pointer", 200, 200, "standard", { o: 1 }], ["pointer", 300, 760, "standard", { x: 616, y: 118 }]);
  press(1080);
  tl.push(
    ["knob", 1110, 150, "standard", { x: 104 }],
    ["topOn", 1110, 150, "standard", { o: 0 }],
    ["topOff", 1110, 150, "standard", { o: 1 }],
    ["sideOff", 1110, 150, "standard", { o: 0 }],
    ["sideOn", 1110, 150, "standard", { o: 1 }],
  );

  // The tabs fly into the sidebar one after another: x leads and y follows,
  // so they gather toward the strip's start, pass under the toolbar and
  // come out in the sidebar. It opens as they set off; the toolbar rises
  // over the strip once they have passed under it and the page makes room.
  const start = 1260;
  [[0, 100], [-208, 160], [-416, 220], [-624, 280]].forEach(([x, y], i) => {
    tl.push(["t" + i, start + i * 90, 520, "standard", { x }], ["t" + i, start + i * 90 + 140, 520, "settle", { y }]);
  });
  init.t0sel = { o: 0 };
  tl.push(
    ["t0deck", start, 200, "standard", { o: 0 }],
    ["t0sel", start + 360, 240, "standard", { o: 1 }],
    ["page", start, 480, "standard", { sx: 688 / 920 }],
    ["content", start, 480, "standard", { x: 116 }],
    ["bar", start + 420, 420, "standard", { y: -80 }],
    ["page", start + 420, 420, "standard", { sy: 600 / 520 }],
    ["content", start + 420, 420, "standard", { y: -80 }],
  );

  // The spaces arrive at the sidebar's foot. The pointer picks the second;
  // the disc moves to it in 150 ms and takes the space's colour, and the
  // sidebar swipes from the first space's tabs to the second's.
  init.spaces = { o: 0, y: 24 };
  init.pickS = { o: 0 };
  init.s1off = { o: 0 };
  init.s2on = { o: 0 };
  tl.push(["spaces", 1980, 500, "out", { o: 1, y: 0 }], ["pointer", 2160, 700, "standard", { x: 226, y: 836 }]);
  press(2880);
  const swap = 2910;
  tl.push(
    ["pickV", swap, 150, "standard", { x: 72, o: 0 }],
    ["pickS", swap, 150, "standard", { x: 72, o: 1 }],
    ["s1on", swap, 150, "standard", { o: 0 }],
    ["s1off", swap, 150, "standard", { o: 1 }],
    ["s2off", swap, 150, "standard", { o: 0 }],
    ["s2on", swap, 150, "standard", { o: 1 }],
  );
  [0, -208, -416, -624].forEach((x, i) => tl.push(["t" + i, swap + 60 + i * 30, 420, "standard", { x: x - 232 }]));
  ["u0", "u1", "u2"].forEach((name, i) => {
    init[name] = { x: 232 };
    tl.push([name, swap + 60 + i * 30, 420, "standard", { x: 0 }]);
  });
  tl.push(["pointer", 3500, 300, "standard", { o: 0, x: 250, y: 860 }]);
  return { init, tl };
});
