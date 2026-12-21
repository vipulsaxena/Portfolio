/* Nav: slides, steps, depth filter, hash routing, keys, ledger strip, announcements.
   Slide attrs: id, data-depth (30|45|60 = minimum depth that shows it), data-budget (seconds at depth 45),
   data-call (1-6), data-appendix ("promoted" puts it in the flow from its depth), data-ledger (done|future|n).
   Step attrs: data-step[="n"] (same n = revealed together; empty = next number), data-d (minimum depth). */
(function (w, d) {
  "use strict";

  var P = w.P27;
  var DEPTHS = [30, 45, 60];
  var mq = w.matchMedia("(min-width:56rem) and (min-aspect-ratio:1/1)");

  var body, deck, stage, live, ledgerEl, segs, curEl, totEl, counterEl;
  var all = [];
  var byId = {};
  var flow = [];
  var cur = null;
  var step = 0;
  var depth = 45;
  var stepsAll = false;
  var returnTo = null;
  var modal = 0;
  var liveT = 0;
  var started = false;

  /* ---------- model ---------- */
  function inFlow(m) {
    return m.depth <= depth && (!m.appendix || m.promoted);
  }
  function hiddenByDepth(el, root) {
    for (var n = el; n && n !== root; n = n.parentElement) {
      var v = P.int(n.getAttribute("data-d"), 0);
      if (v > depth || n.hidden) return true;
    }
    return false;
  }
  function calcSteps(m) {
    var last = 0;
    var map = {};
    P.$$("[data-step]", m.el).forEach(function (el) {
      if (hiddenByDepth(el, m.el)) return;
      var v = parseFloat(el.getAttribute("data-step"));
      if (isNaN(v)) v = last + 1;
      last = Math.max(last, v);
      (map[v] = map[v] || []).push(el);
    });
    m.steps = Object.keys(map)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      })
      .map(function (k) {
        map[k].forEach(function (el, i) {
          el.style.setProperty("--i", i);
        });
        return map[k];
      });
  }
  function calcFlow() {
    flow = all.filter(inFlow);
    var apx = all.filter(function (m) {
      return m.appendix;
    });
    all.forEach(function (m) {
      var f = flow.indexOf(m);
      if (f >= 0) m.el.setAttribute("aria-label", f + 1 + " of " + flow.length);
      else if (m.appendix) m.el.setAttribute("aria-label", "Appendix " + (apx.indexOf(m) + 1) + " of " + apx.length);
      else m.el.removeAttribute("aria-label");
      calcSteps(m);
    });
  }
  function N(m) {
    return m.steps.length;
  }
  function headline(m) {
    var h = P.$("[data-headline], h1, h2, h3", m.el);
    return h ? h.textContent.replace(/\s+/g, " ").trim() : m.id;
  }
  function notes(m) {
    var n = P.$(".notes", m.el);
    return n ? n.textContent.trim() : "";
  }
  function pub(m) {
    var f = flow.indexOf(m);
    return {
      el: m.el,
      id: m.id,
      index: f,
      domIndex: m.i,
      call: m.call,
      depth: m.depth,
      budget: m.budget,
      appendix: m.appendix,
      inFlow: f >= 0,
      steps: N(m),
      headline: headline(m),
      notes: notes(m),
    };
  }
  function state() {
    var m = cur;
    var s = m ? pub(m) : {};
    s.step = step;
    s.total = flow.length;
    s.depth = depth;
    return s;
  }

  /* ---------- painting ---------- */
  function showAllSteps() {
    return stepsAll || !mq.matches;
  }
  function paint(m, n, instant) {
    var shown = showAllSteps() ? N(m) : n;
    if (instant) m.el.classList.add("is-instant");
    m.steps.forEach(function (g, k) {
      g.forEach(function (el) {
        el.classList.toggle("is-in", k < shown);
      });
    });
    if (instant) {
      w.requestAnimationFrame(function () {
        w.requestAnimationFrame(function () {
          m.el.classList.remove("is-instant");
        });
      });
    }
  }
  function ledgerState(m, k) {
    if (m.appendix) return "future";
    var c = m.cs;
    if (c === "done" || c === "future") return c;
    return k < c ? "done" : k === c ? "cur" : "future";
  }
  function chrome(m) {
    var f = flow.indexOf(m);
    segs.forEach(function (a, i) {
      var s = ledgerState(m, i + 1);
      a.setAttribute("data-s", s);
      if (s === "cur") a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
    ledgerEl.setAttribute("data-mode", m.appendix ? "appendix" : "main");
    stage.classList.toggle("is-ink", m.el.classList.contains("slide--ink"));
    if (f >= 0 || !m.appendix) {
      curEl.textContent = P.pad(f + 1);
      totEl.textContent = P.pad(flow.length);
    } else {
      var apx = all.filter(function (x) {
        return x.appendix;
      });
      curEl.textContent = "A" + (apx.indexOf(m) + 1);
      totEl.textContent = "A" + apx.length;
    }
    body.setAttribute("data-slide", m.id);
    if (m.call != null) body.setAttribute("data-call", m.call);
    else body.removeAttribute("data-call");
  }
  function announce(msg) {
    w.clearTimeout(liveT);
    liveT = w.setTimeout(function () {
      live.textContent = msg;
    }, 250);
  }
  P.announce = announce;

  function hashFor(m, st) {
    return "#/" + m.id + (st > 0 ? "/" + st : "");
  }
  function writeHash() {
    var h = hashFor(cur, step);
    if (w.location.hash === h) return;
    try {
      w.history.replaceState(w.history.state, "", w.location.pathname + w.location.search + h);
    } catch (e) {}
  }

  function commit(changed, from) {
    var m = cur;
    chrome(m);
    writeHash();
    var s = state();
    var hl = s.headline;
    if (changed) {
      d.title = s.index >= 0 ? s.index + 1 + " · " + hl + " — Six calls" : hl + " — Six calls";
      announce(
        (m.appendix && s.index < 0 ? "Appendix slide" : "Slide " + (s.index + 1) + " of " + flow.length) +
          ": " +
          hl +
          (m.call ? ". Call " + m.call + " of 6." : "")
      );
      s.from = from ? from.id : null;
      s.fromEl = from ? from.el : null;
      P.emit("p27:slidechange", s);
    } else {
      var g = m.steps[step - 1];
      var lbl = g && g[0].getAttribute("data-step-label");
      announce("Step " + step + " of " + N(m) + (lbl ? ": " + lbl : ""));
      P.emit("p27:stepchange", s);
    }
  }

  function show(m, st, instant) {
    var prev = cur;
    var changed = prev !== m;
    if (changed) {
      if (prev) prev.el.classList.remove("is-active");
      cur = m;
      if (inFlow(m)) returnTo = null;
      else if (prev && inFlow(prev)) returnTo = prev;
    }
    step = st;
    paint(m, st, changed || instant);
    if (changed) {
      m.el.classList.add("is-active");
      if (!mq.matches && started && m.el.scrollIntoView) m.el.scrollIntoView({ block: "start" });
    }
    commit(changed, changed ? prev : null);
  }

  function setStep(k) {
    paint(cur, k, false);
    step = k;
    commit(false);
    return true;
  }

  /* ---------- moves ---------- */
  function listFor(m) {
    return inFlow(m)
      ? flow
      : all.filter(function (x) {
          return x.appendix;
        });
  }
  function advance(dir, full) {
    var list = listFor(cur);
    var t = list[list.indexOf(cur) + dir];
    if (!t) {
      if (dir < 0 && returnTo && !inFlow(cur)) {
        show(returnTo, N(returnTo));
        return true;
      }
      return false;
    }
    show(t, dir < 0 || full ? N(t) : 0);
    return true;
  }
  function next(full) {
    if (!cur) return false;
    if (!full && step < N(cur)) return setStep(step + 1);
    return advance(1, full);
  }
  function prev(full) {
    if (!cur) return false;
    if (!full && step > 0) return setStep(step - 1);
    return advance(-1, true);
  }

  function setDepth(v, o) {
    v = P.int(v, 0);
    if (DEPTHS.indexOf(v) < 0) return false;
    var changed = v !== depth;
    depth = v;
    P.store("p27.depth", String(v));
    body.setAttribute("data-p27-depth", v);
    calcFlow();
    P.$$("[data-set-depth]").forEach(function (b) {
      var on = P.int(b.getAttribute("data-set-depth"), 0) === v;
      b.setAttribute(b.getAttribute("role") === "radio" ? "aria-checked" : "aria-pressed", String(on));
    });
    if (cur && !(o && o.noShow)) {
      var t = cur;
      if (!inFlow(cur) && !cur.appendix) {
        t = null;
        for (var i = 0; i < flow.length && flow[i].i < cur.i; i++) t = flow[i];
        t = t || flow[0];
      }
      if (t) show(t, t === cur ? Math.min(step, N(t)) : N(t), true);
    }
    if (changed) P.emit("p27:depthchange", { depth: v, total: flow.length });
    return true;
  }

  function parse(h) {
    h = String(h || "").replace(/^#\/?/, "");
    if (!h) return null;
    var p = h.split("/");
    var m = /^\d+$/.test(p[0]) ? flow[P.int(p[0], 0) - 1] : byId[p[0]];
    return m ? { m: m, st: P.int(p[1], 0) } : null;
  }
  function jump(r, o) {
    if (!r || !r.m) return false;
    var m = r.m;
    if (!inFlow(m) && !m.appendix) setDepth(m.depth, { noShow: true });
    var st = o && o.step === "all" ? N(m) : Math.max(0, Math.min(N(m), o && o.step != null ? o.step : r.st));
    show(m, st, o && o.instant);
    return true;
  }
  function go(t, o) {
    if (typeof t === "number") return jump({ m: flow[t], st: 0 }, o);
    if (t && t.id) t = t.id;
    return jump(byId[t] ? { m: byId[t], st: 0 } : parse(t), o);
  }

  /* ---------- keys ---------- */
  function onKey(e) {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    var tag = t && t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
    var ev = P.emit("p27:key", { key: e.key, shift: e.shiftKey, event: e }, true);
    if (ev.defaultPrevented || modal > 0) return;
    var k = e.key;
    var inGroup = t && t.closest && t.closest('[role="radiogroup"],[role="listbox"],[role="tablist"],[role="slider"]');
    var inCtl = t && t.closest && t.closest("a[href],button,summary,[role=button],video[controls]");
    var f = e.shiftKey;
    var ok = false;
    if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown") {
      if (inGroup && k !== "PageDown") return;
      ok = next(f);
    } else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") {
      if (inGroup && k !== "PageUp") return;
      ok = prev(f);
    } else if (k === " " || k === "Enter") {
      if (inCtl) return;
      ok = f && k === " " ? prev() : next();
    } else if (k === "Backspace") {
      ok = prev();
    } else if (k === "Home") {
      ok = go(0);
    } else if (k === "End") {
      ok = go(flow.length - 1, { step: "all" });
    } else return;
    e.preventDefault();
    return ok;
  }

  /* ---------- init / start ---------- */
  function init() {
    body = d.body;
    deck = d.getElementById("deck");
    stage = d.getElementById("stage");
    live = d.getElementById("p27-live");
    ledgerEl = d.getElementById("ledger");
    segs = P.$$("[data-call-link]", ledgerEl);
    curEl = d.getElementById("p27-cur");
    totEl = d.getElementById("p27-tot");
    counterEl = d.getElementById("p27-counter");
    stepsAll = P.params.get("steps") === "all";
    if (stepsAll) body.classList.add("steps-all");

    var seen = false;
    all = P.$$(".slide", deck).map(function (el, i) {
      var apx = el.hasAttribute("data-appendix") || el.classList.contains("slide--appendix");
      var m = {
        el: el,
        id: el.id,
        i: i,
        call: el.hasAttribute("data-call") ? P.int(el.getAttribute("data-call"), null) : null,
        depth: P.int(el.getAttribute("data-depth"), 30),
        budget: P.int(el.getAttribute("data-budget"), 0),
        appendix: apx,
        promoted: el.getAttribute("data-appendix") === "promoted",
        steps: [],
      };
      var lg = el.getAttribute("data-ledger");
      if (lg === "done" || lg === "future") m.cs = lg;
      else if (P.int(lg, 0)) m.cs = P.int(lg, 0);
      else if (m.call >= 1 && m.call <= 6 && !apx) {
        m.cs = m.call;
        seen = true;
      } else m.cs = seen && !apx ? "done" : "future";
      P.$$(".mk, .mk--full", el).forEach(function (x) {
        if (!x.closest("[data-step]")) x.classList.add("mk-free");
      });
      byId[el.id] = m;
      return m;
    });

    segs.forEach(function (a, i) {
      for (var j = 0; j < all.length; j++) {
        if (all[j].call === i + 1 && !all[j].appendix) {
          a.setAttribute("href", "#/" + all[j].id);
          return;
        }
      }
    });

    var qd = P.int(P.params.get("d"), 0);
    var sd = P.int(P.store("p27.depth"), 0);
    depth = DEPTHS.indexOf(qd) >= 0 ? qd : DEPTHS.indexOf(sd) >= 0 ? sd : 45;
    body.setAttribute("data-p27-depth", depth);
    calcFlow();
    setDepth(depth, { noShow: true });

    d.addEventListener("keydown", onKey);
    d.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-set-depth]");
      if (b) setDepth(b.getAttribute("data-set-depth"));
    });
    w.addEventListener("hashchange", function () {
      var r = parse(w.location.hash);
      if (!r || (r.m === cur && r.st === step)) return;
      jump(r);
      var a = d.activeElement;
      if (a && a !== body && a !== deck && deck) deck.focus({ preventScroll: true });
    });
    mq.addEventListener("change", function () {
      if (cur) paint(cur, step, true);
    });
    w.addEventListener("beforeprint", function () {
      all.forEach(function (m) {
        paint(m, N(m), true);
      });
    });
    w.addEventListener("afterprint", function () {
      if (cur) paint(cur, step, true);
    });

    var tx = 0;
    var ty = 0;
    deck.addEventListener(
      "touchstart",
      function (e) {
        tx = e.changedTouches[0].clientX;
        ty = e.changedTouches[0].clientY;
      },
      { passive: true }
    );
    deck.addEventListener(
      "touchend",
      function (e) {
        var dx = e.changedTouches[0].clientX - tx;
        var dy = e.changedTouches[0].clientY - ty;
        if (mq.matches && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) (dx < 0 ? next : prev)();
      },
      { passive: true }
    );
  }

  function start() {
    started = true;
    if (!flow.length) return;
    var r = parse(w.location.hash);
    if (r) jump(r, { instant: true });
    else go(0);
    if (!cur) go(0);
  }

  P.nav = { init: init, start: start };
  P.go = go;
  P.next = function () {
    return next();
  };
  P.prev = function () {
    return prev();
  };
  P.state = state;
  P.getSlides = function () {
    return all.map(pub);
  };
  P.getFlow = function () {
    return flow.map(pub);
  };
  P.getDepth = function () {
    return depth;
  };
  P.setDepth = function (v) {
    return setDepth(v);
  };
  P.setModal = function (on) {
    modal = Math.max(0, modal + (on ? 1 : -1));
    return modal;
  };
})(window, document);
