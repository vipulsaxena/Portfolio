/**
 * Dark mode field — home page only.
 *
 * In dark mode the soft orbs give way to a quiet signal moving through a dot
 * grid: a few random blobs wander on their own paths, and where they pass,
 * grid dots swell slightly and take on the palette's colour. Nothing settles
 * into a fixed shape: every visit starts from new positions, each blob has its
 * own speed and reach, and its outline slowly changes.
 *
 * It is kept faint on purpose: dots only appear where a blob is, the strongest
 * dot is barely twice a grid dot, and the field steps back behind the hero
 * text and the hero's own dot grid.
 *
 * Light mode keeps the orbs (js/custom.js). This draws only in dark mode, only
 * while the hero or footer surface shows (not over the plain middle section),
 * at most 30 frames a second, and not at all with reduced motion beyond one
 * still frame.
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var canvas = document.createElement("canvas");
  canvas.className = "dark-field";
  canvas.setAttribute("aria-hidden", "true");
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var BLOBS = 9;
  var FRAME_MS = 1000 / 30;
  var SPEED = 0.00027;          // wander speed per millisecond
  var IDLE = [139, 142, 149];   // the dark theme's grid dot (js/dot-grid.js)
  var HEADER = 64;

  var W = 0, H = 0, dpr = 1, lastW = 0;
  var blobs = [];
  var palette = [];
  var quietBox = null, gridBox = null;
  var t = Math.random() * 100;
  var raf = 0, lastFrame = 0;

  function rnd(min, max) { return min + Math.random() * (max - min); }

  // Palette colours, lifted a little so they read on near-black.
  function hexToRgb(hex) {
    var n = parseInt(String(hex).replace("#", "").replace("0x", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lift(c) { return c.map(function (v) { return Math.round(v + (255 - v) * 0.22); }); }
  function readPalette() {
    var p = window.OrbPalette;
    palette = p && p.colors && p.colors.length
      ? p.colors.map(function (c) { return lift(hexToRgb(c)); })
      : [[120, 160, 235], [110, 200, 220], [150, 140, 235]];
  }

  // Each blob: its own home anywhere in the right two thirds, its own reach
  // and pace, and a few lobes that keep its outline changing.
  function makeBlobs() {
    blobs = [];
    var short = Math.min(W, H);
    for (var i = 0; i < BLOBS; i++) {
      var lobes = [];
      for (var k = 2; k <= 5; k++) {
        lobes.push({ k: k, amp: rnd(0.04, 0.22) / (k - 1) * 1.6, ph: rnd(0, 6.283), sp: rnd(-0.6, 0.6) });
      }
      blobs.push({
        c: i % 3,
        ox: rnd(W * 0.3, W * 1.05), oy: rnd(H * 0.25, H * 1.05),
        dx: rnd(0.18, 0.42) * W, dy: rnd(0.15, 0.38) * H,
        r: rnd(short / 7, short / 3.2),
        a: rnd(0, 100), b: rnd(0, 100),
        sx: rnd(0.55, 1.35), sy: rnd(0.55, 1.35),
        lobes: lobes
      });
    }
  }

  function wave(x, p) {
    return (Math.sin(x + p) + 0.6 * Math.sin(x * 1.7 + p * 2.3) + 0.4 * Math.sin(x * 2.9 + p * 0.7)) / 2;
  }
  function place() {
    for (var i = 0; i < blobs.length; i++) {
      var o = blobs[i];
      o.x = o.ox + wave(t * o.sx, o.a) * o.dx;
      o.y = o.oy + wave(t * o.sy, o.b) * o.dy;
      o.s = 0.8 + 0.2 * wave(t * 0.7, o.a + o.b);
      o.reach = o.r * o.s * 1.9;
    }
  }
  function edge(o, ang) {
    var f = 1;
    for (var j = 0; j < o.lobes.length; j++) {
      var L = o.lobes[j];
      f += L.amp * Math.sin(L.k * ang + L.ph + t * L.sp);
    }
    return o.r * o.s * f;
  }

  // How much glow covers a point, and its colour.
  var out = [0, 0, 0, 0];
  function sample(x, y) {
    var keep = 1, r = 0, g = 0, b = 0, ws = 0;
    for (var i = 0; i < blobs.length; i++) {
      var o = blobs[i], dx = x - o.x, dy = y - o.y;
      if (dx > o.reach || dx < -o.reach || dy > o.reach || dy < -o.reach) continue;
      var dd = dx * dx + dy * dy;
      if (dd > o.reach * o.reach) continue;
      var rr = edge(o, Math.atan2(dy, dx));
      var w = 0.7 * Math.exp(-dd / (rr * rr) * 1.5);
      keep *= 1 - w;
      var c = palette[o.c % palette.length];
      r += c[0] * w; g += c[1] * w; b += c[2] * w; ws += w;
    }
    out[0] = 1 - keep;
    if (ws) { out[1] = r / ws; out[2] = g / ws; out[3] = b / ws; }
    return out;
  }

  // The field steps back behind the hero text and the hero's own dot grid.
  function box(el, pad) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    if (!r.width) return null;
    return { l: r.left - pad, t: r.top - pad, r: r.right + pad, b: r.bottom + pad };
  }
  function distTo(bx, x, y) {
    if (!bx) return 1e9;
    return Math.hypot(Math.max(bx.l - x, 0, x - bx.r), Math.max(bx.t - y, 0, y - bx.b));
  }
  function quiet(x, y) {
    var q = 0.4 + 0.6 * Math.min(1, distTo(quietBox, x, y) / 90);
    return q * Math.min(1, distTo(gridBox, x, y) / 60);
  }
  function measureBoxes() {
    quietBox = box(document.querySelector(".hero h1"), 20);
    gridBox = box(document.querySelector(".patterns--dots"), 8);
  }

  function draw() {
    var S = W < 640 ? 18 : 22;
    var maxR = S * 0.12, minR = 0.7;
    ctx.clearRect(0, 0, W, H);
    place();
    measureBoxes();
    var half = S / 2;
    for (var y = HEADER + half; y < H; y += S) {
      for (var x = half; x < W; x += S) {
        var v = sample(x, y)[0];
        if (v < 0.04) continue;
        v *= quiet(x, y);
        if (v < 0.04) continue;
        var m = Math.min(1, v * 1.6); // grid grey → the palette colour
        var cr = Math.round(IDLE[0] + (out[1] - IDLE[0]) * m);
        var cg = Math.round(IDLE[1] + (out[2] - IDLE[1]) * m);
        var cb = Math.round(IDLE[2] + (out[3] - IDLE[2]) * m);
        ctx.fillStyle = "rgba(" + cr + "," + cg + "," + cb + "," + (0.12 + 0.36 * v).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(x, y, minR + Math.pow(v, 0.85) * (maxR - minR), 0, 6.2832);
        ctx.fill();
      }
    }
  }

  function active() {
    return root.getAttribute("data-theme") === "dark" &&
      !root.classList.contains("is-plain-surface") &&
      !document.hidden;
  }

  function frame(now) {
    raf = 0;
    if (!active()) return;
    if (now - lastFrame >= FRAME_MS) {
      t += Math.min(now - lastFrame, 100) * SPEED;
      lastFrame = now;
      draw();
    }
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    if (!active()) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      return;
    }
    if (reduce) { draw(); return; }
    if (!raf) { lastFrame = performance.now(); draw(); raf = requestAnimationFrame(frame); }
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // New homes only when the width changes; a phone's address bar sliding
    // in and out changes the height alone.
    if (W !== lastW) { lastW = W; makeBlobs(); }
    if (active()) draw();
  }

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  }, { passive: true });
  window.addEventListener("theme-change", sync);
  window.addEventListener("orb-palette-change", function () { readPalette(); if (active()) draw(); });
  document.addEventListener("visibilitychange", sync);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["class", "data-theme"] });

  readPalette();
  resize();
  sync();
})();
