/**
 * Clear the 404 — the game on 404.html.
 *
 * The page's dot grid (the same 22 px field as the home hero) secretly holds
 * one of the featured projects, painted dot by dot. A ball and paddle knock
 * out the dots that spell 404. During play the grid stays plain, reacting only
 * where the ball passes. Clear them all and it blooms into the painting, with
 * your score written across it.
 *
 * Physics run on a fixed 240 Hz step. The ball is heavy and floaty: gravity
 * arcs it, every bounce loses a little energy, and friction at each contact
 * trades sliding for spin (a solid sphere's 2/7 rule), which then curves the
 * flight. A hit with a fast-moving paddle is a power shot: harder, higher,
 * with a short freeze on impact so it lands with weight.
 *
 * Colours follow the Luminescence palette published by js/custom.js; sounds go
 * through js/sonic.js and respect the site-wide SFX setting.
 */
(function () {
  "use strict";

  if (document.documentElement.style.visibility === "hidden") return; // following a /f/ link

  var SPACING = 22;
  var BALLS = 3;
  var BEST_KEY = "clear404Best";
  var LAST_WORK_KEY = "clear404Work";
  var STEP = 1000 / 240;     // physics step, ms
  var AIM_HELP_BELOW = 12;   // the paddle nudges toward a dot once this few remain
  var DARK = "#262626";
  var YELLOW = "#ffda08";

  // Projects from the home page whose case studies are open to everyone. The
  // password-gated ones (Raisin, OLX, N26, GoMart) are left out on purpose, so
  // the win never leads to a locked page. Small copies: one colour per dot is read.
  var WORKS = [
    { id: "goplay", name: "GoPlay", href: "/goplay.html" },
    { id: "instalively", name: "InstaLively", href: "/instalively.html" },
    { id: "silent-ninja", name: "Silent Ninja", href: "/silent-ninja-redesign.html" }
  ];

  var LARGE = {
    0: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    2: ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    4: ["10001", "10001", "10001", "11111", "00001", "00001", "00001"],
    5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"]
  };
  var SMALL = {
    0: ["111", "101", "101", "101", "111"],
    1: ["010", "110", "010", "010", "111"],
    2: ["111", "001", "111", "100", "111"],
    3: ["111", "001", "111", "001", "111"],
    4: ["101", "101", "111", "001", "001"],
    5: ["111", "100", "111", "001", "111"],
    6: ["111", "100", "111", "101", "111"],
    7: ["111", "001", "010", "010", "010"],
    8: ["111", "101", "111", "101", "111"],
    9: ["111", "101", "111", "001", "111"]
  };

  var TEXT = {
    idle: ["Nothing here", "This page moved, or never existed. There’s a project hidden in the dots. Clear the 404 to find it.", "Play"],
    playing: ["Clear the 404", "Move to steer. Hit with a moving paddle to curve the ball.", "Pause"],
    paused: ["Paused", "The 404 can wait.", "Resume"]
  };

  // Fingers drag from anywhere on screen, so they never have to cover the paddle.
  var TOUCH_GAIN = 1.3;
  if (window.matchMedia("(pointer: coarse)").matches) {
    TEXT.playing[1] = "Drag anywhere to steer. Swipe as you hit to curve the ball.";
  }

  function byId(id) { return document.getElementById(id); }
  var board = document.querySelector(".board");
  var canvas = document.querySelector(".board__dots");
  var ctx = canvas.getContext("2d");
  if (!ctx.roundRect) ctx.roundRect = function (x, y, w, h, r) { // Safari before 16
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  };
  var titleEl = byId("nf-title");
  var textEl = byId("nf-text");
  var workEl = byId("nf-work");
  var playEl = byId("nf-play");
  var scoreEl = byId("nf-score");
  var ballsEl = byId("nf-balls");
  var bestEl = byId("nf-best");
  var recordEl = byId("nf-record");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var palette = [[48, 150, 236], [48, 200, 236], [48, 80, 236]];
  var state = "idle"; // idle | playing | paused | won | lost
  var width = 0;
  var height = 0;
  var cols = 1;
  var rows = 1;
  var dots = [];
  var dotR = 8;
  var ballR = 6;
  var speed = 0.34;          // launch speed scale, px per ms
  var gravity = 0.0004;      // px per ms², set per round from the board's height
  var freeze = 0;            // hit-stop after a power shot, ms
  var clock = 0;             // game time, ms; stops while paused
  var drops = [];            // power-ups falling toward the paddle
  var active = {};           // power-up type → game time it runs out
  var sinceDrop = 0;         // knock-outs since the last power-up
  var balls = [];
  var paddle = { x: 0, y: 0, w: 90, v: 0, last: 0, kick: 0, sag: 0, sagV: 0 };
  var serveWait = 0;
  var lives = BALLS;
  var score = 0;
  var shown = 0;             // score on screen, rolls toward the real score
  var combo = 0;
  var best = 0;
  var oldBest = 0;           // high score when this round began
  var total404 = 1;          // dots in the 404 this round
  var bloom = 0;             // 0 … 1 on a win: painted dots grow into a mosaic
  var bloomAt = 0;
  var pointer = null;
  var keys = {};
  var ripples = [];
  var bits = [];
  var rings = [];
  var shake = 0;
  var acc = 0;               // physics time not yet stepped
  var animating = false;
  var lastFrame = 0;
  var born = performance.now();
  var work = null;           // { id, name, href, img, ready }
  var art = null;            // per-dot [r, g, b] sampled from the work

  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (e) {}

  /* ---------------------------------------------------------------- helpers */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function easeOut(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }

  function sound(freq, dur, vol) {
    if (window.Sonic) window.Sonic.tone(freq, dur || 0.08, "sine", vol || 0.5, null, true);
  }

  // Waves through the grid, for the idle cursor and the win. Never during play:
  // then the grid only reacts where the ball is, and is plain everywhere else.
  function ripple(x, y, power) {
    if (reduce || state === "playing") return;
    ripples.push({ x: x, y: y, power: power || 1, t: performance.now() });
    if (ripples.length > 8) ripples.shift();
  }

  function mixRgb(a, b, k) {
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  function rgbAt(u) { // across the three palette stops
    var f = clamp(u, 0, 1) * 2;
    var i = Math.min(1, Math.floor(f));
    return mixRgb(palette[i], palette[i + 1], f - i);
  }
  function css(c) { return "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")"; }
  function colorAt(u) { return css(rgbAt(u)); }

  function syncPalette() {
    var p = window.OrbPalette;
    if (!p || !p.colors || p.colors.length < 3) return;
    palette = p.colors.slice(0, 3).map(function (hex) {
      return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); });
    });
    sprites = {};
    wake();
  }

  function lit() { return dots.filter(function (d) { return d.on; }); }

  /* --------------------------------------------------------------- the work */
  // A different project each visit, so the dots hold something new.
  function pickWork() {
    var last = null;
    try { last = localStorage.getItem(LAST_WORK_KEY); } catch (e) {}
    var pool = WORKS.filter(function (w) { return w.id !== last; });
    var w = pool[Math.floor(Math.random() * pool.length)];
    try { localStorage.setItem(LAST_WORK_KEY, w.id); } catch (e) {}
    work = { id: w.id, name: w.name, href: w.href, img: new Image(), ready: false };
    work.img.decoding = "async";
    work.img.onload = function () { work.ready = true; sampleArt(); wake(); };
    work.img.src = "/images/404/" + w.id + ".webp";
  }

  // One colour per grid dot: the image, cropped to cover the board.
  function sampleArt() {
    if (!work || !work.ready || !cols || !rows) return;
    var c = document.createElement("canvas");
    c.width = cols;
    c.height = rows;
    var g = c.getContext("2d");
    var iw = work.img.naturalWidth, ih = work.img.naturalHeight;
    var k = Math.max(cols / iw, rows / ih);
    g.drawImage(work.img, (cols - iw * k) / 2, (rows - ih * k) / 2, iw * k, ih * k);
    var px = g.getImageData(0, 0, cols, rows).data;
    art = [];
    var lo = 1, hi = 0;
    for (var i = 0; i < cols * rows; i++) {
      var r = px[i * 4], gn = px[i * 4 + 1], b = px[i * 4 + 2];
      // Dot size: how dark, or how colourful, whichever is stronger, so a bright
      // button on a white screen still gets a full dot.
      var mx = Math.max(r, gn, b), mn = Math.min(r, gn, b);
      var ink = Math.max(1 - (0.2126 * r + 0.7152 * gn + 0.0722 * b) / 255, mx ? (mx - mn) / mx * 0.85 : 0);
      lo = Math.min(lo, ink); hi = Math.max(hi, ink);
      art.push([r, gn, b, ink]);
    }
    // Stretch each picture's own range, so a light UI still gets full-size dots in its darkest parts.
    art.forEach(function (a) { a[3] = Math.pow(clamp((a[3] - lo) / Math.max(0.25, hi - lo), 0, 1), 0.8); });
  }

  /* ------------------------------------------------------------------ board */
  // Light the dots that spell `word`, centred, in the largest layout that fits.
  // `burst` flies each dot in from the board's centre; `ink` uses the text colour.
  function spell(word, now, burst, ink) {
    var opts = [];
    if (width >= 820 && height >= 430) opts.push([2, true]);
    if (width >= 520 && height >= 320) opts.push([2, false]);
    if (width >= 440 && height >= 220) opts.push([1, true]); // sideways phones
    opts.push([1, false]);
    var n = word.length, pick = opts[opts.length - 1];
    for (var o = 0; o < opts.length; o++) {
      var gw = opts[o][1] ? 5 : 3, gg = opts[o][1] ? 2 : 1;
      if (((gw * n + gg * (n - 1)) - 1) * opts[o][0] + 1 <= cols) { pick = opts[o]; break; }
    }
    var step = pick[0];
    var detailed = pick[1];
    var glyphs = detailed ? LARGE : SMALL;
    var glyphW = detailed ? 5 : 3;
    var glyphH = detailed ? 7 : 5;
    var gap = detailed ? 2 : 1;
    var total = glyphW * n + gap * (n - 1);
    var col0 = Math.floor((cols - ((total - 1) * step + 1)) / 2);
    var row0 = Math.max(1, Math.round((rows - glyphH * step) * 0.24));

    dotR = step === 2 ? 14 : 8;
    ballR = step === 2 ? 8 : 6;
    var count = 0;
    dots.forEach(function (d) { d.on = false; d.ink = false; d.gap = 0; });

    word.split("").forEach(function (ch, digit) {
      glyphs[ch].forEach(function (line, r) {
        line.split("").forEach(function (bit, c) {
          if (bit !== "1") return;
          var at = digit * (glyphW + gap) + c;
          var col = col0 + at * step;
          if (col < 0 || col >= cols) return;
          var d = dots[(row0 + r * step) * cols + col];
          d.on = true;
          d.ink = !!ink;

          d.digit = digit;
          d.u = at / Math.max(1, total - 1);
          d.wait = reduce || now ? 0 : at * 28 + Math.random() * 180;
          d.pop = 0;
          count++;
          if (burst && !reduce) {
            d.wait = 500 + at * 34 + r * 18 + Math.random() * 120;
            d.launch = [width / 2 - d.x + (Math.random() - 0.5) * 60, height * 0.5 - d.y + (Math.random() - 0.5) * 60];
          }
        });
      });
    });
    if (ink) { // the painting steps back around the score: a quiet block with a soft edge
      var top = row0 - 1, bottom = row0 + (glyphH - 1) * step + 1;
      var left = col0 - 1, right = col0 + (total - 1) * step + 1;
      dots.forEach(function (d) {
        var r = Math.floor(d.i / cols), c = d.i % cols;
        var out = Math.max(top - r, r - bottom, left - c, c - right, 0); // cells outside the block
        d.gap = out === 0 ? 1 : out === 1 ? 0.7 : out === 2 ? 0.35 : 0;
      });
    }
    return count;
  }

  function build() {
    var ratio = window.devicePixelRatio || 1;
    width = board.clientWidth;
    height = board.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.height = height + "px"; // a small layout shift must not stretch the dots
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    cols = Math.floor((width / SPACING - 1) / 2) * 2 + 1; // odd, so the word can centre exactly
    rows = Math.floor(height / SPACING);
    var left = (width - cols * SPACING) / 2;

    dots = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        dots.push({
          x: left + c * SPACING + SPACING / 2,
          y: r * SPACING + SPACING / 2,
          i: r * cols + c,
          dx: 0, dy: 0, vx: 0, vy: 0, // sprung offset and its velocity
          near: 0,                    // eased influence of ball, cursor, ripples
          shown: reduce ? 1 : 0,      // intro fade
          size: 0,                    // 0 grid dot … 1 lit dot
          pop: 0,                     // knock-out flash
          on: false, ink: false, gap: 0, digit: -1, u: 0, wait: 0, launch: null
        });
      }
    }
    sprites = {};
    paddle.w = paddle.base = Math.max(84, width * 0.13);
    paddle.x = paddle.last = width / 2;
    paddle.y = height - 14;
    sampleArt();
    reset();
  }

  /* ------------------------------------------------------------- game state */
  function show(title, text, action) {
    titleEl.textContent = title;
    textEl.textContent = text;
    playEl.textContent = action;
    document.body.classList.toggle("is-playing", state === "playing");
    if (workEl && state !== "won") workEl.classList.remove("is-on");
  }

  function setState(next) {
    state = next;
    if (TEXT[next]) show.apply(null, TEXT[next]);
  }

  function bump(el) {
    if (reduce) return;
    el.classList.remove("is-bump");
    void el.offsetWidth;
    el.classList.add("is-bump");
  }

  function updateScore() {
    if (reduce || score === 0) { shown = score; scoreEl.textContent = score; }
    if (ballsEl.textContent !== String(lives)) { ballsEl.textContent = lives; bump(ballsEl); }
    if (best <= oldBest || shown === score) bestEl.textContent = best;
    recordEl.classList.toggle("is-new", best > oldBest);
  }

  // Saved the moment it's broken, so quitting or closing the tab keeps it.
  function checkRecord() {
    if (score <= best) return;
    var justBroken = best === oldBest && oldBest > 0;
    best = score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {}
    if (!justBroken) return;
    bits.push({ x: width / 2, y: height * 0.68, vx: 0, vy: -0.012, life: 1, label: "New high score!", big: true, pop: 0 });
    ripple(width / 2, height * 0.68, 1.2);
    sound(988, 0.25);
  }

  function clearRound() {
    balls = [];
    bits = [];
    rings = [];
    score = 0;
    combo = 0;
    bloom = 0;
    drops = [];
    active = {};
    clock = 0;
    sinceDrop = 0;
    paddle.w = paddle.base || paddle.w;
    lives = BALLS;
    oldBest = best;
    updateScore();
  }

  function reset() {
    clearRound();
    total404 = spell("404");
    setState("idle");
    wake();
  }

  function serveAngle() { // where the paddle sits aims the serve
    return -Math.PI / 2 + clamp((paddle.x / width - 0.5) * 1.4, -0.45, 0.45);
  }

  function serve() {
    balls.push(newBall(paddle.x, paddle.y - ballR - 7, 0, 0));
    serveWait = reduce ? 450 : 900;
  }

  function start() {
    clearRound();
    total404 = spell("404", true);
    // A normal hit just reaches the top of the board, with the same hang time
    // on every screen: up in HANG ms, down in HANG ms.
    var HANG = dotR === 14 ? 820 : 760, rise = paddle.y - SPACING;
    speed = 2 * rise / HANG / 1.2;   // the launch is 1.2 × speed
    gravity = 2 * rise / (HANG * HANG);
    setState("playing");
    serve();
    ripple(paddle.x, paddle.y);
    sound(330, 0.12);
    wake();
  }

  function toggle() {
    if (state === "playing") setState("paused");
    else if (state === "paused") setState("playing");
    else start();
    wake();
  }

  function finish(won) {
    var newBest = best > oldBest;
    balls = [];
    updateScore();
    setState(won ? "won" : "lost");

    if (won) {
      spell(String(score), false, true, true);
      bloomAt = performance.now();
      show(newBest ? "You win! New high score" : "You win!",
        "Final score " + score + (newBest ? (oldBest ? ". You beat your old best of " + oldBest + "." : ".")
          : best ? ". High score to beat: " + best + "." : "."), "Play again");
      if (workEl && work) {
        workEl.classList.add("is-on");
        textEl.appendChild(document.createTextNode(" "));
        textEl.appendChild(workEl); // on the same line as the score, so it needs no space of its own
        workEl.querySelector("a").href = work.href;
        workEl.querySelector("b").textContent = work.name;
      }
      [523, 659, 784, 1047].forEach(function (f, i) {
        setTimeout(function () {
          sound(f, 0.18);
          ripple(width * (0.2 + 0.2 * i), height * 0.35);
          wake();
        }, i * 130);
      });
    } else {
      var n = lit().length;
      var left = n + (n === 1 ? " dot" : " dots") + " left.";
      show(newBest ? "You lose. New high score" : "You lose",
        newBest ? left + (oldBest ? " You beat your old best of " + oldBest + "." : " That’s the score to beat.")
          : left + (best ? " High score to beat: " + best + "." : ""), "Try again");
      sound(150, 0.35);
    }
    wake();
  }

  /* ---------------------------------------------------------------- physics */
  var E_DOT = 0.92, E_WALL = 0.8, E_CEIL = 0.7; // restitution: how much bounce survives
  var GRIP = 0.28;                               // share of contact sliding friction removes
  var MAGNUS = 0.0012;                           // how hard spin curves the flight
  var POWER_V = 0.5;                             // paddle speed (px/ms) that makes a power shot

  function newBall(x, y, vx, vy) {
    return { x: x, y: y, vx: vx, vy: vy, w: 0, rot: 0, trail: [], squash: 0, sqA: 0, power: 0 };
  }

  function squash(b, nx, ny, amount) {
    b.squash = Math.max(b.squash, amount);
    b.sqA = Math.atan2(ny, nx);
  }

  // A bounce off a surface with normal (nx, ny): the normal part reverses and
  // loses energy; friction at the contact point turns sliding into spin.
  function bounce(b, nx, ny, e) {
    var vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return 0;
    var tx = -ny, ty = nx;
    var vt = b.vx * tx + b.vy * ty;
    var slip = vt - b.w * ballR;            // how fast the contact point slides
    vt -= GRIP * slip;
    b.w += 2.5 * GRIP * slip / ballR;       // solid sphere: I = 2/5 m r²
    vn = -vn * e;
    b.vx = nx * vn + tx * vt;
    b.vy = ny * vn + ty * vt;
    return -vn / e;                          // impact speed, for sound and squash
  }

  // Launch on an arc that peaks at apexY, landing toward (tx) if given.
  function launch(b, apexY, vx, tx, ty) {
    var rise = Math.max(SPACING, b.y - apexY);
    b.vy = -Math.sqrt(2 * gravity * rise);
    if (tx !== undefined) { // time to reach the target's height on the way up, then aim across
      var disc = b.vy * b.vy - 2 * gravity * Math.max(0, b.y - ty);
      var t = (-b.vy - Math.sqrt(Math.max(0, disc))) / gravity;
      vx = (tx - b.x) / Math.max(120, t);
    }
    b.vx = vx;
  }

  function hitPaddle(b, nx, ny) {
    // Where it lands on the paddle, plus a hair of scatter: no two hits are identical.
    var off = clamp((b.x - paddle.x) / (paddle.w / 2) + (Math.random() - 0.5) * 0.16, -1, 1);
    b.dry = (b.dry || 0) + 1; // paddle hits since this ball last cleared a dot
    var power = clamp((Math.abs(paddle.v) - POWER_V) / 0.5, 0, 1);
    var hang = (paddle.y - SPACING) / (Math.sqrt(2 * gravity * (paddle.y - SPACING)) / gravity); // px per ms across
    var vx = off * hang * 0.9 + paddle.v * 0.35;             // where it lands and how the paddle moves
    var apex = SPACING * (1.2 + (1 - Math.abs(off)) * 1.5);  // centre hits go highest
    if (power > 0) apex = -SPACING * 3 * power;              // power shots bang off the ceiling
    var left = lit();
    if (left.length && (left.length <= AIM_HELP_BELOW || b.dry > 2) && !power) {
      var t = left[Math.floor(Math.random() * left.length)];
      launch(b, Math.min(apex, t.y - SPACING), 0, t.x, t.y);
      b.vx += (vx - b.vx) * 0.25;
    } else {
      launch(b, apex, vx);
    }
    b.w = -paddle.v / ballR * 0.6 + b.w * 0.3;               // a sliding paddle sets it spinning
    b.power = power;
    squash(b, nx, ny, 1 + power * 0.6);
    paddle.kick = 1 + power;
    combo = 0;
    ripple(b.x, b.y, 0.5 + power);
    if (power > 0 && !reduce) {
      freeze = 45 * power;
      shake = Math.max(shake, 0.35 * power);
      rings.push({ x: b.x, y: b.y, r: ballR * 1.5, t: performance.now(), color: YELLOW });
    }
    sound(power > 0 ? 330 + power * 200 : 220 + Math.abs(off) * 60, 0.07 + power * 0.05);
  }

  function knockOut(d, b, nx, ny) {
    b.dry = 0;
    d.on = false;
    d.pop = 1;
    combo++;
    score += 10 * combo;
    checkRecord();
    ripple(d.x, d.y, 0.8);
    sound(392 * Math.pow(2, Math.min(combo - 1, 12) / 12), 0.09); // climbs a semitone a hit

    if (!reduce) {
      var col = colorAt(d.u);
      for (var i = 0; i < 12; i++) {
        var a = Math.atan2(-ny, -nx) + (Math.random() - 0.5) * 2.4; // spray away from the ball
        var v = 0.05 + Math.random() * 0.22;
        bits.push({ x: d.x, y: d.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1,
          r: 1.2 + Math.random() * dotR * 0.3, g: true, color: col });
      }
      rings.push({ x: d.x, y: d.y, r: dotR, t: performance.now(), color: col });
      bits.push({ x: d.x, y: d.y - dotR - 6, vx: 0, vy: -0.05, life: 1, label: "+" + 10 * combo, pop: 0 });
      // The impact travels: nearby lit dots shudder away from it.
      var reach = SPACING * 4;
      dots.forEach(function (o) {
        if (!o.on) return;
        var x = o.x - d.x, y = o.y - d.y, dist = Math.hypot(x, y);
        if (dist > reach || !dist) return;
        var k = (1 - dist / reach) * 0.09;
        o.vx += x / dist * k;
        o.vy += y / dist * k;
      });
    }

    var left = lit();
    if (!left.length) { finish(true); return; }
    maybeDrop(d);
    if (!left.some(function (o) { return o.digit === d.digit; })) { // a digit cleared: extra ball
      balls.push(newBall(d.x, d.y, -b.vx, -Math.sqrt(gravity * SPACING * 8))); // pops up, then falls
      sound(880, 0.2);
    }
    updateScore();
  }

  /* ------------------------------------------------------------- power-ups */
  // Each falls as a pill like the site's own header pills, and borrows an idea
  // from the site: the Luminescence trio, the yellow accent, liquid glass, the
  // magnetic dot grid, the click ripple.
  var POWERS = {
    trio:   { label: "Trio",   time: 0 },    // splits into three balls, one per palette hue
    boost:  { label: "Boost",  time: 6000 }, // yellow: ploughs through dots without bouncing
    glass:  { label: "Glass",  time: 9000 }, // a wide liquid-glass paddle
    magnet: { label: "Magnet", time: 7000 }, // the ball is drawn to the nearest dot
    ripple: { label: "Ripple", time: 0 }     // a shockwave clears the dots around the ball
  };
  function on(type) { return (active[type] || 0) > clock; }

  function maybeDrop(d) {
    sinceDrop++;
    if (drops.length >= 2 || state !== "playing") return;
    if (sinceDrop < 4 || (sinceDrop < 9 && Math.random() > 0.14)) return;
    var pool = Object.keys(POWERS).filter(function (k) {
      return !(POWERS[k].time && on(k)) && !(k === "trio" && balls.length > 2);
    });
    drops.push({ x: d.x, y: d.y, vx: (Math.random() - 0.5) * 0.06, vy: -0.14, t: 0,
      type: pool[Math.floor(Math.random() * pool.length)], gone: 0 });
    sinceDrop = 0;
    sound(740, 0.06, 0.3);
  }

  function shockwave(x, y) {
    var radius = SPACING * 3.6;
    rings.push({ x: x, y: y, r: radius * 0.3, t: performance.now(), color: colorAt(1), big: true });
    ripple(x, y, 2);
    shake = Math.max(shake, reduce ? 0 : 0.45);
    var fake = { vx: 0, vy: -0.3 };
    dots.filter(function (d) { return d.on && Math.hypot(d.x - x, d.y - y) < radius; })
      .sort(function (a, b) { return Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y); })
      .forEach(function (d) {
        if (state !== "playing" || !d.on) return;
        var dist = Math.hypot(d.x - x, d.y - y) || 1;
        knockOut(d, fake, (x - d.x) / dist, (y - d.y) / dist);
      });
  }

  function collect(p) {
    var kind = POWERS[p.type];
    score += 25;
    checkRecord();
    updateScore();
    bits.push({ x: p.x, y: p.y - 22, vx: 0, vy: -0.06, life: 1, label: kind.label + " +25", pop: 0 });
    rings.push({ x: p.x, y: p.y, r: 14, t: performance.now(), color: powerColor(p.type) });
    paddle.kick = Math.max(paddle.kick, 0.8);
    [660, 880, 1175].forEach(function (f, i) { setTimeout(function () { sound(f, 0.08, 0.4); }, i * 60); });
    if (kind.time) active[p.type] = clock + kind.time;
    if (p.type === "trio" && balls.length) {
      var b = balls[0];
      b.hue = 0;
      [-0.38, 0.38].forEach(function (turn, i) {
        var c = Math.cos(turn), sn = Math.sin(turn);
        var nb = newBall(b.x, b.y, b.vx * c - b.vy * sn, b.vx * sn + b.vy * c);
        if (nb.vy > -0.05) nb.vy = -Math.abs(nb.vy) - 0.15; // new balls head up, not straight down
        nb.hue = i + 1;
        nb.w = b.w;
        balls.push(nb);
      });
    }
    if (p.type === "ripple") (balls.length ? balls.slice() : [{ x: paddle.x, y: paddle.y - 30 }]).forEach(function (b) { shockwave(b.x, b.y); });
  }

  function updateDrops(dt) {
    drops.forEach(function (p) {
      p.t += dt;
      if (p.gone) { p.gone += dt; return; }
      p.vy += gravity * 0.3 * dt;                 // floatier than the ball
      p.vy = Math.min(p.vy, 0.22);
      p.x += (p.vx + Math.sin(p.t / 380) * 0.025) * dt; // a little sway as it falls
      p.y += p.vy * dt;
      p.x = clamp(p.x, 30, width - 30);
      if (p.y > paddle.y - 16 && p.y < paddle.y + 12 && Math.abs(p.x - paddle.x) < paddle.w / 2 + 24) {
        p.gone = 1;
        collect(p);
      } else if (p.y > height + 30) {
        p.gone = 9999;
      }
    });
    drops = drops.filter(function (p) { return p.gone < 260; });
  }

  // One physics step for one ball. Returns false once the ball is lost.
  function stepBall(b, dt) {
    // Gravity, a touch of air drag, and spin curving the path (the Magnus effect).
    var drag = Math.exp(-dt / 9000);
    b.vx = (b.vx + -b.w * b.vy * MAGNUS * dt) * drag;
    b.vy = (b.vy + (gravity + b.w * b.vx * MAGNUS) * dt) * drag;
    var v = Math.hypot(b.vx, b.vy), cap = speed * 2.2;
    if (v > cap) { b.vx *= cap / v; b.vy *= cap / v; }
    if (on("magnet")) { // drawn toward the nearest dot, like the home page's attract field
      var near = null, nd = 300;
      for (var m = 0; m < dots.length; m++) {
        if (!dots[m].on) continue;
        var md = Math.hypot(dots[m].x - b.x, dots[m].y - b.y);
        if (md < nd) { nd = md; near = dots[m]; }
      }
      if (near) {
        var pull = gravity * 2.2 * (1 - nd / 300);
        b.vx += (near.x - b.x) / nd * pull * dt;
        b.vy += (near.y - b.y) / nd * pull * dt;
      }
    }
    b.w *= Math.exp(-dt / 2500);
    b.rot += b.w * dt;
    b.power = Math.max(0, b.power - dt / 900);
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Walls and ceiling: back inside by the overshoot, then bounce.
    var hit;
    if (b.x < ballR) { b.x = 2 * ballR - b.x; hit = bounce(b, 1, 0, E_WALL); squash(b, 1, 0, clamp(hit / speed, 0.2, 0.8)); sound(180, 0.04, 0.25); }
    if (b.x > width - ballR) { b.x = 2 * (width - ballR) - b.x; hit = bounce(b, -1, 0, E_WALL); squash(b, -1, 0, clamp(hit / speed, 0.2, 0.8)); sound(180, 0.04, 0.25); }
    if (b.y < ballR) { b.y = 2 * ballR - b.y; hit = bounce(b, 0, 1, E_CEIL); squash(b, 0, 1, clamp(hit / speed, 0.2, 0.9)); sound(160, 0.05, 0.3); }

    // Paddle: a capsule. Only a ball moving down can hit it.
    var pr = 5, hw = paddle.w / 2 - pr;
    if (b.vy > 0) {
      var cx = clamp(b.x, paddle.x - hw, paddle.x + hw), cy = paddle.y;
      var x = b.x - cx, y = b.y - cy, dist = Math.hypot(x, y);
      if (dist < ballR + pr && b.y < paddle.y + pr) {
        var nx = dist ? x / dist : 0, ny = dist ? y / dist : -1;
        if (ny > -0.2) { nx = 0; ny = -1; } // a graze from the side still sends it up
        b.x = cx + nx * (ballR + pr + 0.1);
        b.y = cy + ny * (ballR + pr + 0.1);
        hitPaddle(b, nx, ny);
      }
    }

    // Dots: the nearest one the ball overlaps, if the ball is moving into it.
    var best = null, hd = Infinity, reach = dotR + ballR;
    var left0 = dots[0].x - SPACING / 2, span = Math.ceil(reach / SPACING); // only the cells near the ball
    var bc = Math.floor((b.x - left0) / SPACING), br = Math.floor(b.y / SPACING);
    for (var rr = Math.max(0, br - span); rr <= Math.min(rows - 1, br + span); rr++)
    for (var cc = Math.max(0, bc - span); cc <= Math.min(cols - 1, bc + span); cc++) {
      var d = dots[rr * cols + cc];
      if (!d.on) continue;
      var ex = b.x - d.x, ey = b.y - d.y;
      if (ex > reach || ex < -reach || ey > reach || ey < -reach) continue;
      var dd = Math.hypot(ex, ey);
      if (dd < reach && dd < hd) { best = d; hd = dd; }
    }
    if (best) {
      var hx = hd ? (b.x - best.x) / hd : 0, hy = hd ? (b.y - best.y) / hd : 1;
      if (on("boost")) { // straight through, no bounce
        knockOut(best, b, hx, hy);
        return b.y <= height + 24;
      }
      b.x = best.x + hx * (reach + 0.1);   // out of the overlap, so it can't hit twice
      b.y = best.y + hy * (reach + 0.1);
      hit = bounce(b, hx, hy, E_DOT);
      if (b.power > 0.3) { b.vx *= 1.05; b.vy *= 1.05; } // a power shot keeps its punch through the first dots
      squash(b, hx, hy, clamp(hit / speed, 0.4, 1));
      knockOut(best, b, hx, hy);
    }
    return b.y <= height + 24;
  }

  // Where a ball resting on the paddle would fly: for the serve guide.
  function serveVelocity(b) {
    var off = clamp((serveAngle() + Math.PI / 2) / 0.45, -1, 1);
    var t = newBall(b.x, b.y, 0, 0);
    launch(t, SPACING * 1.5, off * width * 0.16 / (Math.sqrt(2 * gravity * (b.y - SPACING * 1.5)) / gravity));
    return t;
  }

  function update(dt) {
    if (keys.ArrowLeft) paddle.x -= dt * 0.9;
    if (keys.ArrowRight) paddle.x += dt * 0.9;
    paddle.x = clamp(paddle.x, paddle.w / 2, width - paddle.w / 2);
    paddle.v += ((paddle.x - paddle.last) / dt - paddle.v) * 0.35; // smoothed, px per ms
    paddle.last = paddle.x;

    if (freeze > 0) { freeze -= dt; return; } // the hit-stop: the world holds for a beat
    clock += dt;
    var wide = paddle.base * (on("glass") ? 1.6 : 1);
    paddle.w += (wide - paddle.w) * (1 - Math.pow(0.85, dt / 16));
    paddle.x = clamp(paddle.x, paddle.w / 2, width - paddle.w / 2);
    updateDrops(dt);

    if (serveWait > 0) { // the ball rests on the paddle while the guide shows the serve
      serveWait -= dt;
      var b0 = balls[0];
      b0.x = paddle.x;
      b0.y = paddle.y - ballR - 7;
      if (serveWait <= 0) {
        var sv = serveVelocity(b0);
        b0.vx = sv.vx;
        b0.vy = sv.vy;
        b0.w = -paddle.v / ballR * 0.6;
        squash(b0, 0, -1, 0.7);
        acc = 0;
        sound(330, 0.06, 0.35);
      }
      return;
    }

    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      var live = balls.slice();
      for (var i = 0; i < live.length; i++) {
        if (!stepBall(live[i], STEP)) live[i].lost = true;
        if (state !== "playing") return;
      }
      balls = balls.filter(function (b) { return !b.lost; });
      if (!balls.length) {
        lives--;
        combo = 0;
        shake = reduce ? 0 : 1;
        paddle.sagV += 0.35;
        updateScore();
        if (lives <= 0) { finish(false); return; }
        sound(180, 0.2);
        serve();
        return;
      }
      if (freeze > 0) break;
    }
    balls.forEach(function (b) {
      b.trail.push([b.x, b.y]);
      // Capped by length, not frames, so a fast ball doesn't paint the whole board.
      var len = 0, max = ballR * (on("boost") ? 14 : 9);
      for (var i = b.trail.length - 1; i > 0; i--) {
        len += Math.hypot(b.trail[i][0] - b.trail[i - 1][0], b.trail[i][1] - b.trail[i - 1][1]);
        if (len > max) { b.trail.splice(0, i); break; }
      }
      b.squash *= Math.pow(0.8, dt / 16);
    });
  }

  /* ---------------------------------------------------------------- drawing */
  function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    ctx.fill();
  }

  function tint(c, k) { // k > 0 toward white, k < 0 toward black
    return c.map(function (v) { return k > 0 ? v + (255 - v) * k : v * (1 + k); });
  }

  // A lit dot: soft halo, the colour, light from the top left. Each colour is
  // drawn once into a small image and reused. Ink dots (the final score) use
  // the site's text colour, with a white rim so they read on the painting.
  var sprites = {};
  var litQueue = [];
  var SHADES = 24;
  function sprite(u, ink) {
    var ratio = window.devicePixelRatio || 1;
    var shade = ink ? "ink" : Math.round(clamp(u, 0, 1) * SHADES);
    var key = shade + ":" + dotR + ":" + ratio;
    if (sprites[key]) return sprites[key];
    var base = ink ? [38, 38, 38] : rgbAt(shade / SHADES);
    var r = dotR * 1.4, side = Math.ceil(r * 3) + 4;
    var c = document.createElement("canvas");
    c.width = c.height = side * ratio;
    var g2 = c.getContext("2d");
    g2.scale(ratio, ratio);
    var m = side / 2;
    g2.globalAlpha = ink ? 0.9 : 0.16;
    g2.fillStyle = ink ? "#fff" : css(base);
    g2.beginPath(); g2.arc(m, m, r * (ink ? 1.2 : 1.45), 0, Math.PI * 2); g2.fill();
    g2.globalAlpha = 1;
    var g = g2.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.1, m, m, r);
    g.addColorStop(0, css(tint(base, ink ? 0.22 : 0.38)));
    g.addColorStop(0.55, css(base));
    g.addColorStop(1, css(tint(base, -0.1)));
    g2.fillStyle = g;
    g2.beginPath(); g2.arc(m, m, r, 0, Math.PI * 2); g2.fill();
    sprites[key] = { c: c, side: side, r: r };
    return sprites[key];
  }
  function drawLit(x, y, r, u, ink) {
    var sp = sprite(u, ink), k = r / sp.r, w = sp.side * k;
    ctx.drawImage(sp.c, x - w / 2, y - w / 2, w, w);
  }

  // Grid dots are batched by colour: one path per colour, filled once.
  var batches = {};
  function batch(color, x, y, r) {
    var p = batches[color] || (batches[color] = new Path2D());
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, Math.PI * 2);
  }

  // Springs one dot toward its targets and queues it for drawing. Returns true while moving.
  function drawDot(d, now, dt, ease, pulls) {
    var moving = false;

    if (d.shown < 1) {
      d.shown = clamp((now - born - d.y * 2.2) / 400, 0, 1);
      moving = true;
    }
    if (d.wait > 0) {
      d.wait -= dt;
      moving = true;
      if (d.wait <= 0 && d.launch) { d.dx = d.launch[0]; d.dy = d.launch[1]; d.vx = d.vy = 0; d.launch = null; }
    }

    var size = d.on && d.wait <= 0 && d.shown === 1 ? 1 : 0;
    if (Math.abs(size - d.size) > 0.004) {
      d.size += (size - d.size) * (reduce ? 1 : ease * (size ? 0.9 : 1.7));
      moving = true;
    } else {
      d.size = size;
    }
    if (d.pop > 0) { d.pop = Math.max(0, d.pop - dt / 260); moving = true; }

    var tx = 0, ty = 0, near = 0;
    if (!reduce) {
      for (var p = 0; p < pulls.length; p++) { // lean toward the cursor, or the balls in play
        var px = pulls[p].x - d.x, py = pulls[p].y - d.y;
        if (px > 150 || px < -150 || py > 150 || py < -150) continue;
        var dist = Math.hypot(px, py);
        if (dist >= 150) continue;
        var k = (1 - dist / 150) * (1 - dist / 150);
        near = Math.max(near, k);
        tx += px * k * 0.45;
        ty += py * k * 0.45;
      }
      for (var q = 0; q < ripples.length; q++) {
        var rp = ripples[q];
        var rx = d.x - rp.x, ry = d.y - rp.y;
        var rd = Math.hypot(rx, ry) || 1;
        var age = (now - rp.t) / 1100;
        var edge = (rd - age * 420) / 38;
        if (edge * edge > 9) continue;
        var w = Math.exp(-edge * edge) * (1 - age) * rp.power;
        near = Math.max(near, w);
        tx += rx / rd * w * 16;
        ty += ry / rd * w * 16;
      }
    }
    if (state === "playing" && d.on) { tx *= 0.12; ty *= 0.12; } // targets stay put

    var breathe = 0;
    if (reduce) {
      d.dx = tx; d.dy = ty;
    } else {
      if (d.on || d.size > 0.02 || d.vx || d.vy) {
        // The 404's own dots ride a damped spring: they overshoot a little, then settle.
        d.vx += (tx - d.dx) * 0.0011 * dt;
        d.vy += (ty - d.dy) * 0.0011 * dt;
        var damp = Math.pow(0.8, dt / 16);
        d.vx *= damp;
        d.vy *= damp;
        d.dx += d.vx * dt;
        d.dy += d.vy * dt;
        if (!d.on && d.size <= 0.02 && Math.abs(d.vx) + Math.abs(d.vy) < 0.002) d.vx = d.vy = 0;
      } else {
        // Plain grid dots just ease to where they should be: no overshoot, no memory.
        var k = Math.min(1, ease * 1.6);
        d.dx += (tx - d.dx) * k;
        d.dy += (ty - d.dy) * k;
      }
      if (Math.abs(tx - d.dx) + Math.abs(ty - d.dy) + Math.abs(d.vx) + Math.abs(d.vy) > 0.02) moving = true;
      if (d.size > 0.5 && state !== "playing") breathe = Math.sin(now / 700 - d.u * 5) * 0.04;
    }
    if (Math.abs(near - d.near) > 0.01) moving = true;
    d.near += (near - d.near) * Math.min(1, ease * 1.4);

    var x = d.x + d.dx, y = d.y + d.dy;
    if (d.size > 0.02) {
      var r = ((1 + d.near * 1.6) * d.shown + (dotR - 1) * d.size + d.near * d.size * 2) * (1 + breathe);
      litQueue.push(x, y, r, d.u, d.ink);
      return moving;
    }
    if (d.pop > 0) { // a soft flash where a dot was knocked out
      ctx.fillStyle = "rgba(255,255,255," + (d.pop * 0.85).toFixed(2) + ")";
      circle(x, y, dotR * (1 + (1 - d.pop) * 0.6));
    }
    if (!d.shown) return moving;

    // A grid dot keeps no state of its own: plain at rest, it leans and tints
    // only while the ball (or cursor, or a ripple) is near, then springs back.
    // The painting appears only on a win, as a print halftone: dark areas of
    // the work get big dots, light ones shrink away, blooming from the centre.
    var gr = 1 + d.near * 1.8;
    var color = "#000";
    if (art && bloom) {
      var c = art[d.i];
      var full = 0.6 + c[3] * (SPACING * 0.5 - 0.6);         // the halftone size
      var from = Math.hypot(d.x - width / 2, d.y - height / 2) / Math.max(width, height);
      var stage = easeOut(bloom * 1.7 - from);
      gr += (full - 1) * stage;
      var quiet = d.gap * stage;
      if (quiet) gr *= 1 - 0.82 * quiet;
      var mix = clamp(stage * 1.6, 0, 1), qz = 24;            // black grid dot → the work's colour
      var fade = (quiet || 0) * 0.7; // and toward the page's white
      color = "rgb(" + [0, 1, 2].map(function (j) {
        return Math.round((c[j] * mix * (1 - fade) + 255 * fade) / qz) * qz;
      }).join(",") + ")";
    }
    if (d.near > 0.12 && !bloom) {
      ctx.fillStyle = colorAt(d.x / width);
      circle(x, y, gr * d.shown);
    } else {
      batch(color, x, y, gr * d.shown);
    }
    return moving;
  }

  function drawRings(now) {
    rings = rings.filter(function (r) { return now - r.t < 560; });
    rings.forEach(function (r) {
      var k = (now - r.t) / 560, e = easeOut(k);
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * (1 + e * (r.big ? 3.4 : 1.9)), 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  function drawBits(dt) {
    bits.forEach(function (b) {
      b.life -= dt / (b.big ? 1800 : b.label ? 900 : 700);
      if (b.g) { // particles fall, drag, and bounce once off the paddle's line
        b.vy += 0.0006 * dt;
        b.vx *= Math.pow(0.985, dt / 16);
        if (b.y > paddle.y && b.vy > 0) { b.vy *= -0.35; b.y = paddle.y; }
      }
      if (b.label) b.vy *= Math.pow(0.95, dt / 16);
      if (b.pop !== undefined) b.pop = Math.min(1, b.pop + dt / 240);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    });
    bits = bits.filter(function (b) { return b.life > 0; });
    bits.forEach(function (b) {
      ctx.globalAlpha = Math.max(0, b.life);
      if (b.label) { // pops in with a little overshoot, then floats off
        var sc = 0.6 + 0.4 * easeOut(b.pop) + Math.sin(b.pop * Math.PI) * 0.2;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(sc, sc);
        ctx.fillStyle = DARK;
        ctx.font = "600 " + (b.big ? 26 : 13) + "px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.label, 0, 0);
        ctx.restore();
      } else {
        ctx.fillStyle = b.color;
        circle(b.x, b.y, b.r * (0.35 + 0.65 * b.life));
      }
    });
    ctx.globalAlpha = 1;
  }

  function powerColor(type) {
    return type === "boost" ? YELLOW : type === "magnet" ? colorAt(0) : type === "glass" ? colorAt(0.5)
      : type === "ripple" ? colorAt(1) : DARK;
  }

  var MONO = "11.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  // A pill like the header's "Luminescence" and "SFX" pills: white, hairline, mono label.
  function pill(x, y, type, label, fill) {
    ctx.font = MONO;
    var tw = ctx.measureText(label).width, w = tw + (type === "trio" ? 40 : 30), h = 24;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.strokeStyle = "#e3e3e3";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.stroke();
    if (fill !== undefined) { // time left, as a hairline along the bottom
      ctx.strokeStyle = powerColor(type);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + 10, y + h / 2 - 3);
      ctx.lineTo(x - w / 2 + 10 + (w - 20) * fill, y + h / 2 - 3);
      ctx.stroke();
    }
    var dx = x - w / 2 + 13;
    if (type === "trio") { // three dots, like the Luminescence pill
      for (var i = 0; i < 3; i++) { ctx.fillStyle = colorAt(i / 2); circle(dx + i * 7, y, 3); }
      dx += 14;
    } else {
      ctx.fillStyle = powerColor(type);
      circle(dx, y, 3.5);
      if (type === "boost") { ctx.strokeStyle = DARK; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(dx, y, 3.5, 0, Math.PI * 2); ctx.stroke(); }
    }
    ctx.fillStyle = "#555";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, dx + 9, y + 0.5);
    ctx.textBaseline = "alphabetic";
    return w;
  }

  function drawDrops(now) {
    drops.forEach(function (p) {
      var inT = easeOut(p.t / 260);
      var outT = p.gone ? 1 - p.gone / 260 : 1;
      var sc = (0.6 + 0.4 * inT + Math.sin(clamp(p.t / 260, 0, 1) * Math.PI) * 0.15) * (p.gone ? 1 + (1 - outT) * 0.5 : 1);
      ctx.save();
      ctx.globalAlpha = clamp(outT, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(reduce ? 0 : Math.sin(p.t / 380) * 0.12);
      ctx.scale(sc, sc);
      ctx.fillStyle = "rgba(38,38,38,0.08)"; // a soft shadow, so it floats above the grid
      ctx.beginPath(); ctx.roundRect(-30, -9, 60, 24, 12); ctx.fill();
      pill(0, 0, p.type, POWERS[p.type].label);
      ctx.restore();
    });
  }

  function drawActive() {
    var x = 14;
    Object.keys(POWERS).forEach(function (k) {
      if (!POWERS[k].time || !on(k)) return;
      var left = (active[k] - clock) / POWERS[k].time;
      var blink = active[k] - clock < 1500 && Math.floor(clock / 120) % 2; // about to run out
      ctx.globalAlpha = blink ? 0.45 : 1;
      ctx.font = MONO;
      var w = ctx.measureText(POWERS[k].label).width + 30;
      pill(x + w / 2, 18, k, POWERS[k].label, left);
      ctx.globalAlpha = 1;
      x += w + 6;
    });
  }

  function drawPlayers(now, dt) {
    // Before each serve: the arc the ball will fly, in the grid's own dots.
    if (serveWait > 0 && balls[0] && !reduce) {
      var b0 = balls[0], sv = serveVelocity(b0);
      var fade = clamp(serveWait / 300, 0, 1) * clamp((900 - serveWait) / 200, 0, 1);
      ctx.fillStyle = DARK;
      for (var g = 1; g <= 12; g++) {
        var t = (g + (now / 260) % 1) * 55;
        ctx.globalAlpha = fade * (1 - g / 13) * 0.6;
        circle(b0.x + sv.vx * t, b0.y + sv.vy * t + 0.5 * gravity * t * t, 2);
      }
      ctx.globalAlpha = 1;
    }

    // A shadow on the paddle's line: smaller and fainter the higher the ball flies.
    balls.forEach(function (b) {
      var h = clamp((paddle.y - b.y) / paddle.y, 0, 1);
      ctx.fillStyle = "rgba(38,38,38," + (0.16 * (1 - h * 0.75)).toFixed(3) + ")";
      ctx.beginPath();
      ctx.ellipse(b.x, paddle.y + 7, ballR * (1.5 - h * 0.8), ballR * (0.4 - h * 0.2), 0, 0, Math.PI * 2);
      ctx.fill();
    });

    var boosted = on("boost");
    balls.forEach(function (b) {
      var body = boosted ? YELLOW : b.hue !== undefined ? colorAt(b.hue / 2) : DARK;
      var n = b.trail.length;
      if (!reduce && n > 1) { // a tapered streak, thickest at the ball
        ctx.lineCap = "round";
        ctx.strokeStyle = b.hue !== undefined && !boosted ? body : YELLOW;
        for (var i = 1; i < n; i++) {
          var k = i / n;
          ctx.globalAlpha = k * (boosted ? 0.8 : 0.55);
          ctx.lineWidth = ballR * 2 * (0.12 + 0.88 * k) * (boosted ? 1.3 : 1);
          ctx.beginPath();
          ctx.moveTo(b.trail[i - 1][0], b.trail[i - 1][1]);
          ctx.lineTo(b.trail[i][0], b.trail[i][1]);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (b.power > 0 && !reduce) { // a power shot glows for a moment
        ctx.strokeStyle = YELLOW;
        ctx.globalAlpha = b.power * 0.9;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(b.x, b.y, ballR + 4 + (1 - b.power) * 6, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // Squashed along the line of impact for a moment, then round again.
      var resting = serveWait > 0;
      var sq = reduce ? 0 : Math.min(1.4, b.squash) * 0.38;
      var pulse = resting && !reduce ? Math.sin(now / 150) * 0.05 : 0;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.sqA);
      ctx.scale(1 - sq + pulse, 1 + sq * 0.7 + pulse);
      ctx.fillStyle = body;
      circle(0, 0, ballR);
      if (boosted) { ctx.strokeStyle = DARK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, ballR, 0, Math.PI * 2); ctx.stroke(); }
      ctx.rotate(b.rot - b.sqA); // a seam, so you can see it spin
      ctx.strokeStyle = boosted ? "rgba(38,38,38,0.5)" : "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, ballR * 0.6, -0.9, 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, ballR * 0.6, Math.PI - 0.5, Math.PI + 0.5); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      circle(b.x - ballR * 0.32, b.y - ballR * 0.36, ballR * 0.24);
    });

    // The paddle: kicks down on a hit, sags when a ball is lost, tilts with its speed.
    paddle.kick *= Math.pow(0.85, dt / 16);
    paddle.sagV += -paddle.sag * 0.004 * dt;
    paddle.sagV *= Math.pow(0.86, dt / 16);
    paddle.sag += paddle.sagV * dt / 16;
    var dip = reduce ? 0 : paddle.kick * 4 + paddle.sag * 10;
    var grow = reduce ? 0 : paddle.kick * 10;
    var lean = reduce ? 0 : clamp(paddle.v * 2.5, -3, 3);
    var px = paddle.x, py = paddle.y + dip, hw = paddle.w / 2 + grow / 2 - 5;
    ctx.lineCap = "round";
    if (!reduce && paddle.kick > 0.05) {
      ctx.globalAlpha = paddle.kick * 0.45;
      ctx.lineWidth = 18;
      ctx.strokeStyle = colorAt(clamp(px / width, 0, 1));
      ctx.beginPath();
      ctx.moveTo(px - hw, py + lean);
      ctx.lineTo(px + hw, py - lean);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    var glass = clamp((paddle.w - paddle.base) / (paddle.base * 0.6), 0, 1);
    ctx.lineWidth = 10;
    ctx.strokeStyle = DARK;
    ctx.beginPath();
    ctx.moveTo(px - hw, py + lean);
    ctx.lineTo(px + hw, py - lean);
    ctx.stroke();
    if (glass > 0.02) { // liquid glass: a tinted body with a specular streak, like the site's cards
      ctx.globalAlpha = glass;
      ctx.lineWidth = 8;
      ctx.strokeStyle = colorAt(0.5);
      ctx.beginPath(); ctx.moveTo(px - hw, py + lean); ctx.lineTo(px + hw, py - lean); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      var sh = ((clock / 900) % 1.6) - 0.3; // the sheen slides along it
      ctx.beginPath();
      ctx.moveTo(px - hw * 0.75, py - 1.5 + lean * 0.75);
      ctx.lineTo(px - hw * 0.75 + hw * 1.5 * clamp(sh + 0.25, 0, 1), py - 1.5 + lean * 0.75 - lean * 1.5 * clamp(sh + 0.25, 0, 1));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function frame(now) {
    var dt = clamp(now - lastFrame, 1, 40);
    lastFrame = now;
    if (state === "playing") update(dt);

    ripples = ripples.filter(function (r) { return now - r.t < 1100; });
    var moving = state === "playing" || ripples.length > 0 || bits.length > 0 || rings.length > 0;
    var pulls = balls.length ? balls : pointer ? [pointer] : [];
    var ease = 1 - Math.pow(0.86, dt / 16);

    // The painting blooms on a win.
    if (state === "won") {
      var nb = reduce ? 1 : clamp((now - bloomAt - 200) / 1600, 0, 1);
      if (nb !== bloom) { bloom = nb; moving = true; }
    } else if (bloom) {
      bloom = 0;
    }

    // The score rolls up to its value.
    if (shown !== score) {
      shown = score < shown ? score : Math.min(score, shown + Math.max(1, Math.ceil((score - shown) * (1 - Math.pow(0.82, dt / 16)))));
      scoreEl.textContent = shown;
      if (best > oldBest) bestEl.textContent = Math.max(oldBest, shown);
      moving = true;
    }

    shake *= Math.pow(0.88, dt / 16);
    if (shake < 0.01) shake = 0; else moving = true;
    if (Math.abs(paddle.sag) + Math.abs(paddle.sagV) > 0.002 || paddle.kick > 0.01) moving = true;
    var sx = shake ? Math.sin(now / 18) * shake * 6 : 0;
    var sy = shake ? Math.cos(now / 23) * shake * 3 : 0;

    ctx.clearRect(-20, -20, width + 40, height + 40);
    ctx.save();
    ctx.translate(sx, sy);
    batches = {};
    litQueue.length = 0;
    for (var i = 0; i < dots.length; i++) if (drawDot(dots[i], now, dt, ease, pulls)) moving = true;
    for (var color in batches) { ctx.fillStyle = color; ctx.fill(batches[color]); }
    for (var q = 0; q < litQueue.length; q += 5) drawLit(litQueue[q], litQueue[q + 1], litQueue[q + 2], litQueue[q + 3], litQueue[q + 4]);
    drawRings(now);
    drawBits(dt);
    if (state === "playing" || state === "paused") { drawDrops(now); drawPlayers(now, dt); drawActive(); }
    ctx.restore();

    // Lit dots breathe while the board is at rest; nothing runs in a hidden tab.
    if (!reduce && !document.hidden && state !== "playing") moving = true;
    if (moving) requestAnimationFrame(frame);
    else animating = false;
  }

  // The loop stops when nothing moves; anything that changes the board wakes it.
  function wake() {
    if (animating || !dots.length) return;
    animating = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ input */
  function local(e) {
    var box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  var lastRipple = 0;
  var dragX = null; // last finger position while steering
  window.addEventListener("pointermove", function (e) {
    var p = local(e);
    if (e.pointerType !== "mouse" && !e.isPrimary) return;
    if (state === "playing") {
      if (e.pointerType === "mouse") {
        paddle.x = p.x;
      } else {
        if (dragX !== null) paddle.x = clamp(paddle.x + (p.x - dragX) * TOUCH_GAIN, paddle.w / 2, width - paddle.w / 2);
        dragX = p.x;
      }
    } else if (pointer && p.y < height && e.timeStamp - lastRipple > 140 &&
               Math.hypot(p.x - pointer.x, p.y - pointer.y) > 26) {
      lastRipple = e.timeStamp;
      ripple(p.x, p.y, 0.5);
    }
    pointer = p;
    wake();
  });
  window.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" && e.isPrimary) dragX = local(e).x;
  });
  function lift(e) {
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    pointer = null;
    dragX = null;
    wake();
  }
  window.addEventListener("pointerup", lift);
  window.addEventListener("pointercancel", lift);
  document.documentElement.addEventListener("pointerleave", function () { pointer = null; wake(); });

  board.addEventListener("pointerdown", function (e) {
    var p = local(e);
    if (state === "playing") { if (e.pointerType === "mouse") paddle.x = p.x; }
    else { ripple(p.x, p.y, 1.4); wake(); }
  });
  board.addEventListener("click", function () { if (state !== "playing") toggle(); });
  playEl.addEventListener("click", toggle);

  window.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      keys[e.key] = true;
      if (state === "playing") e.preventDefault();
    } else if (e.key === " " && !e.target.closest("a, button")) {
      e.preventDefault();
      if (!e.repeat) toggle();
    } else if (e.key === "Escape" && (state === "playing" || state === "paused")) {
      reset();
    }
  });
  window.addEventListener("keyup", function (e) { keys[e.key] = false; });
  window.addEventListener("blur", function () { keys = {}; });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state === "playing") toggle();
    if (!document.hidden) wake();
  });

  window.addEventListener("orb-palette-change", syncPalette);

  // Mid-game, ignore small height changes (a wrapped line, a mobile toolbar).
  // A width change rebuilds the board. A height change (a phone's toolbar
  // hiding, a line of text wrapping) mid-game only adds or drops rows at the
  // bottom, so the round carries on.
  function stretch() {
    var ratio = window.devicePixelRatio || 1;
    height = board.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.height = height + "px";
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    var want = Math.floor(height / SPACING), left = dots.length ? dots[0].x - SPACING / 2 : 0;
    while (rows > want && !dots.slice((rows - 1) * cols).some(function (d) { return d.on; })) {
      dots.length -= cols; rows--;
    }
    while (rows < want) {
      for (var c = 0; c < cols; c++) {
        dots.push({ x: left + c * SPACING + SPACING / 2, y: rows * SPACING + SPACING / 2, i: rows * cols + c,
          dx: 0, dy: 0, vx: 0, vy: 0, near: 0, shown: 1, size: 0, pop: 0,
          on: false, ink: false, gap: 0, digit: -1, u: 0, wait: 0, launch: null });
      }
      rows++;
    }
    paddle.y = height - 14;
    sampleArt();
    wake();
  }
  new ResizeObserver(function () {
    if (board.clientWidth !== width || (state === "idle" && board.clientHeight !== height)) build();
    else if (board.clientHeight !== height) stretch();
  }).observe(board);

  byId("nf-game").hidden = false;
  pickWork();
  build();
  syncPalette();
})();
