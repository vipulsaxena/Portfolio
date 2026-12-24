/* Motion. A sampled spring for CSS, plus scripted effects declared in slide markup:
     data-fx="count"   data-to data-dec data-dur data-t           number counts up (en-US grouping)
     data-fx="ring"    data-parts="a,b,c" data-colors data-t      ring segments sweep in, with gaps and round caps
     data-fx="ruler"   data-to (0-1) data-dur data-t               ticks light up to a point; labels drop in
     data-fx="coins"   data-gap data-t                             children pop in one by one
     data-fx="bar"     data-to (0-1) data-dur data-t               scaleX from 0
     data-fx="regroup"                                             the conflict list regroups by risk
     data-fx="swipe"   data-to (0-100) data-t                      before/after divider moves
     data-fx="cycle"   data-gap data-t                             one .fr frame at a time; the slide's .cyc-l labels follow
   An effect runs when its step is reached: data-fx-step, else the closest [data-step], else 0 (on entry).
   Reduced motion: every effect jumps to its end state. */
(function (w, d) {
  "use strict";

  var P = w.P27;
  var timers = [];
  var rafs = [];

  /* Damped spring sampled into CSS linear(). Runs at boot so the gate can use it too. */
  function spring(k, c) {
    var x = 0;
    var v = 0;
    var pts = [];
    var dt = 1 / 240;
    for (var i = 0; i < 300; i++) {
      var a = -k * (x - 1) - c * v;
      v += a * dt;
      x += v * dt;
      if (i % 4 === 0) pts.push(+x.toFixed(4));
    }
    pts.push(1);
    return "linear(" + pts.join(",") + ")";
  }
  try {
    if (w.CSS && CSS.supports("animation-timing-function", "linear(0, 1)")) {
      d.documentElement.style.setProperty("--spring", spring(160, 18));
    }
  } catch (e) {}

  var reduce = function () {
    return P.reduceMotion();
  };
  var eo = function (t) {
    return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
  };
  function at(ms, fn) {
    if (reduce() || !ms) fn();
    else timers.push(w.setTimeout(fn, ms));
  }
  function tween(dur, fn, delay) {
    at(delay || 0, function () {
      if (reduce()) {
        fn(1);
        return;
      }
      var t0 = w.performance.now();
      (function tick() {
        var t = Math.min(1, (w.performance.now() - t0) / dur);
        fn(eo(t));
        if (t < 1) rafs.push(w.requestAnimationFrame(tick));
      })();
    });
  }
  function stop() {
    timers.forEach(w.clearTimeout);
    rafs.forEach(w.cancelAnimationFrame);
    timers = [];
    rafs = [];
  }
  var fmt = function (v, dec) {
    return v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };
  var num = function (el, k, dflt) {
    var v = parseFloat(el.getAttribute(k));
    return isNaN(v) ? dflt : v;
  };

  /* ---- ring ---- */
  function ring(svg, parts, p) {
    var C = 2 * Math.PI * 56;
    var sw = 15;
    var gap = parts.length > 1 ? 7 : 0;
    var start = 0;
    P.$$(".sg", svg).forEach(function (el, i) {
      var len = (parts[i] || 0) * C;
      var vis = Math.min(Math.max(p * C - start, 0), len) - gap;
      var v = Math.max(0, vis - sw);
      el.style.opacity = vis > 1 ? 1 : 0;
      el.style.strokeDasharray = Math.max(v, 0.01) + " " + C;
      el.style.strokeDashoffset = String(-(start + sw / 2));
      start += len;
    });
  }

  var FX = {
    count: {
      reset: function (el) {
        el.textContent = fmt(0, num(el, "data-dec", 0));
      },
      run: function (el) {
        var to = num(el, "data-to", 0);
        var dec = num(el, "data-dec", 0);
        tween(
          num(el, "data-dur", 1800),
          function (e) {
            el.textContent = fmt(e * to, dec);
          },
          num(el, "data-t", 0)
        );
      },
    },
    ring: {
      parts: function (el) {
        return (el.getAttribute("data-parts") || "1").split(",").map(parseFloat);
      },
      reset: function (el) {
        ring(el, FX.ring.parts(el), 0);
      },
      run: function (el) {
        var parts = FX.ring.parts(el);
        tween(
          num(el, "data-dur", 2100),
          function (e) {
            ring(el, parts, e);
          },
          num(el, "data-t", 0)
        );
      },
    },
    ruler: {
      reset: function (el) {
        P.$$(":scope > i", el).forEach(function (t) {
          t.classList.remove("is-on", "is-head");
        });
      },
      run: function (el) {
        var ticks = P.$$(":scope > i", el);
        var to = num(el, "data-to", 1);
        var last = Math.round(to * (ticks.length - 1));
        tween(
          num(el, "data-dur", 1800),
          function (e) {
            var on = Math.round(e * last);
            ticks.forEach(function (t, j) {
              t.classList.toggle("is-on", j <= on);
              t.classList.toggle("is-head", j === on);
            });
          },
          num(el, "data-t", 0)
        );
      },
    },
    coins: {
      reset: function (el) {
        P.$$(":scope > *", el).forEach(function (c) {
          c.classList.remove("is-on");
        });
      },
      run: function (el) {
        var gap = num(el, "data-gap", 110);
        var t = num(el, "data-t", 0);
        P.$$(":scope > *", el).forEach(function (c, i) {
          at(t + i * gap, function () {
            c.classList.add("is-on");
          });
        });
      },
    },
    bar: {
      reset: function (el) {
        el.style.transform = "scaleX(0)";
      },
      run: function (el) {
        var to = num(el, "data-to", 1);
        tween(
          num(el, "data-dur", 1200),
          function (e) {
            el.style.transform = "scaleX(" + (e * to).toFixed(4) + ")";
          },
          num(el, "data-t", 0)
        );
      },
    },
    regroup: {
      rows: function (el) {
        return P.$$(".row", el);
      },
      reset: function (el) {
        el.classList.remove("is-grouped");
        FX.regroup.rows(el).forEach(function (r, i) {
          r.style.transform = "translateY(" + i * 74 + "px)";
        });
        P.$$(".grp", el).forEach(function (g) {
          g.style.transform = "translateY(0)";
        });
        P.$(".end", el).style.transform = "translateY(" + 5 * 74 + "px)";
      },
      run: function (el) {
        var rows = FX.regroup.rows(el);
        at(num(el, "data-t", 0), function () {
          el.classList.add("is-grouped");
          var y = 0;
          ["sav", "inv", "ret"].forEach(function (c) {
            P.$('.grp[data-g="' + c + '"]', el).style.transform = "translateY(" + (y + 8) + "px)";
            y += 44;
            rows
              .filter(function (r) {
                return r.getAttribute("data-c") === c;
              })
              .sort(function (a, b) {
                return a.getAttribute("data-k") - b.getAttribute("data-k");
              })
              .forEach(function (r) {
                r.style.transform = "translateY(" + y + "px)";
                y += 74;
              });
            y += 20;
          });
          P.$(".end", el).style.transform = "translateY(" + (y - 20) + "px)";
        });
      },
    },
    cycle: {
      parts: function (el) {
        var s = el.closest(".slide");
        return { fr: P.$$(":scope > .fr", el), lb: P.$$(".cyc-l > li", s) };
      },
      show: function (el, i) {
        var p = FX.cycle.parts(el);
        p.fr.forEach(function (f, j) {
          f.classList.toggle("is-cur", j === i);
        });
        p.lb.forEach(function (l, j) {
          l.classList.toggle("is-cur", j === i);
        });
      },
      reset: function (el) {
        FX.cycle.show(el, 0);
      },
      run: function (el) {
        if (reduce()) return;
        var n = FX.cycle.parts(el).fr.length;
        var gap = num(el, "data-gap", 2600);
        var i = 0;
        function next() {
          i = (i + 1) % n;
          FX.cycle.show(el, i);
          timers.push(w.setTimeout(next, gap));
        }
        timers.push(w.setTimeout(next, num(el, "data-t", 0) + gap));
      },
    },
    swipe: {
      reset: function (el) {
        el.style.setProperty("--x", el.getAttribute("data-from") || "50");
      },
      run: function (el) {
        var from = num(el, "data-from", 50);
        var to = num(el, "data-to", 0);
        tween(
          num(el, "data-dur", 1400),
          function (e) {
            el.style.setProperty("--x", (from + (to - from) * e).toFixed(2));
            if (e === 1) revealed(el);
          },
          num(el, "data-t", 0)
        );
      },
    },
  };

  /* A video marked data-play-after="swipe" waits for the reveal: it starts when the divider
     comes to rest, or on release if someone drags before that. */
  function revealed(el) {
    P.$$('video[data-play-after="swipe"]', el).forEach(function (v) {
      if (v.paused && !v.ended && !v.currentTime) P.playVideo(v);
    });
  }

  function stepOf(el) {
    if (el.hasAttribute("data-fx-step")) return P.int(el.getAttribute("data-fx-step"), 0);
    var s = el.closest("[data-step]");
    return s ? P.int(s.getAttribute("data-step"), 0) : 0;
  }
  function each(root, fn) {
    P.$$("[data-fx]", root).forEach(function (el) {
      var f = FX[el.getAttribute("data-fx")];
      if (f) fn(el, f, stepOf(el));
    });
  }

  /* Before/after: drag to compare. Pointer only; the presenter's click step also sweeps it. */
  function bindSwipe() {
    P.$$('[data-fx="swipe"]').forEach(function (el) {
      var on = false;
      function set(e) {
        var r = el.getBoundingClientRect();
        var x = ((e.clientX - r.left) / r.width) * 100;
        el.style.setProperty("--x", Math.max(0, Math.min(100, x)).toFixed(2));
      }
      el.addEventListener("pointerdown", function (e) {
        on = true;
        stop();
        el.setPointerCapture(e.pointerId);
        set(e);
      });
      el.addEventListener("pointermove", function (e) {
        if (on) set(e);
      });
      el.addEventListener("pointerup", function () {
        on = false;
        revealed(el);
      });
      el.addEventListener("pointercancel", function () {
        on = false;
        revealed(el);
      });
      el.addEventListener("click", function (e) {
        e.stopPropagation();
      });
    });
  }

  P.register("motion", function () {
    bindSwipe();
    P.on("p27:slidechange", function (e) {
      var s = e.detail;
      stop();
      if (s.fromEl) each(s.fromEl, function (el, f) {
        f.reset(el);
      });
      each(s.el, function (el, f, st) {
        f.reset(el);
        if (st <= s.step) f.run(el);
      });
    });
    P.on("p27:stepchange", function (e) {
      var s = e.detail;
      each(s.el, function (el, f, st) {
        if (st > s.step) f.reset(el);
        else if (st === s.step) {
          f.reset(el);
          f.run(el);
        }
      });
    });
  });
})(window, document);
