/**
 * Magnetic dot grid — hero background (index.html).
 *
 * Dots react to the cursor with soft easing (no spring) plus ripple waves on
 * fast movement. Clicking the hero flips the field between attract and repel.
 * Colors sync with AI palette (window.OrbPalette).
 *
 * The dots are drawn on one canvas. As several hundred DOM nodes they cost the
 * browser a restyle and repaint each, every frame, which dropped frames.
 * Colors are quantised into a lookup table, and the loop stops once settled.
 */
(function () {
  "use strict";

  var field = document.querySelector(".patterns--dots");
  if (!field) return;

  var mm = window.matchMedia;
  var reduce = mm && mm("(prefers-reduced-motion: reduce)").matches;

  var SPACING = 22;
  // Share of the remaining distance covered per 60fps frame. Scaled by elapsed
  // time in update(), so the motion runs at the same speed on any display.
  var FOLLOW_MIN = 0.12;
  var FOLLOW_MAX = 0.32;
  var FOLLOW_REST = 0.15;
  var FRAME_MS = 1000 / 60;
  var MAX_STEP_MS = 50;
  var RIPPLE_DECAY = 0.0013;
  var RIPPLE_LIFE = 3400;
  var MAX_RIPPLES = 8;
  var SETTLE = 0.04;

  // Color buckets. Tinting depends only on angle and influence, so the color
  // strings can be built once and reused instead of per dot, per frame.
  var ANG_STEPS = 48;
  var F_STEPS = 24;
  var ANG_SCALE = ANG_STEPS / (Math.PI * 2);
  var IDLE_INDEX = -1;

  // Tinted dots fade to `rim` at the edge of the pointer's reach, so it has to
  // match the resting dot; otherwise the edge shows as a ring. `glow` lifts the
  // tint toward white so deep blues never drop below the resting grey.
  var LOOKS = {
    light: { idle: "#000", rim: [12, 12, 12], minLift: 0.25, glow: 0 },
    dark: { idle: "#8b8e95", rim: [139, 142, 149], minLift: 0, glow: 0.35 }
  };
  var look = currentLook();
  var DOT_RADIUS = 1.2;
  var DOT_RADIUS_TINTED = 1.33;

  // Room around the field so dots can bloom past its edges.
  var BLEED = 120;

  // Intro: rows fade in one after another.
  var INTRO_ROW_MS = 90;
  var INTRO_FADE_MS = 500;

  function currentLook() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? LOOKS.dark : LOOKS.light;
  }

  var canvas = document.createElement("canvas");
  var ctx = canvas.getContext("2d");
  if (!ctx) return; // the static CSS pattern stays
  canvas.setAttribute("aria-hidden", "true");

  var hero = field.closest(".hero") || field.parentElement;
  var dots = [];
  var palette = ["#3096FF", "#ffda08", "#603cba"];
  var paletteRgb = [];
  var coreRgb = [48, 150, 255];
  var edgeTable = [];
  var colorCache = [];
  var ripples = [];

  // Scratch outputs — force and ripple math writes here rather than returning
  // a fresh vector for every dot on every frame.
  var outX = 0;
  var outY = 0;
  var ripX = 0;
  var ripY = 0;

  /* ---- Field modes ------------------------------------------------------
     radius : size of the impact zone
     max    : peak dot scale at the cursor
     force  : displacement for a dot, given the vector toward the cursor
     -------------------------------------------------------------------- */
  var MODES = [
    {
      id: "attract",
      radius: 220,
      max: 3.2,
      force: function (dx, dy, dist, f) {
        var p = f * 0.88;
        outX = dx * p;
        outY = dy * p;
      }
    },
    {
      id: "repel",
      radius: 220,
      max: 2.5,
      force: function (dx, dy, dist, f) {
        var p = f * 0.62;
        outX = -dx * p;
        outY = -dy * p;
      }
    }
  ];

  var mode = MODES[0];

  function hexChannels(hex) {
    var h = String(hex).replace("#", "");
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  function lerpChannel(a, b, t) {
    return Math.round(a + (b - a) * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function paletteSmooth(ang) {
    var n = paletteRgb.length;
    if (n === 0) return [48, 150, 255];
    if (n === 1) return paletteRgb[0].slice();
    var t = (ang + Math.PI) / (Math.PI * 2);
    t = t - Math.floor(t);
    var f = t * n;
    var i = Math.floor(f) % n;
    var j = (i + 1) % n;
    var u = smoothstep(f - Math.floor(f));
    var a = paletteRgb[i];
    var b = paletteRgb[j];
    return [
      lerpChannel(a[0], b[0], u),
      lerpChannel(a[1], b[1], u),
      lerpChannel(a[2], b[2], u)
    ];
  }

  // Rebuilt only when the AI palette changes, never inside the render loop.
  function rebuildColors() {
    var i;
    var r = 0;
    var g = 0;
    var b = 0;

    paletteRgb = [];
    for (i = 0; i < palette.length; i++) {
      paletteRgb.push(hexChannels(palette[i]));
      r += paletteRgb[i][0];
      g += paletteRgb[i][1];
      b += paletteRgb[i][2];
    }

    if (paletteRgb.length) {
      coreRgb = [r / paletteRgb.length, g / paletteRgb.length, b / paletteRgb.length];
    }

    edgeTable = [];
    for (i = 0; i < ANG_STEPS; i++) {
      edgeTable.push(paletteSmooth(((i + 0.5) / ANG_STEPS) * Math.PI * 2 - Math.PI));
    }

    colorCache = [];
  }

  function syncPalette() {
    var p = window.OrbPalette;
    if (!p || !p.colors || !p.colors.length) return;
    palette = p.colors.slice();
    rebuildColors();
  }

  rebuildColors();
  syncPalette();
  window.addEventListener("theme-change", function () {
    look = currentLook();
    colorCache = [];
    schedule();
  });

  window.addEventListener("orb-palette-change", function () {
    syncPalette();
    schedule();
  });

  function buildColor(angIndex, fIndex) {
    var fv = (fIndex + 0.5) / F_STEPS;
    var edge = edgeTable[angIndex];
    var coh = smoothstep(Math.min(1, fv * 1.05));
    coh = coh * coh;
    var lift = look.minLift + (1 - look.minLift) * fv;
    var out = [];
    for (var i = 0; i < 3; i++) {
      var tint = lerpChannel(edge[i], coreRgb[i], coh);
      tint += (255 - tint) * look.glow;
      out.push(Math.round(tint * lift + look.rim[i] * (1 - lift)));
    }
    return "rgb(" + out.join(",") + ")";
  }

  function colorIndex(dx, dy, f) {
    var a = ((Math.atan2(dy, dx) + Math.PI) * ANG_SCALE) | 0;
    if (a < 0) a = 0;
    else if (a >= ANG_STEPS) a = ANG_STEPS - 1;

    var fi = (f * F_STEPS) | 0;
    if (fi < 0) fi = 0;
    else if (fi >= F_STEPS) fi = F_STEPS - 1;

    return a * F_STEPS + fi;
  }

  function colorAt(index) {
    var s = colorCache[index];
    if (s === undefined) {
      s = buildColor((index / F_STEPS) | 0, index % F_STEPS);
      colorCache[index] = s;
    }
    return s;
  }

  function build(intro) {
    var rect = field.getBoundingClientRect();
    var w = field.clientWidth;
    var h = field.clientHeight;
    var cols = Math.max(1, Math.floor(w / SPACING));
    var rows = Math.max(1, Math.floor(h / SPACING));

    // Stop the bleed at the page edges, or it would add a horizontal scrollbar.
    var pageW = document.documentElement.clientWidth;
    padL = Math.max(0, Math.min(BLEED, Math.floor(rect.left)));
    var padR = Math.max(0, Math.min(BLEED, Math.floor(pageW - rect.right)));

    dpr = window.devicePixelRatio || 1;
    viewW = w + padL + padR;
    viewH = h + BLEED * 2;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + "px";
    canvas.style.height = viewH + "px";
    canvas.style.left = -padL + "px";
    canvas.style.top = -BLEED + "px";

    if (canvas.parentNode !== field) {
      field.textContent = "";
      field.appendChild(canvas);
      field.classList.add("dots-live");
    }

    dots = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        dots.push({
          row: r,
          cx: c * SPACING + SPACING / 2,
          cy: r * SPACING + SPACING / 2,
          x: 0,
          y: 0,
          s: 1
        });
      }
    }

    if (intro && !reduce) {
      introStart = performance.now();
      introEnd = introStart + (rows - 1) * INTRO_ROW_MS + INTRO_FADE_MS;
    }
    schedule();
  }

  function pushRipple(x, y, amp) {
    ripples.push({ x: x, y: y, t: performance.now(), amp: amp });
    if (ripples.length > MAX_RIPPLES) ripples.shift();
  }

  function rippleOffset(dot, now, reach) {
    var i;
    var rip;
    var age;
    var rdx;
    var rdy;
    var rd;
    var wave;

    ripX = 0;
    ripY = 0;

    for (i = 0; i < ripples.length; i++) {
      rip = ripples[i];
      rdx = dot.cx - rip.x;
      if (rdx > reach || rdx < -reach) continue;
      rdy = dot.cy - rip.y;
      if (rdy > reach || rdy < -reach) continue;

      rd = Math.sqrt(rdx * rdx + rdy * rdy);
      if (rd > reach) continue;
      if (rd < 0.001) rd = 0.001;

      age = now - rip.t;
      wave =
        (Math.sin(rd * 0.065 - age * 0.008) * 0.72 +
          Math.sin(rd * 0.11 - age * 0.012) * 0.28) *
        rip.amp *
        Math.exp(-age * RIPPLE_DECAY) *
        (1 - rd / reach);

      ripX += (rdx / rd) * wave * 0.82;
      ripY += (rdy / rd) * wave * 0.82;
    }
  }

  var mx = 0;
  var my = 0;
  var plx = 0;
  var ply = 0;
  var active = false;
  var raf = 0;
  var lastFrame = 0;
  var dpr = 1;
  var viewW = 0;
  var viewH = 0;
  var padL = 0;
  var introStart = 0;
  var introEnd = 0;
  var lastCol = -1;
  var lastRow = -1;

  function setMode(next) {
    mode = next;
    field.setAttribute("data-dot-mode", mode.id);
    schedule();
    if (window.FieldMode) {
      if (window.FieldMode.id !== mode.id) window.FieldMode.setMode(mode.id);
    } else {
      window.dispatchEvent(
        new CustomEvent("field-mode-change", { detail: { mode: mode.id } })
      );
    }
  }

  function cycleMode() {
    var next = mode;
    if (MODES.length > 1) {
      while (next === mode) {
        next = MODES[Math.floor(Math.random() * MODES.length)];
      }
    }
    setMode(next);
  }

  function update() {
    raf = 0;

    var now = performance.now();
    // lastFrame is 0 after a rest, when the gap says nothing about frame rate.
    var step = lastFrame ? Math.min(now - lastFrame, MAX_STEP_MS) / FRAME_MS : 1;
    lastFrame = now;
    var introducing = now < introEnd;
    var restFollow = 1 - Math.pow(1 - FOLLOW_REST, step);
    var rect = field.getBoundingClientRect();
    var lx = mx - rect.left;
    var ly = my - rect.top;

    if (active && lx >= 0 && ly >= 0 && lx <= rect.width && ly <= rect.height) {
      var col = Math.floor(lx / SPACING);
      var row = Math.floor(ly / SPACING);
      if (col !== lastCol || row !== lastRow) {
        lastCol = col;
        lastRow = row;
        if (window.Sonic && window.Sonic.gridTick) window.Sonic.gridTick(col + row);
      }
    } else {
      lastCol = lastRow = -1;
    }

    var radius = mode.radius;
    var reach = radius * 1.2;
    var maxScale = mode.max;
    var moving = false;
    var live = 0;
    var i;
    var dot;
    var targetX;
    var targetY;
    var targetS;
    var ci;
    var dx;
    var dy;
    var dist;
    var f;
    var follow;

    // Drop expired ripples in place — filter() would allocate every frame.
    for (i = ripples.length - 1; i >= 0; i--) {
      if (now - ripples[i].t >= RIPPLE_LIFE) ripples.splice(i, 1);
    }
    live = ripples.length;
    if (live) moving = true;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.translate(padL, BLEED);

    for (i = 0; i < dots.length; i++) {
      dot = dots[i];
      targetX = 0;
      targetY = 0;
      targetS = 1;
      ci = IDLE_INDEX;
      follow = restFollow;

      // Box test first: most dots sit outside the zone, so they never reach
      // the square root or the force call.
      if (active) {
        dx = lx - dot.cx;
        if (dx < radius && dx > -radius) {
          dy = ly - dot.cy;
          if (dy < radius && dy > -radius) {
            dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < radius) {
              f = 1 - dist / radius;
              targetS = 1 + f * (maxScale - 1);

              mode.force(dx, dy, dist, f);
              targetX = outX;
              targetY = outY;
              follow = 1 - Math.pow(1 - (FOLLOW_MIN + f * (FOLLOW_MAX - FOLLOW_MIN)), step);

              if (f > 0.08) ci = colorIndex(dx, dy, f);
            }
          }
        }
      }

      if (live && !reduce) {
        rippleOffset(dot, now, Math.max(reach, radius * 3.4));
        targetX += ripX;
        targetY += ripY;
      }

      if (reduce) {
        dot.x = targetX;
        dot.y = targetY;
        dot.s = targetS;
      } else {
        dot.x = lerp(dot.x, targetX, follow);
        dot.y = lerp(dot.y, targetY, follow);
        dot.s = lerp(dot.s, targetS, follow);

        if (
          Math.abs(targetX - dot.x) > SETTLE ||
          Math.abs(targetY - dot.y) > SETTLE ||
          Math.abs(targetS - dot.s) > 0.003
        ) {
          moving = true;
        }
      }

      if (introducing) {
        ctx.globalAlpha = smoothstep(
          Math.max(0, Math.min(1, (now - introStart - dot.row * INTRO_ROW_MS) / INTRO_FADE_MS))
        );
      }
      ctx.fillStyle = ci === IDLE_INDEX ? look.idle : colorAt(ci);
      ctx.beginPath();
      ctx.arc(
        dot.cx + dot.x,
        dot.cy + dot.y,
        (ci === IDLE_INDEX ? DOT_RADIUS : DOT_RADIUS_TINTED) * dot.s,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Settled: stop until the pointer, page, palette or mode changes.
    if (moving || introducing) schedule();
    else lastFrame = 0;
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(update);
  }

  function onClick(e) {
    if (e.target.closest && e.target.closest("a, button, .tooltip, .theme-pair")) return;
    cycleMode();
  }

  var initialMode = MODES[0];
  if (window.FieldMode && window.FieldMode.id) {
    for (var mi = 0; mi < MODES.length; mi++) {
      if (MODES[mi].id === window.FieldMode.id) {
        initialMode = MODES[mi];
        break;
      }
    }
  }

  setMode(initialMode);
  build(true);

  window.addEventListener("field-mode-change", function (e) {
    var id = e.detail && e.detail.mode;
    var i;
    if (!id || mode.id === id) return;
    for (i = 0; i < MODES.length; i++) {
      if (MODES[i].id === id) {
        mode = MODES[i];
        field.setAttribute("data-dot-mode", mode.id);
        schedule();
        break;
      }
    }
  });

  if (!reduce) {
    hero.addEventListener("pointermove", function (e) {
      var rect = field.getBoundingClientRect();
      var nlx = e.clientX - rect.left;
      var nly = e.clientY - rect.top;
      var mdx = nlx - plx;
      var mdy = nly - ply;
      var speed = Math.sqrt(mdx * mdx + mdy * mdy);

      if (plx || ply) {
        if (speed > 3) {
          pushRipple(nlx, nly, Math.min(speed * 0.28, 22));
        }
      }

      plx = nlx;
      ply = nly;
      mx = e.clientX;
      my = e.clientY;
      active = true;
      schedule();
    }, { passive: true });

    hero.addEventListener("pointerleave", function () {
      active = false;
      plx = 0;
      ply = 0;
      lastCol = lastRow = -1;
      schedule();
    }, { passive: true });
  } else {
    hero.addEventListener("pointermove", function (e) {
      mx = e.clientX;
      my = e.clientY;
      active = true;
      update();
    }, { passive: true });
    hero.addEventListener("pointerleave", function () {
      active = false;
      lastCol = lastRow = -1;
      update();
    }, { passive: true });
  }

  hero.addEventListener("click", onClick);

  // Scrolling moves the field under a still pointer.
  window.addEventListener("scroll", function () {
    if (active) schedule();
  }, { passive: true });

  var rt;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      ripples = [];
      plx = 0;
      ply = 0;
      build(false);
    }, 200);
  });
})();
