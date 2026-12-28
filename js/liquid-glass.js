/**
 * Liquid Glass — lightweight interactive glass surfaces.
 *
 * Performance-first: NO WebGL, NO SVG backdrop displacement, NO render loop.
 * The glass look is pure CSS (frosted backdrop + specular highlights). This
 * script only adds cheap touches:
 *   - a cursor-follow sheen by updating --mx/--my CSS variables (rAF-batched)
 *   - a cursor-position 3D tilt on .liquid and .lg-tilt cards (4deg max), and on
 *     bare .lg-tilt-icon images (app icons: no glass frame, a steeper tilt)
 *   - a press/touch ripple on any click (full-page surface layer, luminescence-tinted)
 *
 * Card sheen stays on .liquid only. Sound is handled by sonic.js.
 * Respects prefers-reduced-motion (no sheen, no ripple).
 */
(function () {
  "use strict";

  var mm = window.matchMedia;
  var reduce = mm && mm("(prefers-reduced-motion: reduce)").matches;
  var coarse = mm && mm("(pointer: coarse)").matches;

  var RIPPLE_EXCLUDE = "input, textarea, select, [contenteditable='true']";
  var RIPPLE_MS = 720;
  var TAP_SLOP = 10;          // px a finger may move and still count as a tap
  var PRESS_DELAY_MS = 90;    // a scroll gets this long to move before a card shows as pressed
  var LUMINANCE_INFLUENCE = 1;
  var rippleCore = "255,255,255";
  var TILT_SEL = ".liquid, .lg-tilt, .lg-tilt-icon";
  var MAX_TILT = 4;
  var TILT_PERSPECTIVE = 1000;
  var TILT_FOLLOW = 0.16;
  var TILT_RETURN = 0.14;
  var TILT_EPS = 0.02;
  // Stay active slightly outside the card rect so edge pixels don't flicker.
  var STICKY_PAD = 16;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function smoothAxis(n) {
    var a = clamp(n, -1, 1);
    return a * (2 - Math.abs(a));
  }

  function inRect(x, y, r, pad) {
    var p = pad || 0;
    return (
      x >= r.left - p &&
      x <= r.right + p &&
      y >= r.top - p &&
      y <= r.bottom + p
    );
  }

  function parseHexColor(hex) {
    if (!hex) return [255, 255, 255];
    var h = String(hex).replace("#", "").trim();
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    if (h.length !== 6 || /[^0-9a-f]/i.test(h)) return [255, 255, 255];
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  function syncRippleTint() {
    var lum = window.OrbPalette && window.OrbPalette.base;
    var rgb = parseHexColor(lum);
    var t = LUMINANCE_INFLUENCE;
    var r = Math.round(255 * (1 - t) + rgb[0] * t);
    var g = Math.round(255 * (1 - t) + rgb[1] * t);
    var b = Math.round(255 * (1 - t) + rgb[2] * t);
    rippleCore = r + "," + g + "," + b;
    document.documentElement.style.setProperty("--lg-ripple-core", rippleCore);
  }

  function rippleGradient() {
    return (
      "radial-gradient(circle, rgba(" + rippleCore + ",0.28), rgba(" +
      rippleCore + ",0) 62%)"
    );
  }

  function removeRipple(node, delay) {
    setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, delay);
  }

  function ensureSurfaceLayer() {
    var layer = document.getElementById("lg-click-surface");
    if (layer) return layer;
    layer = document.createElement("div");
    layer.id = "lg-click-surface";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
    return layer;
  }

  function rippleOnSurface(clientX, clientY) {
    if (reduce) return;
    var layer = ensureSurfaceLayer();
    var s = document.createElement("span");
    s.className = "lg-ripple lg-ripple--surface";
    s.style.left = clientX + "px";
    s.style.top = clientY + "px";
    s.style.background = rippleGradient();
    layer.appendChild(s);
    removeRipple(s, RIPPLE_MS);
  }

  function rippleBlocked(e) {
    var t = e.target;
    if (!t || !t.closest) return true;
    if (t.closest("#sonic-toggle")) return true;
    if (t.closest(RIPPLE_EXCLUDE)) return true;
    return false;
  }

  function initRipple() {
    syncRippleTint();
    window.addEventListener("orb-palette-change", syncRippleTint);

    // A mouse click ripples at once. A finger ripples only on a tap, when it
    // lifts without having moved: every scroll starts with a finger down, and
    // a ripple there competes with the scroll (the card stack most of all).
    var down = null;
    document.addEventListener("pointerdown", function (e) {
      if (rippleBlocked(e)) return;
      if (e.pointerType === "mouse") {
        rippleOnSurface(e.clientX, e.clientY);
        return;
      }
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    });
    document.addEventListener("pointerup", function (e) {
      if (!down || e.pointerId !== down.id) return;
      var tap = Math.abs(e.clientX - down.x) < TAP_SLOP &&
        Math.abs(e.clientY - down.y) < TAP_SLOP &&
        e.timeStamp - down.t < 600;
      if (tap) rippleOnSurface(down.x, down.y);
      down = null;
    });
    document.addEventListener("pointercancel", function () { down = null; });
  }

  function setTilt(card, rotateX, rotateY, perspective) {
    if (Math.abs(rotateX) < TILT_EPS && Math.abs(rotateY) < TILT_EPS) {
      card.style.removeProperty("transform");
      return;
    }
    card.style.transform =
      "perspective(" + (perspective || TILT_PERSPECTIVE) + "px) rotateX(" +
      rotateX.toFixed(3) + "deg) rotateY(" + rotateY.toFixed(3) + "deg)";
  }

  // Touch press state, for taps only. The pressed card animates a large
  // shadow, which repaints the card on every frame; a scroll that starts on a
  // card (every scroll through the featured stack) must not trigger it. So it
  // waits a moment after the finger lands, and a finger that moves, or any
  // scroll, drops it.
  var pressReleases = [];
  window.addEventListener("scroll", function () {
    // Any scroll means the touch was not a tap.
    for (var i = 0; i < pressReleases.length; i++) pressReleases[i]();
  }, { passive: true });

  function pressOnTap(card) {
    var timer = 0, x = 0, y = 0;
    function release() {
      if (!timer && !card.classList.contains("lg-active")) return;
      clearTimeout(timer);
      timer = 0;
      card.classList.remove("lg-active");
    }
    pressReleases.push(release);
    card.addEventListener("touchstart", function (e) {
      var t = e.touches[0];
      if (!t || e.touches.length > 1) return release();
      x = t.clientX;
      y = t.clientY;
      clearTimeout(timer);
      timer = setTimeout(function () {
        timer = 0;
        card.classList.add("lg-active");
      }, PRESS_DELAY_MS);
    }, { passive: true });
    card.addEventListener("touchmove", function (e) {
      var t = e.touches[0];
      if (t && Math.abs(t.clientX - x) < TAP_SLOP && Math.abs(t.clientY - y) < TAP_SLOP) return;
      release();
    }, { passive: true });
    card.addEventListener("touchend", release, { passive: true });
    card.addEventListener("touchcancel", release, { passive: true });
  }

  function initCardMotion() {
    var cards = document.querySelectorAll(TILT_SEL);
    if (!cards.length || coarse || reduce) {
      cards.forEach(function (card) {
        pressOnTap(card);
      });
      return;
    }

    var states = [];
    var activeState = null;
    var loopId = 0;

    function needsTick(state) {
      if (state.active) return true;
      return (
        Math.abs(state.curX - state.tgtX) > TILT_EPS ||
        Math.abs(state.curY - state.tgtY) > TILT_EPS
      );
    }

    function scheduleLoop() {
      if (loopId) return;
      loopId = requestAnimationFrame(tick);
    }

    function tick() {
      loopId = 0;
      var running = false;

      states.forEach(function (state) {
        if (!needsTick(state)) return;
        running = true;

        var ease = state.active ? TILT_FOLLOW : TILT_RETURN;
        state.curX = lerp(state.curX, state.tgtX, ease);
        state.curY = lerp(state.curY, state.tgtY, ease);

        if (
          Math.abs(state.curX - state.tgtX) < TILT_EPS &&
          Math.abs(state.curY - state.tgtY) < TILT_EPS
        ) {
          state.curX = state.tgtX;
          state.curY = state.tgtY;
          if (!state.active) state.card.style.removeProperty("will-change");
        }

        setTilt(state.card, state.curX, state.curY, state.perspective);
      });

      if (running) scheduleLoop();
    }

    function updateTarget(state, clientX, clientY) {
      var r = state.card.getBoundingClientRect();
      var w = r.width || 1;
      var h = r.height || 1;
      var mx = clamp(clientX - r.left, 0, w);
      var my = clamp(clientY - r.top, 0, h);
      var nx = smoothAxis((mx / w) * 2 - 1);
      var ny = smoothAxis((my / h) * 2 - 1);
      state.tgtX = -ny * state.maxTilt;
      state.tgtY = nx * state.maxTilt;
      if (state.isLiquid) {
        state.card.style.setProperty("--mx", mx + "px");
        state.card.style.setProperty("--my", my + "px");
      }
    }

    function activate(state) {
      if (state.active) return;
      state.active = true;
      state.card.classList.add("lg-active");
      state.card.style.willChange = "transform";
    }

    function deactivate(state) {
      if (!state.active && state.tgtX === 0 && state.tgtY === 0) return;
      state.active = false;
      state.tgtX = 0;
      state.tgtY = 0;
      state.card.classList.remove("lg-active");
      scheduleLoop();
    }

    function findCardAt(x, y) {
      var hit = document.elementFromPoint(x, y);
      if (!hit || !hit.closest) return null;
      var card = hit.closest(TILT_SEL);
      if (!card) return null;
      var r = card.getBoundingClientRect();
      if (!inRect(x, y, r, 0)) return null;
      for (var i = 0; i < states.length; i++) {
        if (states[i].card === card) return states[i];
      }
      return null;
    }

    function onPointerMove(e) {
      // Hover tilt follows a mouse or pen. A finger (on a device that also has
      // a fine pointer) gets the tap-only press state from pressOnTap instead.
      if (e.pointerType === "touch") return;
      var x = e.clientX;
      var y = e.clientY;

      if (activeState) {
        var rect = activeState.card.getBoundingClientRect();
        // Another card (or a stack "scroll back" overlay) sits above this one
        // under the pointer — hand hover over instead of keeping the covered card live.
        var hit = document.elementFromPoint(x, y);
        var hitCard = hit && hit.closest ? hit.closest(TILT_SEL) : null;
        var covered =
          (hitCard && hitCard !== activeState.card) ||
          (hit && hit.closest && hit.closest(".featured-stack__back"));
        if (!covered && inRect(x, y, rect, STICKY_PAD)) {
          updateTarget(activeState, x, y);
          scheduleLoop();
          return;
        }
        deactivate(activeState);
        activeState = null;
      }

      var next = findCardAt(x, y);
      if (!next) return;
      activeState = next;
      activate(next);
      updateTarget(next, x, y);
      scheduleLoop();
    }

    function releaseAll() {
      if (activeState) {
        deactivate(activeState);
        activeState = null;
      }
    }

    // The featured-work stack can cover a card without a pointer move. Let
    // its scroll handler release the same state path as pointer leave, so the
    // tilt eases home instead of snapping its transform back to zero.
    document.addEventListener("featured-stack-covered", function (e) {
      var card = e.detail && e.detail.card;
      if (!card) return;

      for (var i = 0; i < states.length; i++) {
        if (states[i].card !== card) continue;
        if (activeState === states[i]) activeState = null;
        deactivate(states[i]);
        break;
      }
    });

    cards.forEach(function (card) {
      // A small element needs a steeper angle and a closer eye for the same
      // tilt to read: data-tilt-max (deg) and data-tilt-perspective (px).
      states.push({
        card: card,
        maxTilt: parseFloat(card.getAttribute("data-tilt-max")) || MAX_TILT,
        perspective: parseFloat(card.getAttribute("data-tilt-perspective")) || TILT_PERSPECTIVE,
        isLiquid: card.classList.contains("liquid"),
        active: false,
        curX: 0,
        curY: 0,
        tgtX: 0,
        tgtY: 0
      });

      pressOnTap(card);
    });

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerdown", onPointerMove, { passive: true });
    window.addEventListener("blur", releaseAll);
    document.addEventListener("pointerout", function (e) {
      if (!e.relatedTarget) releaseAll();
    });
  }

  function init() {
    initCardMotion();
    initRipple();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
