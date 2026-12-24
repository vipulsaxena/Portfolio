/**
 * Clear the 404 — the game on 404.html.
 *
 * The page's dot grid (the same 22 px field as the home hero) secretly holds
 * one of the featured projects, painted dot by dot. A ball and paddle knock
 * out the dots that spell 404; every dot cleared brings the painting closer to
 * the surface. Clear them all and the grid blooms into the full painting with
 * your score written across it.
 *
 * Physics run on a fixed 240 Hz step with circle collisions resolved out of
 * overlap, so a fast ball never tunnels through a dot. The paddle is a
 * capsule: where the ball lands sets the angle, how fast the paddle moves
 * adds spin.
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

  // The featured work, as on the home page. Small copies: only one colour per dot is read.
  var WORKS = [
    { id: "raisin", name: "Raisin", href: "/raisin.html" },
    { id: "olx", name: "OLX", href: "/olx.html" },
    { id: "n26", name: "N26", href: "/n26.html" },
    { id: "gomart", name: "GoMart", href: "/gomart.html" },
    { id: "goplay", name: "GoPlay", href: "/goplay.html" }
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
  var speed = 0.34;          // px per ms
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
  var cleared = 0;
  var reveal = 0;            // 0 hidden … 1 the painting at full strength (eased)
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

  function ripple(x, y, power) {
    if (reduce) return;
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
    for (var i = 0; i < cols * rows; i++) {
      var r = px[i * 4], gn = px[i * 4 + 1], b = px[i * 4 + 2];
      var ink = 1 - (0.2126 * r + 0.7152 * gn + 0.0722 * b) / 255; // how dark: the halftone size
      art.push([r, gn, b, Math.pow(ink, 0.8)]);
    }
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
          if (ink) { // clear a margin in the painting around the score, like type knocked out of a print
            for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
              var nr = row0 + r * step + oy, nc = col + ox;
              if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) dots[nr * cols + nc].gap = 1;
            }
          }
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
    paddle.w = Math.max(84, width * 0.13);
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
    cleared = 0;
    bloom = 0;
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
    balls.push({ x: paddle.x, y: paddle.y - ballR - 7, vx: 0, vy: -speed, spin: 0, trail: [], squash: 0, sqA: 0 });
    serveWait = reduce ? 450 : 900;
  }

  function start() {
    clearRound();
    total404 = spell("404", true);
    speed = dotR === 14 ? 0.62 : width >= 440 ? 0.4 : 0.33;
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
  function setSpeed(b, s) {
    var len = Math.hypot(b.vx, b.vy) || 1;
    b.vx = b.vx / len * s;
    b.vy = b.vy / len * s;
  }

  // Keeps a ball from settling into a near-horizontal loop.
  function keepClimbing(b) {
    var min = speed * 0.28;
    if (Math.abs(b.vy) < min) {
      b.vy = b.vy < 0 ? -min : min;
      b.vx = (b.vx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, speed * speed - min * min));
    }
  }

  function squash(b, nx, ny, amount) {
    b.squash = Math.max(b.squash, amount);
    b.sqA = Math.atan2(ny, nx);
  }

  function knockOut(d, b, nx, ny) {
    d.on = false;
    d.pop = 1;
    cleared++;
    combo++;
    score += 10 * combo;
    checkRecord();
    speed *= 1.005;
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
    if (!left.some(function (o) { return o.digit === d.digit; })) { // a digit cleared: extra ball
      balls.push({ x: d.x, y: d.y, vx: -b.vx, vy: Math.abs(b.vy), spin: 0, trail: [], squash: 0, sqA: 0 });
      sound(880, 0.2);
    }
    updateScore();
  }

  function hitPaddle(b, nx, ny) {
    var off = clamp((b.x - paddle.x) / (paddle.w / 2), -1, 1);
    var a = -Math.PI / 2 + off * 1.0;              // where it lands sets the angle
    var left = lit();
    if (left.length && left.length <= AIM_HELP_BELOW) {
      var t = left[Math.floor(Math.random() * left.length)];
      a += (Math.atan2(t.y - b.y, t.x - b.x) - a) * 0.6;
    }
    b.vx = Math.cos(a) * speed + paddle.v * 0.22;  // a moving paddle drags the ball along
    b.vy = Math.sin(a) * speed;
    setSpeed(b, speed);
    keepClimbing(b);
    b.spin = clamp(paddle.v * 0.0011, -0.0016, 0.0016); // and sets it curving
    squash(b, nx, ny, 1);
    paddle.kick = 1;
    combo = 0;
    ripple(b.x, b.y, 0.5);
    sound(220 + Math.abs(off) * 60, 0.07);
  }

  // One physics step for one ball. Returns false once the ball is lost.
  function stepBall(b, dt) {
    // Spin curves the path and fades, like a ball losing its english.
    if (b.spin) {
      var s = b.spin * dt, c = Math.cos(s), sn = Math.sin(s);
      var vx = b.vx * c - b.vy * sn;
      b.vy = b.vx * sn + b.vy * c;
      b.vx = vx;
      b.spin *= Math.exp(-dt / 700);
      if (Math.abs(b.spin) < 1e-6) b.spin = 0;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Walls: reflect, and put the ball back by the distance it overshot.
    if (b.x < ballR) { b.x = 2 * ballR - b.x; b.vx = Math.abs(b.vx); b.spin *= -0.5; squash(b, 1, 0, 0.6); sound(180, 0.04, 0.25); }
    if (b.x > width - ballR) { b.x = 2 * (width - ballR) - b.x; b.vx = -Math.abs(b.vx); b.spin *= -0.5; squash(b, -1, 0, 0.6); sound(180, 0.04, 0.25); }
    if (b.y < ballR) { b.y = 2 * ballR - b.y; b.vy = Math.abs(b.vy); squash(b, 0, 1, 0.6); sound(180, 0.04, 0.25); }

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
    var hit = null, hd = Infinity, reach = dotR + ballR;
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      if (!d.on) continue;
      var ex = b.x - d.x, ey = b.y - d.y;
      if (ex > reach || ex < -reach || ey > reach || ey < -reach) continue;
      var dd = Math.hypot(ex, ey);
      if (dd < reach && dd < hd) { hit = d; hd = dd; }
    }
    if (hit) {
      var hx = hd ? (b.x - hit.x) / hd : 0, hy = hd ? (b.y - hit.y) / hd : 1;
      var into = b.vx * hx + b.vy * hy;
      if (into < 0) { b.vx -= 2 * into * hx; b.vy -= 2 * into * hy; }
      b.x = hit.x + hx * (reach + 0.1);   // out of the overlap, so it can't hit twice
      b.y = hit.y + hy * (reach + 0.1);
      keepClimbing(b);
      setSpeed(b, speed);
      squash(b, hx, hy, 0.8);
      knockOut(hit, b, hx, hy);
    }
    return b.y <= height + 24;
  }

  function update(dt) {
    if (keys.ArrowLeft) paddle.x -= dt * 0.9;
    if (keys.ArrowRight) paddle.x += dt * 0.9;
    paddle.x = clamp(paddle.x, paddle.w / 2, width - paddle.w / 2);
    paddle.v += ((paddle.x - paddle.last) / dt - paddle.v) * 0.35; // smoothed, px per ms
    paddle.last = paddle.x;

    if (serveWait > 0) { // the ball rests on the paddle while the aim guide shows the serve
      serveWait -= dt;
      var b0 = balls[0];
      b0.x = paddle.x;
      b0.y = paddle.y - ballR - 7;
      if (serveWait <= 0) {
        var a = serveAngle();
        b0.vx = Math.cos(a) * speed;
        b0.vy = Math.sin(a) * speed;
        b0.spin = clamp(paddle.v * 0.0011, -0.0016, 0.0016);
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
    }
    balls.forEach(function (b) {
      b.trail.push([b.x, b.y]);
      if (b.trail.length > 18) b.trail.shift();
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
      // A damped spring: dots overshoot a little, then settle.
      d.vx += (tx - d.dx) * 0.0011 * dt;
      d.vy += (ty - d.dy) * 0.0011 * dt;
      var damp = Math.pow(0.8, dt / 16);
      d.vx *= damp;
      d.vy *= damp;
      d.dx += d.vx * dt;
      d.dy += d.vy * dt;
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

    // The painting, as a print halftone: dark areas of the work get big dots,
    // light ones shrink away. It surfaces as the 404 clears, and blooms on a win.
    var gr = 1 + d.near * 1.8;
    var color = "#000";
    if (art) {
      var c = art[d.i];
      var full = 0.6 + c[3] * (SPACING * 0.5 - 0.6);         // the halftone size
      var stage = reveal * 0.35;                              // how far play has brought it up
      if (bloom) {
        var from = Math.hypot(d.x - width / 2, d.y - height / 2) / Math.max(width, height);
        stage = Math.max(stage, easeOut(bloom * 1.7 - from));
      }
      gr += (full - 1) * stage;
      if (d.gap) gr *= 1 - 0.8 * stage;
      var mix = clamp(stage * 1.6, 0, 1), qz = 24;            // black grid dot → the work's colour
      color = "rgb(" + Math.round(c[0] * mix / qz) * qz + "," + Math.round(c[1] * mix / qz) * qz + "," + Math.round(c[2] * mix / qz) * qz + ")";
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
      ctx.arc(r.x, r.y, r.r * (1 + e * 1.9), 0, Math.PI * 2);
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

  function drawPlayers(now, dt) {
    // Before each serve: the path the ball will take, in the grid's own dots.
    if (serveWait > 0 && balls[0] && !reduce) {
      var a = serveAngle(), b0 = balls[0];
      var fade = clamp(serveWait / 300, 0, 1) * clamp((900 - serveWait) / 200, 0, 1);
      ctx.fillStyle = DARK;
      for (var g = 1; g <= 9; g++) {
        var dd = g * 18 + ((now / 14) % 18);
        ctx.globalAlpha = fade * (1 - g / 10) * 0.6;
        circle(b0.x + Math.cos(a) * dd, b0.y + Math.sin(a) * dd, 2);
      }
      ctx.globalAlpha = 1;
    }

    balls.forEach(function (b) {
      var n = b.trail.length;
      if (!reduce && n > 1) { // a tapered streak, thickest at the ball
        ctx.lineCap = "round";
        ctx.strokeStyle = YELLOW;
        for (var i = 1; i < n; i++) {
          var k = i / n;
          ctx.globalAlpha = k * 0.55;
          ctx.lineWidth = ballR * 2 * (0.12 + 0.88 * k);
          ctx.beginPath();
          ctx.moveTo(b.trail[i - 1][0], b.trail[i - 1][1]);
          ctx.lineTo(b.trail[i][0], b.trail[i][1]);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      // Squashed along the line of impact for a moment, then round again.
      var resting = serveWait > 0;
      var sq = reduce ? 0 : b.squash * 0.38;
      var pulse = resting && !reduce ? Math.sin(now / 150) * 0.05 : 0;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.sqA);
      ctx.scale(1 - sq + pulse, 1 + sq * 0.7 + pulse);
      ctx.fillStyle = DARK;
      circle(0, 0, ballR);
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
    ctx.lineWidth = 10;
    ctx.strokeStyle = DARK;
    ctx.beginPath();
    ctx.moveTo(px - hw, py + lean);
    ctx.lineTo(px + hw, py - lean);
    ctx.stroke();
  }

  function frame(now) {
    var dt = clamp(now - lastFrame, 1, 40);
    lastFrame = now;
    if (state === "playing") update(dt);

    ripples = ripples.filter(function (r) { return now - r.t < 1100; });
    var moving = state === "playing" || ripples.length > 0 || bits.length > 0 || rings.length > 0;
    var pulls = balls.length ? balls : pointer ? [pointer] : [];
    var ease = 1 - Math.pow(0.86, dt / 16);

    // The painting surfaces as the 404 clears, and blooms on a win.
    var target = state === "won" ? 1 : total404 ? cleared / total404 : 0;
    if (Math.abs(target - reveal) > 0.002) { reveal += (target - reveal) * (reduce ? 1 : ease * 0.5); moving = true; }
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
    if (state === "playing" || state === "paused") drawPlayers(now, dt);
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
  new ResizeObserver(function () {
    var slack = state === "idle" ? 1 : 60;
    if (board.clientWidth !== width || Math.abs(board.clientHeight - height) > slack) build();
  }).observe(board);

  byId("nf-game").hidden = false;
  pickWork();
  build();
  syncPalette();
})();
