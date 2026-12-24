/* Navigation. One canvas, one active slide, progressive steps.
   Keys: Right / Space / PageDown / Enter next · Left / PageUp / Backspace back · Home / End · R replay.
   Click on the canvas advances; swipe on touch. Hash: #/slide-id, #/slide-id/step, #n (1-based).
   Events: p27:slidechange {el, fromEl, index, id, step, steps}, p27:stepchange (same detail), p27:key (cancelable). */
(function (w, d) {
  "use strict";

  var P = w.P27;
  var slides = [];
  var cur = -1;
  var step = 0;
  var stage, deck, live, bar, counter;
  var modal = null;

  function read() {
    slides = P.$$("#deck > .slide").map(function (el, i) {
      var steps = 0;
      P.$$("[data-step]", el).forEach(function (s) {
        steps = Math.max(steps, P.int(s.getAttribute("data-step"), 0));
      });
      var h = P.$("h1, h2, h3", el);
      var n = P.$(".notes", el);
      return {
        el: el,
        index: i,
        id: el.id,
        steps: steps,
        budget: P.int(el.getAttribute("data-budget"), 60),
        tone: el.getAttribute("data-tone") || "lav",
        title: el.getAttribute("data-title") || (h ? h.textContent.replace(/\s+/g, " ").trim() : el.id),
        notes: n ? n.textContent.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim() : "",
      };
    });
  }

  /* Fit inside the visible viewport, clear of notches and the home indicator. */
  function fit() {
    var vv = w.visualViewport;
    var W = vv ? vv.width : w.innerWidth;
    var H = vv ? vv.height : w.innerHeight;
    var sf = d.getElementById("p27-safe");
    if (sf) {
      var cs = w.getComputedStyle(sf);
      W -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      H -= (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    }
    var k = Math.min(W / 1280, H / 720);
    /* Laptops fill the window. Past 1.25x (about 1600 x 900) growth eases off, so large monitors
       get more air around the slide instead of oversized type. */
    if (k > 1.25) k = 1.25 + (k - 1.25) * 0.72;
    deck.style.setProperty("--k", k.toFixed(4));
  }

  function detail(fromEl) {
    var s = slides[cur];
    return { el: s.el, fromEl: fromEl || null, index: cur, id: s.id, step: step, steps: s.steps, total: slides.length };
  }

  function paintSteps() {
    var s = slides[cur];
    P.$$("[data-step]", s.el).forEach(function (e) {
      e.classList.toggle("is-on", P.int(e.getAttribute("data-step"), 0) <= step);
    });
    for (var i = 1; i <= Math.max(s.steps, 1); i++) s.el.classList.toggle("st-" + i, step >= i);
  }

  function hash() {
    var s = slides[cur];
    var h = "#/" + s.id + (step ? "/" + step : "");
    if (w.location.hash !== h) w.history.replaceState(w.history.state, "", h);
  }

  function chrome() {
    if (bar) bar.style.transform = "scaleX(" + ((cur + 1) / slides.length).toFixed(4) + ")";
    if (counter) counter.textContent = P.pad(cur + 1) + " / " + P.pad(slides.length);
  }

  /* Restart the entrance animations of the active slide. */
  function play(el) {
    el.classList.remove("is-play");
    void el.offsetWidth;
    el.classList.add("is-play");
  }

  function go(i, st, opts) {
    opts = opts || {};
    if (!slides.length) return;
    i = Math.max(0, Math.min(slides.length - 1, i));
    var s = slides[i];
    st = Math.max(0, Math.min(s.steps, st == null ? 0 : st));
    var fromEl = cur >= 0 && cur !== i ? slides[cur].el : null;
    if (i === cur && !opts.force) {
      if (st !== step) {
        step = st;
        paintSteps();
        hash();
        P.emit("p27:stepchange", detail());
        P.announce("Step " + step + " of " + s.steps);
      }
      return;
    }
    if (fromEl) fromEl.classList.remove("is-active", "is-play");
    cur = i;
    step = st;
    slides.forEach(function (x) {
      x.el.setAttribute("aria-hidden", x.index === i ? "false" : "true");
      if (x.index !== i) x.el.setAttribute("inert", "");
      else x.el.removeAttribute("inert");
    });
    stage.setAttribute("data-tone", s.tone);
    s.el.classList.add("is-active");
    paintSteps();
    play(s.el);
    hash();
    chrome();
    P.emit("p27:slidechange", detail(fromEl));
    P.announce("Slide " + (i + 1) + " of " + slides.length + ": " + s.title);
  }

  function next() {
    var s = slides[cur];
    if (step < s.steps) go(cur, step + 1);
    else if (cur < slides.length - 1) go(cur + 1, 0);
  }
  function prev() {
    if (step > 0) go(cur, step - 1);
    else if (cur > 0) go(cur - 1, slides[cur - 1].steps);
  }

  function fromHash() {
    var h = w.location.hash;
    var m = h.match(/^#\/([a-z][a-z0-9-]*)(?:\/(\d+))?$/);
    if (m) {
      for (var i = 0; i < slides.length; i++) if (slides[i].id === m[1]) return [i, P.int(m[2], 0)];
    }
    m = h.match(/^#(\d+)$/);
    if (m) return [P.int(m[1], 1) - 1, 0];
    return null;
  }

  function onKey(e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    var ev = P.emit("p27:key", { key: e.key, event: e }, true);
    if (ev.defaultPrevented) {
      e.preventDefault();
      return;
    }
    if (modal) return;
    var k = e.key;
    if (k === "ArrowRight" || k === " " || k === "PageDown" || k === "Enter") next();
    else if (k === "ArrowLeft" || k === "PageUp" || k === "Backspace") prev();
    else if (k === "Home") go(0, 0);
    else if (k === "End") go(slides.length - 1, 0);
    else if (k === "r" || k === "R") replay();
    else return;
    e.preventDefault();
  }

  function replay() {
    go(cur, 0, { force: true });
  }

  var touch = null;
  function onTouchStart(e) {
    if (e.touches.length === 1) touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  function onTouchEnd(e) {
    if (!touch || modal) return;
    var dx = e.changedTouches[0].clientX - touch.x;
    var dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else prev();
    }
  }
  function onClick(e) {
    if (modal) return;
    if (e.target.closest("a, button, input, [data-noclick]")) return;
    if (w.getSelection && String(w.getSelection())) return;
    if (e.clientX < w.innerWidth * 0.2) prev();
    else next();
  }

  P.announce = function (msg) {
    if (!live) return;
    live.textContent = "";
    w.setTimeout(function () {
      live.textContent = msg;
    }, 30);
  };

  P.nav = {
    init: function () {
      stage = d.getElementById("stage");
      deck = d.getElementById("deck");
      live = d.getElementById("p27-live");
      bar = d.getElementById("p27-bar");
      counter = d.getElementById("p27-counter");
      read();
      fit();
      w.addEventListener("resize", fit);
      if (w.visualViewport) w.visualViewport.addEventListener("resize", fit);
      d.addEventListener("keydown", onKey);
      stage.addEventListener("click", onClick);
      stage.addEventListener("touchstart", onTouchStart, { passive: true });
      stage.addEventListener("touchend", onTouchEnd);
      w.addEventListener("hashchange", function () {
        var t = fromHash();
        if (t) go(t[0], t[1]);
      });
    },
    start: function () {
      var t = fromHash() || [0, 0];
      go(t[0], t[1], { force: true });
    },
  };

  P.go = function (i, st) {
    go(i, st);
  };
  P.next = next;
  P.prev = prev;
  P.replay = replay;
  P.getSlides = function () {
    return slides.slice();
  };
  P.getFlow = P.getSlides;
  P.setModal = function (el) {
    modal = el || null;
  };
  P.state = function () {
    var s = slides[cur];
    if (!s) return {};
    return { id: s.id, index: cur, total: slides.length, step: step, steps: s.steps, notes: s.notes, budget: s.budget, title: s.title };
  };
})(window, document);
