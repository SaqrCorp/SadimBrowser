/* motion.js: the timeline engine behind the motion samples
 * (docs/design/MOTION-GRAPHICS.md, docs/research/2026-12-19-motion-study.md).
 *
 * A scene is inline SVG plus a list of tweens. Each moving part carries
 * data-p="name"; data-o="x y" sets its origin (the centre of its box when
 * absent); data-path="id" lets it ride a path with the "a" property. A tween
 * is [part, at ms, duration ms, curve, {x, y, s, sx, sy, r, o, d, a}]: it
 * starts from where the part was and ends on these values. "d" draws a
 * stroke along its length, the only property here that is not transform or
 * opacity.
 *
 * The markup draws the last frame, so without script, with reduced motion
 * and at rest the reader sees one picture; from the first frame on the
 * engine writes each part's transform and opacity, so a fixed transform
 * goes on a group around the part. A timeline that ends anywhere else is
 * reported with a console warning, which fails render.mjs.
 *
 * window.seek(ms) draws one frame (the renderer steps it), window.DURATION is
 * the scene's length, Motion.play() plays it once. A scene plays when it
 * comes into view as the site's stories do; reduced motion shows the last
 * frame. A classic script, so the pages open from file:// too. */
(function () {
  "use strict";

  /* A cubic Bezier curve solved for x: Newton's method, then bisection. */
  function bezier(x1, y1, x2, y2) {
    var ax = 1 - 3 * x2 + 3 * x1, bx = 3 * x2 - 6 * x1, cx = 3 * x1;
    var ay = 1 - 3 * y2 + 3 * y1, by = 3 * y2 - 6 * y1, cy = 3 * y1;
    function fx(t) { return ((ax * t + bx) * t + cx) * t; }
    function fy(t) { return ((ay * t + by) * t + cy) * t; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x, i;
      for (i = 0; i < 8; i++) {
        var e = fx(t) - x, d = (3 * ax * t + 2 * bx) * t + cx;
        if (Math.abs(e) < 1e-6) return fy(t);
        if (Math.abs(d) < 1e-6) break;
        t -= e / d;
      }
      var lo = 0, hi = 1;
      t = x;
      for (i = 0; i < 40; i++) {
        var v = fx(t);
        if (Math.abs(v - x) < 1e-6) break;
        if (v < x) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
      return fy(t);
    };
  }

  /* The site's two curves (site/assets/site.css), one to leave on, and
     settle: an ease out that passes its mark by 2.5% at 80% of its time and
     comes back. Settle is for things that land in a scene, never a control. */
  var CURVES = {
    out: bezier(0.215, 0.61, 0.355, 1),
    standard: bezier(0.4, 0, 0.2, 1),
    "in": bezier(0.4, 0, 1, 1),
    settle: bezier(0.2, 0.6, 0.35, 1.15),
    linear: function (t) { return t; }
  };
  var REST = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, o: 1, d: 1, a: 0 };

  function Scene(svg, spec) {
    var parts = {}, self = this;
    Array.prototype.forEach.call(svg.querySelectorAll("[data-p]"), function (el) {
      var o = el.getAttribute("data-o"), box = el.getBBox();
      var part = {
        el: el,
        ox: o ? +o.split(" ")[0] : box.x + box.width / 2,
        oy: o ? +o.split(" ")[1] : box.y + box.height / 2,
        tweens: [],
        last: { m: matrix(el), o: opacity(el) }
      };
      var path = el.getAttribute("data-path");
      if (path) {
        part.path = svg.getElementById(path);
        part.pathLength = part.path.getTotalLength();
      }
      parts[el.getAttribute("data-p")] = part;
    });
    Object.keys(spec.init || {}).forEach(function (name) {
      need(name).init = spec.init[name];
    });
    (spec.tl || []).forEach(function (tw) {
      need(tw[0]).tweens.push(tw);
    });
    Object.keys(parts).forEach(function (name) {
      var part = parts[name];
      part.tweens.sort(function (a, b) { return a[1] - b[1]; });
      var draws = (part.init && "d" in part.init) || part.tweens.some(function (tw) { return "d" in tw[4]; });
      if (draws) part.length = part.el.getTotalLength();
    });
    function need(name) {
      if (!parts[name]) throw new Error("No part named " + name);
      return parts[name];
    }
    this.parts = parts;
    this.duration = spec.duration;
    this.draw = function (ms) {
      Object.keys(parts).forEach(function (name) { self.drawPart(parts[name], ms); });
    };
  }

  Scene.prototype.drawPart = function (part, ms) {
    var st = {}, k;
    for (k in REST) st[k] = part.init && k in part.init ? part.init[k] : REST[k];
    part.tweens.forEach(function (tw) {
      var at = tw[1], dur = tw[2], ease = CURVES[tw[3]], to = tw[4];
      if (ms <= at) return;
      var p = dur > 0 ? Math.min(1, (ms - at) / dur) : 1, e = ease(p);
      for (var key in to) st[key] = st[key] + (to[key] - st[key]) * e;
    });
    var el = part.el, ax = part.ox, ay = part.oy;
    if (part.path) {
      var pt = part.path.getPointAtLength(Math.max(0, Math.min(1, st.a)) * part.pathLength);
      ax = pt.x;
      ay = pt.y;
    }
    el.setAttribute("transform",
      "translate(" + r2(ax + st.x) + " " + r2(ay + st.y) + ")" +
      (st.r ? " rotate(" + r2(st.r) + ")" : "") +
      " scale(" + r3(st.s * st.sx) + " " + r3(st.s * st.sy) + ")" +
      " translate(" + r2(-part.ox) + " " + r2(-part.oy) + ")");
    el.setAttribute("opacity", r3(Math.max(0, Math.min(1, st.o))));
    if (part.length) {
      var d = Math.max(0, Math.min(1, st.d));
      el.setAttribute("stroke-dasharray", r2(part.length) + " " + r2(part.length));
      el.setAttribute("stroke-dashoffset", r2(part.length * (1 - d)));
      el.setAttribute("visibility", d < 0.001 ? "hidden" : "visible");
    }
  };

  /* Each part must end where the markup draws it; one that does not is named
     with where it ends, ready to paste into the markup. */
  Scene.prototype.check = function () {
    var parts = this.parts;
    this.draw(this.duration);
    Object.keys(parts).forEach(function (name) {
      var part = parts[name], m = matrix(part.el), o = opacity(part.el);
      var moved = m.some(function (v, i) { return Math.abs(v - part.last.m[i]) > 0.02; });
      var undrawn = part.length && +part.el.getAttribute("stroke-dashoffset") > 0.5;
      if (moved || Math.abs(o - part.last.o) > 0.002 || undrawn) {
        console.warn("motion.js: " + name + " ends at transform=\"matrix(" + m.map(r3).join(" ") + ")\" opacity=\"" + o + "\"" +
          (undrawn ? " half drawn" : "") + ", not where the markup draws it");
      }
    });
  };

  function matrix(el) {
    var list = el.transform.baseVal;
    var m = list.numberOfItems ? list.consolidate().matrix : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    return [m.a, m.b, m.c, m.d, m.e, m.f];
  }
  function opacity(el) {
    var o = el.getAttribute("opacity");
    return o === null ? 1 : +o;
  }
  function r2(n) { return Math.round(n * 100) / 100; }
  function r3(n) { return Math.round(n * 1000) / 1000; }

  var query = new URLSearchParams(location.search);
  var scheme = query.get("scheme");
  if (scheme === "dark" || scheme === "light") document.documentElement.style.colorScheme = scheme;

  var Motion = {
    scene: function (spec) {
      var svg = document.querySelector("svg[data-scene]");
      if (query.get("dir") === "rtl") {
        svg.querySelector("[data-world]").setAttribute("transform", "matrix(-1 0 0 1 " + svg.viewBox.baseVal.width + " 0)");
        /* A check mark or a pointer reads wrong mirrored: these keep their side,
           around data-keep's x or their own middle. */
        Array.prototype.forEach.call(svg.querySelectorAll("[data-keep]"), function (el) {
          var b = el.getBBox(), axis = el.getAttribute("data-keep");
          var c = axis ? +axis : b.x + b.width / 2;
          el.setAttribute("transform", "matrix(-1 0 0 1 " + 2 * c + " 0)");
        });
      }
      var scene = new Scene(svg, spec), raf = 0;
      scene.check();
      window.DURATION = scene.duration;
      window.seek = function (ms) { scene.draw(ms); };
      Motion.play = function () {
        cancelAnimationFrame(raf);
        var start = performance.now();
        (function frame(now) {
          var ms = now - start;
          scene.draw(Math.min(ms, scene.duration));
          if (ms < scene.duration) raf = requestAnimationFrame(frame);
        })(start);
      };
      scene.draw(0);
      if (query.has("render")) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        scene.draw(scene.duration);
        return;
      }
      /* As the site's stories (site/assets/prefs.js): it plays once 60% of
         its height shows, or 60% of the screen's where it is taller, rests on
         its last frame, and plays again only after none of it has shown. */
      var ready = true;
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var room = Math.min(e.boundingClientRect.height, e.rootBounds ? e.rootBounds.height : innerHeight);
          if (!e.isIntersecting) ready = true;
          else if (ready && e.intersectionRect.height >= 0.6 * room) {
            ready = false;
            Motion.play();
          }
        });
      }, { threshold: Array.from({ length: 21 }, function (_, i) { return i / 20; }) }).observe(svg);
    }
  };
  window.Motion = Motion;
})();
