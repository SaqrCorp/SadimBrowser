{
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The home page's scenes (docs/design/MOTION-GRAPHICS.md; pages.mjs
// featureShow): each is inline SVG whose markup draws its last frame, plus a
// timeline in site/scenes/<name>.js, which site/build.mjs joins after this
// file in one block, so nothing here reaches the page's global scope.
//
// A moving part carries data-p="name", data-o="x y" for the point it scales
// and turns around (0 0 when absent), and data-path="id" to ride that path
// with "a", a share of its length. A tween is [part, at ms, duration ms,
// curve, {x, y, s, sx, sy, r, o, d, a}]: it starts from where the part is
// and ends on these values; "d" draws a stroke along its length. A timeline
// gets ends(id), where each hop of a path of quadratic curves ends as a share
// of its length.
//
// A scene starts on its first frame once script runs and plays once each
// time its figure's story starts (prefs.js marks it is-playing once 60% of
// it shows, and clears that once none of it shows). It rests on its last
// frame, within five seconds. Without script, with reduced motion and when
// the tab is hidden, the reader sees the last frame.

const Motion = (() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // A cubic Bezier curve solved for x by bisection.
  function bezier(x1, y1, x2, y2) {
    const at = (p1, p2, t) => 3 * t * (1 - t) * ((1 - t) * p1 + t * p2) + t * t * t;
    return (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 24; i++) {
        const t = (lo + hi) / 2;
        if (at(x1, x2, t) < x) lo = t;
        else hi = t;
      }
      return at(y1, y2, (lo + hi) / 2);
    };
  }

  // The site's two curves (site.css), one to leave on, and settle, which
  // lands 2.5% past its mark and comes back: in scenes only, never on a
  // control.
  const CURVES = {
    out: bezier(0.215, 0.61, 0.355, 1),
    standard: bezier(0.4, 0, 0.2, 1),
    in: bezier(0.4, 0, 1, 1),
    settle: bezier(0.2, 0.6, 0.35, 1.15),
    linear: (t) => t,
  };
  const REST = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, o: 1, d: 1, a: 0 };
  const clamp = (n) => Math.max(0, Math.min(1, n));
  const round = (n) => Math.round(n * 1000) / 1000;

  function ends(svg, id) {
    const n = svg.querySelector(`#${id}`).getAttribute("d").match(/-?[\d.]+/g).map(Number);
    const lengths = [];
    for (let i = 2; i < n.length; i += 4) {
      const [x0, y0, cx, cy, x1, y1] = n.slice(i - 2, i + 4);
      let length = 0;
      let px = x0;
      let py = y0;
      for (let k = 1; k <= 64; k++) {
        const t = k / 64;
        const u = 1 - t;
        const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
        const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
        length += Math.hypot(x - px, y - py);
        px = x;
        py = y;
      }
      lengths.push(length);
    }
    const total = lengths.reduce((a, b) => a + b, 0);
    let sum = 0;
    return [0, ...lengths.map((l, i) => (i === lengths.length - 1 ? 1 : (sum += l) / total))];
  }

  function draw(part, ms) {
    const st = { ...REST, ...part.init };
    for (const [, at, dur, curve, to] of part.tweens) {
      if (ms <= at) break;
      const e = CURVES[curve](dur > 0 ? Math.min(1, (ms - at) / dur) : 1);
      for (const k in to) st[k] += (to[k] - st[k]) * e;
    }
    let { ox: x, oy: y } = part;
    if (part.path) ({ x, y } = part.path.getPointAtLength(clamp(st.a) * part.total));
    const el = part.el;
    el.setAttribute("transform", `translate(${round(x + st.x)} ${round(y + st.y)})${st.r ? ` rotate(${round(st.r)})` : ""} scale(${round(st.s * st.sx)} ${round(st.s * st.sy)}) translate(${-part.ox} ${-part.oy})`);
    el.setAttribute("opacity", round(clamp(st.o)));
    if (part.length) {
      const d = clamp(st.d);
      el.setAttribute("stroke-dasharray", `${part.length} ${part.length}`);
      el.setAttribute("stroke-dashoffset", part.length * (1 - d));
      el.setAttribute("visibility", d < 0.001 ? "hidden" : "visible");
    }
  }

  function setup(svg, figure, timeline) {
    const { init = {}, tl } = timeline({ ends: (id) => ends(svg, id) });
    const parts = new Map();
    for (const el of svg.querySelectorAll("[data-p]")) {
      const [ox, oy] = (el.dataset.o ?? "0 0").split(" ").map(Number);
      const path = el.dataset.path && svg.querySelector(`#${el.dataset.path}`);
      parts.set(el.dataset.p, { el, ox, oy, path, total: path && path.getTotalLength(), init: init[el.dataset.p], tweens: [] });
    }
    let end = 0;
    for (const tween of tl) {
      parts.get(tween[0]).tweens.push(tween);
      end = Math.max(end, tween[1] + tween[2]);
    }
    for (const part of parts.values()) {
      part.tweens.sort((a, b) => a[1] - b[1]);
      if (part.init?.d !== undefined || part.tweens.some((tween) => "d" in tween[4])) part.length = part.el.getTotalLength();
    }

    let raf = 0;
    let on = false;
    const show = (ms) => {
      cancelAnimationFrame(raf);
      raf = 0;
      for (const part of parts.values()) draw(part, ms);
    };
    function play() {
      const start = performance.now();
      const frame = (now) => {
        const ms = Math.min(now - start, end);
        show(ms);
        if (ms < end) raf = requestAnimationFrame(frame);
      };
      frame(start);
    }

    // With reduced motion the markup's last frame stays; otherwise the
    // scene waits on its first frame until its story starts.
    if (!reduce.matches) show(0);
    new MutationObserver(() => {
      if (on === figure.classList.contains("is-playing")) return;
      on = !on;
      if (reduce.matches) return;
      if (on) play();
      else show(0);
    }).observe(figure, { attributes: true, attributeFilter: ["class"] });
    reduce.addEventListener("change", () => {
      if (reduce.matches) show(end);
      else if (!on) show(0);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && raf) show(end);
    });
  }

  return {
    // Every scene of this name on the page; the script is deferred, so the
    // page's markup is all there.
    add(name, timeline) {
      if (!document.documentElement.classList.contains("js")) return;
      for (const svg of document.querySelectorAll(`svg[data-scene="${name}"]`)) {
        const figure = svg.closest("[data-story]");
        if (figure) setup(svg, figure, timeline);
      }
    },
  };
})();

/* The hero's recording. It plays by itself on a desktop, silent and looping,
   and never on a phone, over a metered connection, or under
   prefers-reduced-motion: there the poster stays and the button starts it.
   The element carries preload="none", so nothing about it delays the page. */
(function () {
  var video = document.querySelector("[data-hero-video]");
  if (!video) return;
  var frame = video.closest(".stage-window");
  var button = document.querySelector("[data-hero-play]");
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var conn = navigator.connection || {};
  var metered = conn.saveData === true || /(^|-)2g$|(^|-)3g$/.test(conn.effectiveType || "");
  var wide = matchMedia("(min-width: 760px)").matches;
  function askFirst() {
    video.removeAttribute("autoplay");
    video.pause();
    if (frame) frame.classList.add("needs-tap");
  }
  if (reduce || metered || !wide) askFirst();
  if (button) {
    button.addEventListener("click", function () {
      if (frame) frame.classList.remove("needs-tap");
      var playing = video.play();
      if (playing && playing.catch) playing.catch(function () {});
    });
  }
})();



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
}
