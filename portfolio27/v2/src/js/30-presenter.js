/* Presenter tools. Nothing shows until asked for, so a shared screen stays the deck.
   N notes · P notes in a separate window (for screen sharing) · T timer · G jump to slide · F fullscreen · ? help · Esc closes. */
(function (w, d) {
  "use strict";

  var P = w.P27;
  var TARGET = 39 * 60; /* the Gate 3 talk, in seconds */
  var el = {};
  var running = false;
  var startedAt = 0;
  var elapsed = 0;
  var tick = 0;
  var toastT = 0;
  var modalEl = null;
  var returnFocus = null;
  var pop = null;

  P.toast = function (msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    w.clearTimeout(toastT);
    toastT = w.setTimeout(function () {
      el.toast.hidden = true;
    }, 1800);
  };

  /* ---------- notes ---------- */
  function noteHead(s) {
    return "Slide " + (s.index + 1) + " of " + s.total + (s.steps ? " · click " + s.step + " of " + s.steps : "") + " · " + fmt(s.budget);
  }
  function renderNotes() {
    var s = P.state();
    if (!el.notes.hidden) {
      el.notesHead.textContent = noteHead(s);
      el.notesBody.textContent = s.notes || "No notes on this slide.";
    }
    renderPop();
  }

  /* ---------- presenter window ---------- */
  function renderPop() {
    if (!pop || pop.closed) return;
    var s = P.state();
    var nx = P.getSlides()[s.index + 1];
    var doc = pop.document;
    doc.getElementById("h").textContent = noteHead(s);
    doc.getElementById("t").textContent = s.title;
    doc.getElementById("n").textContent = s.notes || "No notes on this slide.";
    doc.getElementById("x").textContent = nx ? "Next: " + nx.title : "Last slide";
    doc.getElementById("c").textContent = fmt(seconds()) + " of " + fmt(TARGET);
  }
  function openPop() {
    if (pop && !pop.closed) {
      pop.focus();
      return;
    }
    pop = w.open("", "p27-presenter", "width=760,height=560");
    if (!pop) {
      P.toast("Allow pop-ups to open the notes window");
      return;
    }
    var doc = pop.document;
    doc.title = "Presenter notes";
    doc.body.style.cssText = "margin:0;padding:28px 32px;font:17px/1.5 system-ui,sans-serif;background:#1c1a27;color:#f4f2f7";
    [
      ["h", "color:#a9a3b5;font-size:14px"],
      ["t", "font-size:26px;font-weight:600;margin:6px 0 14px"],
      ["n", "white-space:pre-wrap;font-size:20px;line-height:1.55"],
      ["x", "margin-top:22px;color:#a9a3b5"],
      ["c", "position:fixed;right:24px;top:20px;font:600 22px system-ui;font-variant-numeric:tabular-nums"],
    ].forEach(function (a) {
      var e = doc.createElement("div");
      e.id = a[0];
      e.style.cssText = a[1];
      doc.body.appendChild(e);
    });
    doc.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "ArrowRight" || k === " " || k === "PageDown") P.next();
      else if (k === "ArrowLeft" || k === "PageUp") P.prev();
      else if (k === "t" || k === "T") toggleRun();
      else return;
      e.preventDefault();
    });
    renderPop();
  }

  /* ---------- timer ---------- */
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    return P.pad(Math.floor(sec / 60)) + ":" + P.pad(sec % 60);
  }
  function seconds() {
    return (elapsed + (running ? w.performance.now() - startedAt : 0)) / 1000;
  }
  function planned() {
    var s = P.state();
    var sum = 0;
    P.getSlides().forEach(function (x) {
      if (x.index <= s.index) sum += x.budget;
    });
    return sum;
  }
  function renderTimer() {
    renderPop();
    if (el.timer.hidden) return;
    var t = seconds();
    var diff = Math.round(t - planned());
    el.timerT.textContent = fmt(t);
    el.timerOf.textContent = "of " + fmt(TARGET);
    el.timerPace.textContent = Math.abs(diff) < 20 ? "On pace" : diff > 0 ? fmt(diff) + " behind" : fmt(-diff) + " ahead";
    el.timerBtn.textContent = running ? "Pause" : "Start";
    el.timerBtn.setAttribute("aria-pressed", String(running));
  }
  function toggleRun() {
    if (running) {
      elapsed += w.performance.now() - startedAt;
      running = false;
      w.clearInterval(tick);
    } else {
      startedAt = w.performance.now();
      running = true;
      tick = w.setInterval(renderTimer, 500);
    }
    renderTimer();
  }

  /* ---------- modals: jump, help ---------- */
  function openModal(m) {
    closeModal();
    returnFocus = d.activeElement;
    modalEl = m;
    m.hidden = false;
    P.setModal(m);
    var f = P.$("button, [tabindex]", m);
    if (f) f.focus();
  }
  function closeModal() {
    if (!modalEl) return false;
    modalEl.hidden = true;
    modalEl = null;
    P.setModal(null);
    if (returnFocus && returnFocus.focus) returnFocus.focus({ preventScroll: true });
    return true;
  }
  function buildJump() {
    var list = P.h("ol", { class: "jump__list" });
    var cur = P.state().index;
    P.getSlides().forEach(function (s) {
      var b = P.h("button", { type: "button", class: "jump__item", "aria-current": s.index === cur ? "true" : null }, [
        P.h("span", { class: "jump__no", text: P.pad(s.index + 1) }),
        P.h("span", { class: "jump__t", text: s.title }),
      ]);
      b.addEventListener("click", function () {
        closeModal();
        P.go(s.index, 0);
      });
      list.appendChild(P.h("li", {}, [b]));
    });
    el.jump.textContent = "";
    el.jump.appendChild(P.h("p", { class: "p27-ui__h", text: "Jump to slide" }));
    el.jump.appendChild(list);
  }
  function buildHelp() {
    var rows = [
      ["→ / Space / click", "Next step or slide"],
      ["← / Backspace", "Back"],
      ["R", "Replay this slide"],
      ["N", "Speaker notes"],
      ["P", "Notes in a separate window"],
      ["T", "Timer"],
      ["G", "Jump to slide"],
      ["F", "Fullscreen"],
      ["Esc", "Close"],
    ];
    el.help.textContent = "";
    el.help.appendChild(P.h("p", { class: "p27-ui__h", text: "Keys" }));
    var dl = P.h("dl", { class: "help__list" });
    rows.forEach(function (r) {
      dl.appendChild(P.h("dt", { text: r[0] }));
      dl.appendChild(P.h("dd", { text: r[1] }));
    });
    el.help.appendChild(dl);
    el.help.appendChild(P.h("button", { type: "button", class: "p27-ui__x", text: "Close" }));
    P.$(".p27-ui__x", el.help).addEventListener("click", closeModal);
  }

  function fullscreen() {
    var r = d.documentElement;
    if (d.fullscreenElement) d.exitFullscreen();
    else if (r.requestFullscreen) r.requestFullscreen().catch(function () {});
  }

  P.register("presenter", function () {
    ["notes", "jump", "help", "timer", "toast"].forEach(function (k) {
      el[k] = d.getElementById("p27-" + k);
    });
    el.notesHead = P.h("p", { class: "notes__head" });
    el.notesBody = P.h("p", { class: "notes__body" });
    el.notes.appendChild(el.notesHead);
    el.notes.appendChild(el.notesBody);
    el.timerT = P.h("span", { class: "timer__t" });
    el.timerOf = P.h("span", { class: "timer__of" });
    el.timerPace = P.h("span", { class: "timer__pace" });
    el.timerBtn = P.h("button", { type: "button", class: "timer__btn", "aria-pressed": "false" });
    el.timerBtn.addEventListener("click", toggleRun);
    [el.timerT, el.timerOf, el.timerPace, el.timerBtn].forEach(function (x) {
      el.timer.appendChild(x);
    });

    P.on("p27:slidechange", function () {
      renderNotes();
      renderTimer();
      if (modalEl === el.jump) buildJump();
    });
    P.on("p27:stepchange", renderNotes);

    P.on("p27:key", function (e) {
      var k = e.detail.key;
      var ev = e.detail.event;
      if (k === "Escape") {
        if (closeModal()) e.preventDefault();
        return;
      }
      if (modalEl) {
        if (k === "Tab") {
          var f = P.$$("button", modalEl);
          if (f.length) {
            var i = f.indexOf(d.activeElement);
            var n = ev.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length;
            f[n].focus();
            e.preventDefault();
          }
        }
        return;
      }
      var lk = k.length === 1 ? k.toLowerCase() : k;
      if (lk === "n") {
        el.notes.hidden = !el.notes.hidden;
        renderNotes();
      } else if (lk === "p") openPop();
      else if (lk === "t") {
        if (el.timer.hidden) {
          el.timer.hidden = false;
          if (!running) toggleRun();
        } else el.timer.hidden = true;
        renderTimer();
      } else if (lk === "g") {
        buildJump();
        openModal(el.jump);
      } else if (k === "?") {
        buildHelp();
        openModal(el.help);
      } else if (lk === "f") fullscreen();
      else return;
      e.preventDefault();
    });
    w.addEventListener("beforeunload", function () {
      if (pop && !pop.closed) pop.close();
    });
  });
})(window, document);
