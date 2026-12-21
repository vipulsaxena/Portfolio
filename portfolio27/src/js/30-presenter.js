/* Presenter tools. Everything is off screen until asked for, so the shared screen stays the deck.
   N notes · T timer · G jump index · D talk length · ? help · F fullscreen · 0-9 call shortcuts · A then 1-4 appendix.
   Containers (#p27-notes, #p27-jump, #p27-help, #p27-timer, #p27-depth, #p27-toast) are owned by the shell and filled here. */
(function (w, d) {
  "use strict";

  var P = w.P27;
  /* Minutes of talking per cut. The rest of the slot is buffer for questions. */
  var TARGET = { 30: 25, 45: 37, 60: 50 };
  var CALLS = { 0: "cold-open", 1: "call-1", 2: "call-2", 3: "call-3", 4: "call-4", 5: "call-5", 6: "call-6", 7: "misses", 8: "cura", 9: "close" };

  var el = {};
  var notesBody, notesHead, timerT, timerOf, timerPace, timerSlide, timerToggle;
  var running = false;
  var startedAt = 0;
  var elapsed = 0;
  var tick = 0;
  var toastT = 0;
  var armed = 0;
  var modalEl = null;
  var returnFocus = null;

  /* ---------- toast ---------- */
  P.toast = function (msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    P.announce(msg);
    w.clearTimeout(toastT);
    toastT = w.setTimeout(function () {
      el.toast.hidden = true;
    }, 2200);
  };

  /* ---------- notes ---------- */
  function renderNotes() {
    if (el.notes.hidden) return;
    var s = P.state();
    var pos = s.index >= 0 ? "Slide " + (s.index + 1) + " of " + s.total : "Appendix";
    notesHead.textContent = pos + (s.call ? " · Call " + s.call + " of 6" : "") + (s.steps ? " · Step " + s.step + " of " + s.steps : "");
    notesBody.textContent = s.notes || "No notes on this slide.";
  }

  function toggle(panel, on) {
    panel.hidden = on == null ? !panel.hidden : !on;
    return !panel.hidden;
  }

  /* ---------- timer ---------- */
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    return P.pad(Math.floor(sec / 60)) + ":" + P.pad(sec % 60);
  }
  function seconds() {
    return (elapsed + (running ? w.performance.now() - startedAt : 0)) / 1000;
  }
  function plan() {
    var flow = P.getFlow();
    var s = P.state();
    var depth = P.getDepth();
    var total = TARGET[depth] * 60;
    var sum = 0;
    var before = 0;
    flow.forEach(function (f) {
      sum += f.budget || 0;
      if (f.index < s.index) before += f.budget || 0;
    });
    var k = sum ? total / sum : 1;
    return { total: total, end: s.index >= 0 ? (before + (s.budget || 0)) * k : null, slide: (s.budget || 0) * k };
  }
  function renderTimer() {
    if (el.timer.hidden) return;
    var t = seconds();
    var p = plan();
    timerT.textContent = fmt(t);
    timerOf.textContent = "of " + fmt(p.total);
    timerToggle.textContent = running ? "Pause" : "Start";
    timerToggle.setAttribute("aria-pressed", String(running));
    if (p.end == null) {
      timerPace.textContent = "Appendix: off the clock plan";
      timerSlide.textContent = "";
    } else {
      var diff = t - p.end;
      timerPace.textContent = diff > 20 ? "Behind by " + fmt(diff) : diff < -40 ? "Ahead by " + fmt(-diff) : "On pace";
      timerPace.setAttribute("data-pace", diff > 20 ? "behind" : diff < -40 ? "ahead" : "on");
      timerSlide.textContent = "This slide: about " + fmt(p.slide);
    }
  }
  function loop() {
    w.clearTimeout(tick);
    renderTimer();
    if (running && !el.timer.hidden) tick = w.setTimeout(loop, 500);
  }
  function setRunning(on) {
    if (on === running) return;
    if (on) startedAt = w.performance.now();
    else elapsed += w.performance.now() - startedAt;
    running = on;
    loop();
  }

  /* ---------- modal panels (jump, help) ---------- */
  function openModal(panel) {
    closeModal();
    returnFocus = d.activeElement;
    modalEl = panel;
    panel.hidden = false;
    P.setModal(true);
    var f = P.$("button, a[href]", panel);
    if (f) f.focus();
  }
  function closeModal() {
    if (!modalEl) return false;
    modalEl.hidden = true;
    modalEl = null;
    P.setModal(false);
    if (returnFocus && returnFocus.focus && d.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
    return true;
  }

  function buildJump() {
    el.jump.textContent = "";
    var head = P.h("div", { class: "pnl__head" }, [P.h("h2", { class: "h3", text: "Jump to a slide" }), P.h("button", { type: "button", class: "pnl__x", text: "Close (Esc)" })]);
    head.lastChild.addEventListener("click", closeModal);
    el.jump.appendChild(head);
    el.jump.appendChild(P.h("p", { class: "cap", text: "0 opens, 1 to 6 jump to a call, 7 misses, 8 next steps, 9 close. A then 1 to 4 for the appendix." }));

    function list(title, items) {
      if (!items.length) return;
      el.jump.appendChild(P.h("h3", { class: "kicker pnl__h", text: title }));
      var ol = P.h("ol", { class: "pnl__list" });
      items.forEach(function (s) {
        var label = (s.index >= 0 ? P.pad(s.index + 1) : "A") + (s.call ? " · Call " + s.call : "");
        var b = P.h("button", { type: "button" }, [P.h("span", { class: "meta", text: label }), P.h("span", { text: s.headline })]);
        b.addEventListener("click", function () {
          closeModal();
          P.go(s.id);
        });
        ol.appendChild(P.h("li", {}, [b]));
      });
      el.jump.appendChild(ol);
    }
    var all = P.getSlides();
    list("In this cut (" + P.getDepth() + " min)", P.getFlow());
    list(
      "Held back in this cut",
      all.filter(function (s) {
        return !s.inFlow && !s.appendix;
      })
    );
    list(
      "Appendix",
      all.filter(function (s) {
        return s.appendix && !s.inFlow;
      })
    );
  }

  function buildHelp() {
    var rows = [
      ["→ ↓ Space Enter", "Next step, then next slide"],
      ["← ↑ Backspace", "Previous step, then previous slide"],
      ["Shift + arrow", "Whole slide at a time"],
      ["Home / End", "First slide / last slide, fully shown"],
      ["0 to 9", "Jump: 0 opens, 1 to 6 calls, 7 misses, 8 next steps, 9 close"],
      ["A, then 1 to 4", "Appendix slide"],
      ["G", "Jump index"],
      ["N", "Speaker notes"],
      ["T", "Timer, with pace against the plan"],
      ["D", "Talk length: 30, 45 or 60 minute cut"],
      ["Z", "Open the visible image full size"],
      ["V", "Replay the videos on this slide"],
      ["F", "Fullscreen"],
      ["?", "This help"],
      ["Esc", "Close whatever is open"],
    ];
    el.help.textContent = "";
    var head = P.h("div", { class: "pnl__head" }, [P.h("h2", { class: "h3", text: "Keyboard" }), P.h("button", { type: "button", class: "pnl__x", text: "Close (Esc)" })]);
    head.lastChild.addEventListener("click", closeModal);
    el.help.appendChild(head);
    var dl = P.h("dl", { class: "pnl__keys" });
    rows.forEach(function (r) {
      dl.appendChild(P.h("div", {}, [P.h("dt", { text: r[0] }), P.h("dd", { text: r[1] })]));
    });
    el.help.appendChild(dl);
  }

  function buildDepth() {
    el.depth.textContent = "";
    el.depth.appendChild(P.h("span", { class: "meta", text: "Talk length" }));
    [30, 45, 60].forEach(function (n) {
      var b = P.h("button", { type: "button", role: "radio", "aria-checked": String(n === P.getDepth()), "data-set-depth": String(n), text: n + " min" });
      el.depth.appendChild(b);
    });
  }

  function buildTimer() {
    el.timer.textContent = "";
    timerT = P.h("span", { class: "timer__t", text: "00:00" });
    timerOf = P.h("span", { class: "meta" });
    timerPace = P.h("span", { class: "timer__pace" });
    timerSlide = P.h("span", { class: "meta" });
    timerToggle = P.h("button", { type: "button", "aria-pressed": "false", text: "Start" });
    var reset = P.h("button", { type: "button", text: "Reset" });
    timerToggle.addEventListener("click", function () {
      setRunning(!running);
    });
    reset.addEventListener("click", function () {
      elapsed = 0;
      startedAt = w.performance.now();
      loop();
    });
    el.timer.appendChild(P.h("div", { class: "timer__row" }, [timerT, timerOf]));
    el.timer.appendChild(P.h("div", { class: "timer__row" }, [timerPace, timerSlide]));
    el.timer.appendChild(P.h("div", { class: "timer__row" }, [timerToggle, reset]));
  }

  function buildNotes() {
    el.notes.textContent = "";
    notesHead = P.h("p", { class: "kicker" });
    notesBody = P.h("p", { class: "notes__body" });
    var x = P.h("button", { type: "button", class: "pnl__x", text: "Hide (N)" });
    x.addEventListener("click", function () {
      el.notes.hidden = true;
    });
    el.notes.appendChild(P.h("div", { class: "pnl__head" }, [notesHead, x]));
    el.notes.appendChild(notesBody);
  }

  /* ---------- keys ---------- */
  function go(id) {
    if (!P.go(id)) return;
    return true;
  }

  function onKey(e) {
    var k = e.detail.key || "";
    var low = k.toLowerCase();
    var ev = e.detail.event;
    if (P.lightboxOpen) return;
    var handled = true;

    if (modalEl) {
      if (k === "Escape" || low === "g" || k === "?") closeModal();
      else handled = false;
      if (handled) {
        e.preventDefault();
        if (ev) ev.preventDefault();
      }
      return;
    }

    if (armed) {
      w.clearTimeout(armed);
      armed = 0;
      var n = P.int(k, 0);
      var apx = P.getSlides().filter(function (s) {
        return s.appendix;
      });
      if (n >= 1 && n <= apx.length) {
        P.go(apx[n - 1].id);
        P.toast("Appendix " + n + " of " + apx.length);
      } else P.toast("Appendix cancelled");
      e.preventDefault();
      if (ev) ev.preventDefault();
      return;
    }

    if (k === "Escape") {
      var any = !el.notes.hidden || !el.timer.hidden || !el.depth.hidden;
      el.notes.hidden = el.timer.hidden = el.depth.hidden = true;
      if (!any) handled = false;
    } else if (low === "n") toggle(el.notes) && renderNotes();
    else if (low === "t") {
      if (toggle(el.timer)) {
        if (!running && seconds() === 0) setRunning(true);
        loop();
      }
    } else if (low === "d") {
      if (toggle(el.depth)) buildDepth();
    } else if (low === "g") {
      buildJump();
      openModal(el.jump);
    } else if (k === "?" || low === "h") {
      openModal(el.help);
    } else if (low === "f") {
      var de = d.documentElement;
      if (d.fullscreenElement) d.exitFullscreen();
      else if (de.requestFullscreen) de.requestFullscreen();
    } else if (low === "a") {
      armed = w.setTimeout(function () {
        armed = 0;
      }, 3000);
      P.toast("Appendix: press 1 to 4");
    } else if (/^[0-9]$/.test(k) && !e.detail.shift) {
      var id = CALLS[k];
      var before = P.getDepth();
      go(id);
      if (P.getDepth() !== before) P.toast("Switched to the " + P.getDepth() + " minute cut to show this slide");
    } else handled = false;

    if (handled) {
      e.preventDefault();
      if (ev) ev.preventDefault();
    }
  }

  P.register("presenter", function () {
    el.notes = P.$("#p27-notes");
    el.jump = P.$("#p27-jump");
    el.help = P.$("#p27-help");
    el.timer = P.$("#p27-timer");
    el.depth = P.$("#p27-depth");
    el.toast = P.$("#p27-toast");
    if (!el.notes || !el.jump || !el.help || !el.timer || !el.depth || !el.toast) return;
    buildNotes();
    buildTimer();
    buildHelp();
    buildDepth();

    P.on("p27:key", onKey);
    P.on("p27:slidechange", function () {
      renderNotes();
      renderTimer();
    });
    P.on("p27:stepchange", function () {
      renderNotes();
    });
    P.on("p27:depthchange", function (e) {
      buildDepth();
      renderTimer();
      P.toast(e.detail.depth + " minute cut: " + e.detail.total + " slides");
    });
  });
})(window, document);
