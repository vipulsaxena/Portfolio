/**
 * Symbol blobs: the dark ("AI builder") version of the Luminescence blobs,
 * index.html only.
 *
 * Same blobs, same drift and colours (window.OrbField, from js/custom.js), but
 * each is a soft patch of code symbols instead of a glow. Background only: it
 * doesn't react to the pointer. js/dot-grid.js draws the interactive dots.
 *
 * Symbols are drawn once, into a mask. Each frame paints the blobs as soft
 * colour and cuts them out with that mask, so the cost doesn't grow with the
 * number of symbols.
 */
(function () {
  "use strict";

  var orbCanvas = document.querySelector(".orb-canvas");
  var heading = document.querySelector(".hero h1");
  if (!orbCanvas || !heading) return;

  var canvas = document.createElement("canvas");
  var ctx = canvas.getContext("2d");
  var mask = document.createElement("canvas");
  var mtx = mask.getContext("2d");
  if (!ctx || !mtx) return;

  var root = document.documentElement;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Half and one step of the dot grid (js/dot-grid.js), so both share a rhythm.
  var CELL_W = 11;
  var CELL_H = 22;
  var FONT = '12px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
  var GLYPHS = "{}<>()[]/=+-:;_|.01$#*";
  var BLANK = 0.25; // share of empty cells
  var FRAME_MS = 1000 / 30;
  var SWAPS_PER_SEC = 0.02; // share of symbols that change each second

  var w = 0, h = 0, cols = 0, rows = 0, dpr = 1;
  var colors = [];
  // Symbols carry on behind the heading, dimmed: down to BEHIND_TEXT on the
  // words, easing back to full strength over REACH px.
  var BEHIND_TEXT = 0.6;
  var REACH = 170;
  var SHADE_PX = 6; // the shade is all soft gradients, so it is kept small
  // Text the symbols dim behind: the hero heading, and the footer's text,
  // where the blobs show again at the end of the page.
  var SHADED = [heading].concat(Array.prototype.slice.call(
    document.querySelectorAll(".shell-footer-lead, .shell-footer-base")));
  var shades = []; // { canvas, x, y, w, h }, position in page coordinates
  var raf = 0, last = 0;

  canvas.className = "glyph-field";
  canvas.setAttribute("aria-hidden", "true");
  orbCanvas.parentNode.insertBefore(canvas, orbCanvas.nextSibling);

  function isDark() { return root.getAttribute("data-theme") === "dark"; }

  function readPalette() {
    var p = window.OrbPalette;
    var hex = p && p.dark ? p.dark : ["#7ba3f5", "#4fb59a", "#ad92ee"];
    colors = hex.map(function (c) {
      var n = parseInt(c.slice(1), 16);
      return [n >> 16, (n >> 8) & 255, n & 255].join(",");
    });
  }

  function drawGlyph(c, r) {
    mtx.clearRect(c * CELL_W, r * CELL_H, CELL_W, CELL_H);
    if (Math.random() < BLANK) return;
    mtx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], (c + 0.5) * CELL_W, (r + 0.5) * CELL_H);
  }

  // A soft shadow of a block of text, used to dim the symbols around it.
  function shadeText(el) {
    var range = document.createRange();
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    var toggle = el.querySelector(".theme-switch");
    var rects = [];
    while (walker.nextNode()) {
      range.selectNodeContents(walker.currentNode);
      rects.push.apply(rects, range.getClientRects());
    }
    if (toggle) rects.push(toggle.getBoundingClientRect());
    rects = rects.filter(function (q) { return q.width > 1 && q.height > 1; });
    if (!rects.length) return null;
    var shade = document.createElement("canvas");

    var l = Infinity, t = Infinity, right = -Infinity, b = -Infinity;
    rects.forEach(function (q) {
      l = Math.min(l, q.left); t = Math.min(t, q.top);
      right = Math.max(right, q.right); b = Math.max(b, q.bottom);
    });
    l -= REACH; t -= REACH; right += REACH; b += REACH;
    shade.width = Math.ceil((right - l) / SHADE_PX);
    shade.height = Math.ceil((b - t) / SHADE_PX);
    var stx = shade.getContext("2d");
    var img = stx.createImageData(shade.width, shade.height);
    for (var y = 0; y < shade.height; y++) {
      for (var x = 0; x < shade.width; x++) {
        var px = l + (x + 0.5) * SHADE_PX, py = t + (y + 0.5) * SHADE_PX, d = REACH;
        for (var n = 0; n < rects.length; n++) {
          var q = rects[n];
          d = Math.min(d, Math.hypot(Math.max(q.left - px, px - q.right, 0), Math.max(q.top - py, py - q.bottom, 0)));
        }
        var f = 1 - d / REACH;
        img.data[(y * shade.width + x) * 4 + 3] = 255 * (1 - BEHIND_TEXT) * f * f * (3 - 2 * f);
      }
    }
    stx.putImageData(img, 0, 0);
    return { canvas: shade, x: l + window.scrollX, y: t + window.scrollY, w: shade.width * SHADE_PX, h: shade.height * SHADE_PX };
  }

  function shadeAll() {
    shades = SHADED.map(shadeText).filter(Boolean);
  }

  function build() {
    if (!isDark()) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cols = Math.ceil(w / CELL_W);
    rows = Math.ceil(h / CELL_H);
    canvas.width = mask.width = Math.round(w * dpr);
    canvas.height = mask.height = Math.round(h * dpr);

    mtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mtx.font = FONT;
    mtx.textAlign = "center";
    mtx.textBaseline = "middle";
    mtx.fillStyle = "#fff";
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) drawGlyph(c, r);

    shadeAll();
    paint();
    wake();
  }

  function paint() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);

    (window.OrbField || []).forEach(function (orb, n) {
      var r = orb.radius * orb.scale * 1.3;
      var color = colors[n % colors.length];
      var g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, r);
      g.addColorStop(0, "rgba(" + color + ",0.5)");
      g.addColorStop(0.5, "rgba(" + color + ",0.3)");
      g.addColorStop(1, "rgba(" + color + ",0)");
      ctx.fillStyle = g;
      ctx.fillRect(orb.x - r, orb.y - r, r * 2, r * 2);
    });

    ctx.globalCompositeOperation = "destination-out";
    shades.forEach(function (sh) {
      var y = sh.y - window.scrollY;
      if (y + sh.h > 0 && y < h) ctx.drawImage(sh.canvas, sh.x - window.scrollX, y, sh.w, sh.h);
    });

    ctx.globalCompositeOperation = "destination-in";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(mask, 0, 0);
  }

  function frame(now) {
    raf = 0;
    if (!canRun()) return;
    wake();
    if (now - last < FRAME_MS - 4) return;
    var due = cols * rows * SWAPS_PER_SEC * Math.min(now - last, 100) / 1000;
    last = now;
    for (var n = Math.floor(due + Math.random()); n > 0; n--) {
      drawGlyph(Math.floor(Math.random() * cols), Math.floor(Math.random() * rows));
    }
    paint();
  }

  // Hidden over the plain middle section, like the glow (js/scroll-surface.js).
  function canRun() {
    return !still && w > 0 && isDark() && !root.classList.contains("is-plain-surface");
  }
  function wake() { if (!raf && canRun()) raf = requestAnimationFrame(frame); }

  readPalette();
  build();

  window.addEventListener("theme-change", build);
  window.addEventListener("orb-palette-change", function () {
    readPalette();
    if (isDark() && w) paint();
  });
  new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ["class"] });
  // The heading can move when Inter arrives, and on any resize.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(build);
  if (still) {
    window.addEventListener("scroll", function () { if (isDark() && w) paint(); }, { passive: true });
  }
  // Content above the footer (images, the card stack) can change the page's
  // height after load, which moves the footer's text: redo the shades.
  var reshade;
  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      clearTimeout(reshade);
      reshade = setTimeout(function () { if (isDark() && w) { shadeAll(); paint(); } }, 200);
    }).observe(document.body);
  }

  var timer;
  window.addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(build, 200);
  });
})();
