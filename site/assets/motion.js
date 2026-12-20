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


/* The slice lifts as the page scrolls and stops (owner, 2026-12-20, 23:51):
   one transform, 0.35 of the scroll, capped so the slice never rises past the
   sentence. Under reduced motion it does not move at all. */
(function () {
  var stage = document.querySelector(".a-stage");
  if (!stage || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var cap = 120;
  var raf = 0;
  function set() {
    raf = 0;
    var lift = Math.min(Math.max(scrollY, 0) * 0.35, cap);
    stage.style.setProperty("--lift", lift.toFixed(1) + "px");
  }
  addEventListener("scroll", function () { if (!raf) raf = requestAnimationFrame(set); }, { passive: true });
  set();
})();
