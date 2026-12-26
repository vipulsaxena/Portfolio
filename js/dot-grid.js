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
  // match the resting dot; otherwise the edge shows as a ring.
  var LOOKS = {
    light: { idle: "#000", rim: [12, 12, 12], minLift: 0.25 },
    dark: { idle: "#8b8e95", rim: [139, 142, 149], minLift: 0 }
  };
  var look = currentLook();
  var DOT_RADIUS = 1.2;
  var DOT_RADIUS_TINTED = 1.33;

  // Room around the field so dots can bloom past its edges.
  var BLEED = 120;

  // Dark mode: the dots gather into AI pieces around the pointer (see
  // updateBuild). Each piece is a small dot matrix, tested cell by cell around
  // the round cursor at 0,0, which sits in it as the missing part.
  //   w, h   reach from its middle, in cells; ox: where that is, if not the cursor
  //   slack  how far the cursor can slide inside before the piece follows
  //   tint   0 for a part that is off, 1 for on; slide runs -1 to 1
  //   extra  added dot radius; mark: drawn in the cursor's colour
  var SPARK = { // the AI spark: its core
    w: 7, h: 7, slack: 0,
    has: function (x, y) {
      return Math.pow(Math.abs(x), 0.75) + Math.pow(Math.abs(y), 0.75) < 4.32 || Math.abs(x - 6) + Math.abs(y + 5) < 1.1;
    }
  };
  // Two sets, a slot each along the strip; a click swaps one for the other.
  var SETS = [[
    { // prompt box: the point that writes; what is behind it is written
      w: 10, h: 3, slack: 7,
      has: function (x, y) {
        if (y === 0 && Math.abs(x) <= 7) return x !== -4 && x !== -1 && x !== 4;
        return (Math.abs(x) === 10 && Math.abs(y) <= 2) || (Math.abs(y) === 3 && Math.abs(x) <= 9);
      },
      tint: function (x, y, slide) { return y !== 0 || x <= slide * 7 ? 1 : 0; }
    },
    { // neural network: the middle node
      w: 10, h: 5, slack: 0,
      points: network,
      extra: function (x, y, node) { return node ? 5.5 : 0.3; }
    },
    SPARK,
    { // chip: the core
      w: 6, h: 6, slack: 0,
      has: function (x, y) {
        var a = Math.abs(x), b = Math.abs(y), m = Math.max(a, b);
        return m === 2 || m === 4 || (m <= 6 && Math.min(a, b) <= 3 && Math.min(a, b) % 2 === 1);
      }
    },
    { // bot: one of its eyes
      w: 8, h: 6, ox: 3, slack: 0,
      has: function (x, y) {
        var c = Math.abs(x - 3);
        if (y < -3) return c === 0 || (y === -6 && c === 1);
        if (c === 8) return Math.abs(y) <= 1;
        if (c > 6 || y > 5 || (c === 6 && (y === -3 || y === 5))) return false;
        if (y === 3 && c <= 2) return false; // mouth
        return Math.hypot(c - 3, y) > 1.9 || this.mark(x, y);
      },
      mark: function (x, y) { return Math.abs(x - 6) + Math.abs(y) <= 1; }
    },
    { // voice: the playhead
      w: 10, h: 6, slack: 10,
      has: function (x, y) { return x % 2 === 0 && Math.abs(y) <= VOICE[(x + 10) / 2]; },
      tint: function (x, y, slide) { return x <= slide * 10 ? 1 : 0; }
    }
  ], [
    { // chat: the middle of the three typing dots
      w: 8, h: 5, slack: 0,
      has: function (x, y) {
        var body = Math.abs(x) <= 8 && Math.abs(y) <= 3 && !(Math.abs(x) === 8 && Math.abs(y) === 3);
        var tail = (y === 4 && x >= -6 && x <= -4) || (y === 5 && x === -6);
        return (body || tail) && (Math.hypot(Math.abs(x) - 4, y) > 1.5 || this.mark(x, y));
      },
      mark: function (x, y) { return Math.abs(Math.abs(x) - 4) + Math.abs(y) <= 1; }
    },
    { // model: what everything orbits
      w: 8, h: 7, slack: 0,
      points: orbits,
      extra: function (x, y, node) { return node ? 3.6 : 0.8; }
    },
    { // magic wand: its glowing tip
      w: 7, h: 7, slack: 0,
      has: function (x, y) {
        var a = Math.abs(x), b = Math.abs(y), m = Math.max(a, b);
        if (x < 0 && y > 0) return Math.abs(x + y) < 1.1 && m > 1 && x > -8;
        return (a === 0 || b === 0) ? m === 3 || m === 4 || m === 5 : a === b && (m === 3 || m === 4);
      }
    },
    { // vision: the pupil
      w: 9, h: 5, slack: 0,
      has: function (x, y) {
        var d = Math.hypot(x, y), lid = 5 * (1 - (x * x) / 90);
        return Math.abs(Math.abs(y) - lid) < 0.6 || (d > 2.3 && d < 3.5);
      }
    },
    { // code: what goes between the brackets
      w: 9, h: 5, slack: 0,
      has: function (x, y) { var n = Math.abs(x) + Math.abs(y); return Math.abs(y) <= 5 && (n === 8 || n === 9); }
    },
    { // image: the sun in the picture being made
      w: 8, h: 7, ox: 3, slack: 0,
      has: function (x, y) {
        if (y < -4) return false;
        var c = Math.abs(x - 3);
        if (c === 8 || y === -4 || y === 7) return !(c === 8 && (y === -4 || y === 7));
        return y > 6 - Math.max(3 - Math.abs(x + 1), 6 - Math.abs(x - 6));
      }
    }
  ]];
  var VOICE = [0, 2, 1, 4, 6, 3, 5, 2, 4, 1, 0];

  // Two inputs, three hidden nodes, two outputs, joined by lines of dots.
  function network() {
    var layers = [[[-10, -3], [-10, 3]], [[0, -5], [0, 0], [0, 5]], [[10, -3], [10, 3]]];
    var out = [];
    layers.forEach(function (layer, n) {
      layer.forEach(function (a) {
        if (a[0] || a[1]) out.push({ x: a[0], y: a[1], node: true });
        (layers[n + 1] || []).forEach(function (b) {
          for (var i = 2; i <= 7; i++) out.push({ x: lerp(a[0], b[0], i / 9), y: lerp(a[1], b[1], i / 9) });
        });
      });
    });
    return out.sort(function (a, b) { return a.x - b.x || a.y - b.y; });
  }

  // Three tilted orbits, each carrying one body.
  function orbits() {
    var out = [];
    [0, 1, 2].forEach(function (n) {
      var tilt = n * Math.PI / 3;
      for (var i = 0; i < 26; i++) {
        var a = (i / 26) * Math.PI * 2, x = Math.cos(a) * 8, y = Math.sin(a) * 2.9;
        out.push({
          x: x * Math.cos(tilt) - y * Math.sin(tilt), y: x * Math.sin(tilt) + y * Math.cos(tilt),
          node: i === [2, 11, 24][n]
        });
      }
    });
    return out.sort(function (a, b) { return a.x - b.x || a.y - b.y; });
  }

  var UNIT = 9; // px between dots in a piece
  var KNOB = 11; // the custom cursor's radius (js/custom-cursor.js)
  var COLOR_TURN = 45; // px of travel per radian of the colour wheel, so ~280 a turn
  var CLEAR = 18; // room the dots leave around it
  var TAP_MS = 4000; // how long a tapped piece stays
  var narrow = false;
  var topEdge = 0; // the site header's bottom edge, within the strip
  var piece = null; // { shape, points, cx, cy }
  var set = 0; // which of the two sets is up
  var zone = -1;
  var tap = null; // { x, y, t }
  var knob = { x: 0, y: 0, a: 0 };
  var CREAM = [240, 240, 238]; // the cursor's own colour
  var OFF = [82, 86, 96]; // a part that is switched off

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
    palette = (look === LOOKS.dark && p.dark ? p.dark : p.colors).slice();
    rebuildColors();
  }

  rebuildColors();
  syncPalette();
  window.addEventListener("theme-change", function () {
    look = currentLook();
    syncPalette();
    resetBuild();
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
          s: 1,
          e: 0, // dark mode: how much it belongs to a piece, 0 to 1
          loose: 0.7 + Math.random() * 1.5, // how readily it is taken: low goes first
          part: null // its place in the piece
        });
      }
    }

    layoutBuild(rect);

    if (intro && !reduce) {
      introStart = performance.now();
      introEnd = introStart + (rows - 1) * INTRO_ROW_MS + INTRO_FADE_MS;
    }
    schedule();
  }

  function liveRipples(now) {
    // Drop expired ripples in place — filter() would allocate every frame.
    for (var i = ripples.length - 1; i >= 0; i--) {
      if (now - ripples[i].t >= RIPPLE_LIFE) ripples.splice(i, 1);
    }
    return ripples.length;
  }

  function pushRipple(x, y, amp) {
    ripples.push({ x: x, y: y, t: performance.now(), amp: amp });
    if (ripples.length > MAX_RIPPLES) ripples.shift();
  }

  // How quickly a dot follows: faster the nearer it is to the pointer (f, 0 to 1).
  function followAt(f, step) {
    return 1 - Math.pow(1 - (FOLLOW_MIN + f * (FOLLOW_MAX - FOLLOW_MIN)), step);
  }

  // Waves left by fast movement, at cx, cy.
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

    if (look === LOOKS.dark) {
      updateBuild(now, step, restFollow, lx, ly, introducing);
      return;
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

    live = liveRipples(now);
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
              follow = followAt(f, step);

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

  /* ---- Dark mode: dots that build ----------------------------------------
     Light mode's gesture with a different result: there the pointer pulls the
     dots about, here they leave the grid and assemble into an AI piece
     around it. No dots are added; the gap they leave shows where they came
     from. Moving along the strip re-forms them into the next piece.
     -------------------------------------------------------------------- */
  function layoutBuild(rect) {
    var header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--shell-h")) || 64;
    narrow = window.innerWidth <= 624; // where css/style.css fades the strip
    topEdge = header - (rect.top + window.scrollY);
    resetBuild();
  }

  function resetBuild() {
    piece = null;
    zone = -1;
    tap = null;
    dots.forEach(function (d) { d.part = null; d.x = d.y = d.e = 0; d.s = 1; });
  }

  function unit() { return narrow ? 7.5 : UNIT; }

  function pointsOf(shape) {
    if (shape.points) return shape.points();
    var out = [], ox = shape.ox || 0;
    for (var x = ox - shape.w; x <= ox + shape.w; x++) {
      for (var y = -shape.h; y <= shape.h; y++) if (shape.has(x, y)) out.push({ x: x, y: y, dot: null });
    }
    return out; // column by column, like the grid dots that fill it
  }

  function form(shape, x, y) {
    dots.forEach(function (d) { d.part = null; });
    piece = { shape: shape, points: pointsOf(shape), cx: x, cy: y, fresh: true };
  }

  // The nearest dots take the free places; ones already placed keep theirs
  // unless the pointer has clearly left them behind.
  function recruit(x, y) {
    var need = Math.min(piece.points.length, dots.length);
    var near = dots.slice().sort(function (a, b) { return far(a) - far(b); }).slice(0, need);
    // Everything behind the piece goes, then the grid thins out around it.
    function far(d) {
      var dx = Math.abs(d.cx - x - (piece.shape.ox || 0) * unit()), dy = Math.abs(d.cy - y);
      if (dx < piece.shape.w * unit() + 12 && dy < piece.shape.h * unit() + 12) return dx * 0.01;
      return Math.hypot(dx, dy * 0.6) * d.loose - (d.part ? 40 : 0);
    }
    near.forEach(function (d) { d.near = true; });
    piece.points.forEach(function (p) {
      if (p.dot && !p.dot.near) { p.dot.part = null; p.dot = null; }
    });
    var free = piece.points.filter(function (p) { return !p.dot; });
    var idle = near.filter(function (d) { return !d.part; });
    if (piece.fresh) {
      idle.sort(function (a, b) { return a.cx - b.cx || a.cy - b.cy; });
      piece.fresh = false;
    }
    idle.forEach(function (d, i) {
      if (!free[i]) return;
      free[i].dot = d;
      d.part = free[i];
    });
    near.forEach(function (d) { d.near = false; });
  }

  // Where the piece is wanted: the pointer or a tap. Otherwise there is none.
  function buildTarget(now, lx, ly) {
    var h = field.clientHeight;
    if (active && ly > -24 && ly < h + 34 && lx > -30 && lx < field.clientWidth + 30) {
      return { x: lx, y: ly, knob: false };
    }
    var room = topEdge > 0 ? topEdge + 54 : h / 2; // phones: the strip runs under the header
    if (tap) {
      if (now - tap.t < TAP_MS) return { x: tap.x, from: tap.from, y: room, knob: true };
      tap = null;
    }
    return null;
  }

  function wheelColor(ang) {
    var turn = ang / (Math.PI * 2);
    return edgeTable[Math.floor((turn - Math.floor(turn)) * ANG_STEPS) % ANG_STEPS];
  }

  function updateBuild(now, step, restFollow, lx, ly, introducing) {
    var live = reduce ? 0 : liveRipples(now);
    var reach = Math.max(mode.radius * 1.2, mode.radius * 3.4);
    var spot = { cx: 0, cy: 0 };
    var moving = !!(tap || live);
    var at = buildTarget(now, lx, ly);
    var u = unit();
    var slide = 0;
    var i, dot, p, tx, ty, d, k, rgb, tint, size, show, mark, extra, was, goal, c;

    if (at) {
      // The strip is split between the pieces, with some give at the borders.
      var zones = SETS[set].length;
      var place = ((at.from === undefined ? at.x : at.from) / field.clientWidth) * zones;
      if (zone < 0 || place < zone - 0.12 || place > zone + 1.12) {
        zone = Math.max(0, Math.min(zones - 1, Math.floor(place)));
      }
      var shape = SETS[set][zone];
      if (!piece || piece.shape !== shape) form(shape, at.x, at.y);
      var slack = shape.slack * u;
      piece.cx = Math.max(at.x - slack, Math.min(at.x + slack, piece.cx));
      piece.cy = at.y;
      slide = slack ? (at.x - piece.cx) / slack : 0;
      if (piece.fresh || piece.atX !== piece.cx || piece.atY !== piece.cy) {
        recruit(piece.cx, piece.cy);
        piece.atX = piece.cx;
        piece.atY = piece.cy;
      }
    } else if (piece) {
      piece = null;
      zone = -1;
      dots.forEach(function (o) { o.part = null; });
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.translate(padL, BLEED);

    for (i = 0; i < dots.length; i++) {
      dot = dots[i];
      p = dot.part;
      tx = ty = 0;
      show = 1;
      if (p) {
        tx = piece.cx + p.x * u;
        ty = piece.cy + p.y * u;
        // The cursor takes the place of the dots it covers.
        show = smoothstep(Math.max(0, Math.min(1, (Math.hypot(tx - at.x, ty - at.y) - CLEAR + 5) / 5)));
      }
      // Same movement as light mode: ripples, then easing towards the target.
      // Ripples shrink with the spacing, so they bend a piece, not scramble it.
      if (live) {
        spot.cx = p ? tx : dot.cx;
        spot.cy = p ? ty : dot.cy;
        rippleOffset(spot, now, reach);
        d = p ? u / SPACING : 1;
        tx += ripX * d;
        ty += ripY * d;
      }
      if (p) {
        tx -= dot.cx;
        ty -= dot.cy;
      }
      d = p ? Math.hypot(at.x - dot.cx, at.y - dot.cy) / mode.radius : 1;
      k = reduce ? 1 : p ? followAt(Math.max(0, 1 - d), step) : restFollow;
      dot.x = lerp(dot.x, tx, k);
      dot.y = lerp(dot.y, ty, k);
      d = Math.hypot(tx - dot.x, ty - dot.y);
      size = p ? 1 : 0;
      mark = !!(p && piece.shape.mark && piece.shape.mark(p.x, p.y));
      extra = p && piece.shape.extra ? piece.shape.extra(p.x, p.y, p.node) : narrow ? 1.3 : 1.7;
      dot.r = lerp(dot.r || 1.7, p ? extra : 1.7, k);
      dot.e = lerp(dot.e, size, k);
      if (d > SETTLE || Math.abs(size - dot.e) > 0.004) moving = true;

      tint = 1;
      if (p) {
        if (piece.shape.tint) tint = piece.shape.tint(p.x, p.y, slide);
        // Light mode's colour wheel around the cursor. The piece moves with the
        // cursor here, so the wheel is turned by how far the cursor has moved.
        rgb = wheelColor(Math.atan2(p.y - 0.01, p.x - (piece.shape.ox || 0)) + (at.x + at.y) / COLOR_TURN);
        if (mark) rgb = CREAM;
        was = dot.rgb || rgb;
        dot.rgb = [0, 0, 0];
        for (c = 0; c < 3; c++) {
          goal = mark ? rgb[c] : lerp(OFF[c], rgb[c], tint);
          dot.rgb[c] = lerp(was[c], goal, Math.min(1, k * 1.4));
          if (Math.abs(goal - dot.rgb[c]) > 1) moving = true;
        }
      }
      ctx.globalAlpha = (introducing
        ? smoothstep(Math.max(0, Math.min(1, (now - introStart - dot.row * INTRO_ROW_MS) / INTRO_FADE_MS)))
        : 1) * (narrow ? lerp(0.45, 1, dot.e) : 1) * show;
      rgb = dot.rgb || look.rim;
      ctx.fillStyle = "rgb(" + look.rim.map(function (v, c) { return Math.round(lerp(v, rgb[c], dot.e)); }).join(",") + ")";
      ctx.beginPath();
      ctx.arc(dot.cx + dot.x, dot.cy + dot.y, DOT_RADIUS + dot.e * dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // With no cursor to be the missing part, draw one.
    knob.a = lerp(knob.a, at && at.knob ? 1 : 0, reduce ? 1 : 1 - Math.pow(0.85, step));
    if (at) { knob.x = at.x; knob.y = at.y; }
    if (knob.a > 0.01) {
      if (!at) moving = true;
      ctx.fillStyle = "rgba(" + CREAM + "," + knob.a + ")";
      ctx.beginPath();
      ctx.arc(knob.x, knob.y, KNOB * (0.6 + 0.4 * knob.a), 0, Math.PI * 2);
      ctx.fill();
    }

    if ((moving && !reduce) || introducing) schedule();
    else lastFrame = 0;
  }

  // Swap sets: the dots glide over to the other set's piece, as a click does in
  // light mode. On touch the first tap only shows a piece; the next one swaps.
  function clickBuild(lx, ly, touch) {
    if (!touch || tap) set = 1 - set;
    if (touch) tap = { from: lx, x: Math.max(90, Math.min(field.clientWidth - 110, lx)), y: ly, t: performance.now() };
    schedule();
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(update);
  }

  var pressedBy = "";

  function onClick(e) {
    if (e.target.closest && e.target.closest("a, button, .tooltip, .theme-pair")) return;
    if (look === LOOKS.dark) {
      var rect = field.getBoundingClientRect();
      var touch = pressedBy === "touch";
      if (touch) active = false;
      clickBuild(e.clientX - rect.left, e.clientY - rect.top, touch);
      return;
    }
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
      if (e.pointerType === "touch" && look === LOOKS.dark) return; // taps build there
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

  // Safari on iPhone calls the click after a tap a mouse click, so go by the press.
  hero.addEventListener("pointerdown", function (e) { pressedBy = e.pointerType; });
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
