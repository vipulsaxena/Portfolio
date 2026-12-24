/**
 * Clear the 404 — the game on 404.html.
 *
 * A dot grid spells 404. Knock its dots out with a ball and paddle and they
 * regrow as 200 (the HTTP code for "OK"). Colours follow the Luminescence
 * palette published by js/custom.js; sounds go through js/sonic.js and so
 * respect the site-wide SFX setting.
 */
(function () {
  "use strict";

  if (document.documentElement.style.visibility === "hidden") return; // following a /f/ link

  var SPACING = 22;
  var BALLS = 3;
  var BEST_KEY = "clear404Best";
  var AIM_HELP_BELOW = 14; // steer returns toward a dot once this few remain
  var DARK = "#262626";
  var YELLOW = "#ffda08";

  var LARGE = {
    0: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    2: ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    4: ["10001", "10001", "10001", "11111", "00001", "00001", "00001"]
  };
  var SMALL = {
    0: ["111", "101", "101", "101", "111"],
    2: ["111", "001", "111", "100", "111"],
    4: ["101", "101", "111", "001", "001"]
  };

  var TEXT = {
    idle: ["Nothing here", "This page moved, or never existed. Clear the 404 while you’re here?", "Play"],
    playing: ["Clear the 404", "Move to steer. Clear a digit to win an extra ball.", "Pause"],
    paused: ["Paused", "The 404 can wait.", "Resume"]
  };

  // Fingers drag from anywhere on screen, so they never have to cover the paddle.
  var TOUCH_GAIN = 1.3;
  if (window.matchMedia("(pointer: coarse)").matches) {
    TEXT.playing[1] = "Drag anywhere to steer. Clear a digit to win an extra ball.";
  }

  function byId(id) { return document.getElementById(id); }
  var board = document.querySelector(".board");
  var canvas = document.querySelector(".board__dots");
  var ctx = canvas.getContext("2d");
  var titleEl = byId("nf-title");
  var textEl = byId("nf-text");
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
  var speed = 0.34; // px per ms
  var balls = [];
  var paddle = { x: 0, y: 0, w: 90 };
  var serveWait = 0;
  var lives = BALLS;
  var score = 0;
  var combo = 0;
  var best = 0;
  var oldBest = 0; // high score when this round began
  var pointer = null;
  var keys = {};
  var ripples = [];
  var bits = [];
  var animating = false;
  var lastFrame = 0;
  var born = performance.now();

  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (e) {}

  /* ---------------------------------------------------------------- helpers */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function sound(freq, dur) {
    if (window.Sonic) window.Sonic.tone(freq, dur || 0.08, "sine", 0.5, null, true);
  }

  function ripple(x, y, power) {
    if (reduce) return;
    ripples.push({ x: x, y: y, power: power || 1, t: performance.now() });
    if (ripples.length > 8) ripples.shift();
  }

  // Colour at u (0–1) across the three palette stops.
  function colorAt(u) {
    var f = clamp(u, 0, 1) * 2;
    var i = Math.min(1, Math.floor(f));
    var a = palette[i];
    var b = palette[i + 1];
    return "rgb(" + a.map(function (v, c) { return Math.round(v + (b[c] - v) * (f - i)); }) + ")";
  }

  function syncPalette() {
    var p = window.OrbPalette;
    if (!p || !p.colors || p.colors.length < 3) return;
    palette = p.colors.slice(0, 3).map(function (hex) {
      return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); });
    });
    wake();
  }

  function lit() { return dots.filter(function (d) { return d.on; }); }

  /* ------------------------------------------------------------------ board */
  // Light the dots that spell `word`, centred on the grid.
  function spell(word, now) {
    var large = width >= 820 && height >= 430;
    var step = large || (width >= 520 && height >= 320) ? 2 : 1;
    var detailed = large || (step === 1 && width >= 440 && height >= 220); // sideways phones
    var glyphs = detailed ? LARGE : SMALL;
    var glyphW = detailed ? 5 : 3;
    var glyphH = detailed ? 7 : 5;
    var gap = detailed ? 2 : 1;
    var total = glyphW * 3 + gap * 2;
    var col0 = (cols - ((total - 1) * step + 1)) / 2;
    var row0 = Math.max(1, Math.round((rows - glyphH * step) * 0.24));

    dotR = step === 2 ? 14 : 8;
    ballR = step === 2 ? 8 : 6;
    dots.forEach(function (d) { d.on = false; });

    word.split("").forEach(function (ch, digit) {
      glyphs[ch].forEach(function (line, r) {
        line.split("").forEach(function (bit, c) {
          if (bit !== "1") return;
          var at = digit * (glyphW + gap) + c;
          var d = dots[(row0 + r * step) * cols + col0 + at * step];
          d.on = true;
          d.digit = digit;
          d.u = at / (total - 1);
          d.wait = reduce || now ? 0 : at * 28 + Math.random() * 180;
        });
      });
    });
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
          dx: 0, dy: 0, near: 0,      // eased offset and influence
          shown: reduce ? 1 : 0,      // intro fade
          size: 0,                    // 0 grid dot … 1 lit dot
          on: false, digit: -1, u: 0, wait: 0
        });
      }
    }
    paddle.w = Math.max(84, width * 0.13);
    paddle.x = width / 2;
    paddle.y = height - 14;
    reset();
  }

  /* ------------------------------------------------------------- game state */
  function show(title, text, action) {
    titleEl.textContent = title;
    textEl.textContent = text;
    playEl.textContent = action;
    document.body.classList.toggle("is-playing", state === "playing");
  }

  function setState(next) {
    state = next;
    if (TEXT[next]) show.apply(null, TEXT[next]);
  }

  function updateScore() {
    scoreEl.textContent = score;
    ballsEl.textContent = lives;
    bestEl.textContent = best;
    recordEl.classList.toggle("is-new", best > oldBest);
  }

  // Saved the moment it's broken, so quitting or closing the tab keeps it.
  function checkRecord() {
    if (score <= best) return;
    var justBroken = best === oldBest && oldBest > 0;
    best = score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {}
    if (!justBroken) return;
    bits.push({ x: width / 2, y: height * 0.68, vx: 0, vy: -0.012, life: 1, label: "New high score!", big: true });
    ripple(width / 2, height * 0.68, 1.2);
    sound(988, 0.25);
  }

  function clearRound() {
    balls = [];
    bits = [];
    score = 0;
    combo = 0;
    lives = BALLS;
    oldBest = best;
    updateScore();
  }

  function reset() {
    clearRound();
    spell("404");
    setState("idle");
    wake();
  }

  function serve() {
    var a = -Math.PI / 2 + (Math.random() - 0.5) * 0.7;
    balls.push({ x: paddle.x, y: paddle.y - ballR - 7, vx: Math.cos(a), vy: Math.sin(a), trail: [] });
    serveWait = 450;
  }

  function start() {
    clearRound();
    spell("404", true);
    speed = dotR === 14 ? 0.68 : width >= 440 ? 0.42 : 0.34;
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
      spell("200");
      show(newBest ? "You win! New high score" : "You win!",
        "404 is now 200 OK. The page is still missing, though.", "Play again");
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
  function knockOut(d, ball) {
    d.on = false;
    combo++;
    score += 10 * combo;
    checkRecord();
    speed *= 1.006;
    ripple(d.x, d.y, 0.8);
    sound(380 + Math.min(combo, 14) * 55);

    if (!reduce) {
      for (var i = 0; i < 7; i++) {
        var a = Math.random() * Math.PI * 2;
        var v = 0.05 + Math.random() * 0.2;
        bits.push({ x: d.x, y: d.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color: colorAt(d.u) });
      }
      if (combo > 1) bits.push({ x: d.x, y: d.y - dotR, vx: 0, vy: -0.03, life: 1, label: "×" + combo });
    }

    var left = lit();
    if (!left.length) { finish(true); return; }
    if (!left.some(function (o) { return o.digit === d.digit; })) {
      balls.push({ x: d.x, y: d.y, vx: -ball.vx, vy: Math.abs(ball.vy), trail: [] });
      sound(880, 0.2);
    }
    updateScore();
  }

  function hitPaddle(b) {
    var a = -Math.PI / 2 + clamp((b.x - paddle.x) / (paddle.w / 2), -1, 1) * 1.05;
    var left = lit();
    if (left.length <= AIM_HELP_BELOW) {
      var t = left[Math.floor(Math.random() * left.length)];
      a += (Math.atan2(t.y - b.y, t.x - b.x) - a) * 0.75;
    }
    b.vx = Math.cos(a);
    b.vy = Math.sin(a);
    b.y = paddle.y - 5 - ballR;
    combo = 0;
    ripple(b.x, b.y, 0.5);
    sound(240);
  }

  function hitDots(b) {
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      if (!d.on) continue;
      var x = b.x - d.x;
      var y = b.y - d.y;
      var dist = Math.hypot(x, y);
      if (dist >= dotR + ballR) continue;

      var nx = dist ? x / dist : 0;
      var ny = dist ? y / dist : 1;
      var into = b.vx * nx + b.vy * ny;
      if (into < 0) { b.vx -= 2 * into * nx; b.vy -= 2 * into * ny; }
      if (Math.abs(b.vy) < 0.22) { // never let the ball get stuck going sideways
        b.vy = b.vy < 0 ? -0.22 : 0.22;
        var len = Math.hypot(b.vx, b.vy);
        b.vx /= len;
        b.vy /= len;
      }
      knockOut(d, b);
      return;
    }
  }

  function moveBall(b, dist) {
    b.x += b.vx * dist;
    b.y += b.vy * dist;
    if (b.x < ballR) { b.x = ballR; b.vx = Math.abs(b.vx); }
    if (b.x > width - ballR) { b.x = width - ballR; b.vx = -Math.abs(b.vx); }
    if (b.y < ballR) { b.y = ballR; b.vy = Math.abs(b.vy); }
    if (b.vy > 0 && b.y + ballR >= paddle.y - 5 && b.y < paddle.y + 6 &&
        Math.abs(b.x - paddle.x) < paddle.w / 2 + ballR) hitPaddle(b);
    hitDots(b);
  }

  function update(dt) {
    if (keys.ArrowLeft) paddle.x -= dt * 0.9;
    if (keys.ArrowRight) paddle.x += dt * 0.9;
    paddle.x = clamp(paddle.x, paddle.w / 2, width - paddle.w / 2);

    if (serveWait > 0) { // ball rests on the paddle before each serve
      serveWait -= dt;
      balls[0].x = paddle.x;
      balls[0].y = paddle.y - ballR - 7;
      return;
    }

    // Small steps, so a fast ball can't pass through a dot.
    var steps = Math.ceil(dt * speed / 4);
    for (var s = 0; s < steps; s++) {
      var live = balls.slice();
      for (var i = 0; i < live.length; i++) {
        moveBall(live[i], dt * speed / steps);
        if (state !== "playing") return;
      }
      balls = balls.filter(function (b) { return b.y <= height + 20; });
      if (!balls.length) {
        lives--;
        combo = 0;
        updateScore();
        if (lives <= 0) { finish(false); return; }
        sound(180, 0.2);
        serve();
        return;
      }
    }
    balls.forEach(function (b) {
      b.trail.push([b.x, b.y]);
      if (b.trail.length > 10) b.trail.shift();
    });
  }

  /* ---------------------------------------------------------------- drawing */
  function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    ctx.fill();
  }

  // Eases one dot toward its targets and draws it. Returns true while moving.
  function drawDot(d, now, dt, ease, pulls) {
    var moving = false;

    if (d.shown < 1) {
      d.shown = clamp((now - born - d.y * 2.2) / 400, 0, 1);
      moving = true;
    }
    if (d.wait > 0) { d.wait -= dt; moving = true; }

    var size = d.on && d.wait <= 0 && d.shown === 1 ? 1 : 0;
    if (Math.abs(size - d.size) > 0.004) {
      d.size += (size - d.size) * (reduce ? 1 : ease * 1.1);
      moving = true;
    } else {
      d.size = size;
    }

    var tx = 0;
    var ty = 0;
    var near = 0;
    if (!reduce) {
      pulls.forEach(function (p) { // lean toward the cursor, or the balls in play
        var x = p.x - d.x;
        var y = p.y - d.y;
        var dist = Math.hypot(x, y);
        if (dist >= 130) return;
        var k = (1 - dist / 130) * (1 - dist / 130);
        near = Math.max(near, k);
        tx += x * k * 0.45;
        ty += y * k * 0.45;
      });
      ripples.forEach(function (r) {
        var x = d.x - r.x;
        var y = d.y - r.y;
        var dist = Math.hypot(x, y) || 1;
        var age = (now - r.t) / 1100;
        var edge = (dist - age * 420) / 38;
        var w = Math.exp(-edge * edge) * (1 - age) * r.power;
        near = Math.max(near, w);
        tx += x / dist * w * 16;
        ty += y / dist * w * 16;
      });
    }
    if (state === "playing" && d.on) { tx *= 0.12; ty *= 0.12; } // targets stay put

    var follow = Math.min(1, ease * 1.4);
    if (Math.abs(tx - d.dx) + Math.abs(ty - d.dy) + Math.abs(near - d.near) > 0.03) moving = true;
    d.dx += (tx - d.dx) * follow;
    d.dy += (ty - d.dy) * follow;
    d.near += (near - d.near) * follow;

    ctx.fillStyle = d.size > 0.02 ? colorAt(d.u) : d.near > 0.12 ? colorAt(d.x / width) : "#000";
    circle(d.x + d.dx, d.y + d.dy, (1 + d.near * 1.6) * d.shown + (dotR - 1) * d.size + d.near * d.size * 2);
    return moving;
  }

  function drawBits(dt) {
    bits.forEach(function (b) {
      b.life -= dt / (b.big ? 1800 : b.label ? 800 : 550);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    });
    bits = bits.filter(function (b) { return b.life > 0; });
    bits.forEach(function (b) {
      ctx.globalAlpha = b.life;
      if (b.label) {
        ctx.fillStyle = DARK;
        ctx.font = "600 " + (b.big ? 26 : 14) + "px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.label, b.x, b.y);
      } else {
        ctx.fillStyle = b.color;
        circle(b.x, b.y, 3 * b.life + 0.5);
      }
    });
    ctx.globalAlpha = 1;
  }

  function drawPlayers() {
    balls.forEach(function (b) {
      if (!reduce) {
        ctx.fillStyle = YELLOW;
        b.trail.forEach(function (t, i) {
          ctx.globalAlpha = i / 22;
          circle(t[0], t[1], ballR * (0.4 + i / 18));
        });
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = DARK;
      circle(b.x, b.y, ballR);
    });
    ctx.lineCap = "round";
    ctx.lineWidth = 10;
    ctx.strokeStyle = DARK;
    ctx.beginPath();
    ctx.moveTo(paddle.x - paddle.w / 2 + 5, paddle.y);
    ctx.lineTo(paddle.x + paddle.w / 2 - 5, paddle.y);
    ctx.stroke();
  }

  function frame(now) {
    var dt = clamp(now - lastFrame, 1, 40);
    lastFrame = now;
    if (state === "playing") update(dt);

    ripples = ripples.filter(function (r) { return now - r.t < 1100; });
    var moving = state === "playing" || ripples.length > 0 || bits.length > 0;
    var pulls = balls.length ? balls : pointer ? [pointer] : [];
    var ease = 1 - Math.pow(0.86, dt / 16);

    ctx.clearRect(0, 0, width, height);
    dots.forEach(function (d) { if (drawDot(d, now, dt, ease, pulls)) moving = true; });
    drawBits(dt);
    if (state === "playing" || state === "paused") drawPlayers();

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
  });

  window.addEventListener("orb-palette-change", syncPalette);

  // Mid-game, ignore small height changes (a wrapped line, a mobile toolbar).
  new ResizeObserver(function () {
    var slack = state === "idle" ? 1 : 60;
    if (board.clientWidth !== width || Math.abs(board.clientHeight - height) > slack) build();
  }).observe(board);

  byId("nf-game").hidden = false;
  build();
  syncPalette();
})();
