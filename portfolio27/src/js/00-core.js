/* Core: window.P27 namespace, events, module registry, small helpers.
   Startup order is fixed: DOM ready -> facts apply -> gate -> (on unlock) nav.init ->
   registered modules (in registration order) -> p27:unlocked -> nav.start (first p27:slidechange).
   Nothing below runs behaviour while the page is locked. */
(function (w, d) {
  "use strict";

  var P = (w.P27 = w.P27 || {});
  var mods = [];
  var started = false;

  P.params = new URLSearchParams(w.location.search);
  P.audit = P.params.get("audit") === "1";
  P.unlocked = false;

  /* ---- events (all on document) ---- */
  P.emit = function (name, detail, cancelable) {
    var ev = new CustomEvent(name, { detail: detail, cancelable: !!cancelable });
    d.dispatchEvent(ev);
    return ev;
  };
  P.on = function (name, fn) {
    d.addEventListener(name, fn);
    return fn;
  };

  /* ---- helpers ---- */
  P.$ = function (sel, root) {
    return (root || d).querySelector(sel);
  };
  P.$$ = function (sel, root) {
    return Array.prototype.slice.call((root || d).querySelectorAll(sel));
  };
  P.int = function (v, dflt) {
    v = parseInt(v, 10);
    return isNaN(v) ? dflt : v;
  };
  P.pad = function (n) {
    return n < 10 ? "0" + n : "" + n;
  };
  P.h = function (tag, attrs, kids) {
    var el = d.createElement(tag);
    var k;
    for (k in attrs || {}) {
      if (k === "text") el.textContent = attrs[k];
      else if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) {
      if (c) el.appendChild(typeof c === "string" ? d.createTextNode(c) : c);
    });
    return el;
  };
  P.store = function (key, val) {
    try {
      if (val === undefined) return w.sessionStorage.getItem(key);
      w.sessionStorage.setItem(key, val);
    } catch (e) {}
    return null;
  };
  P.reduceMotion = function () {
    return w.matchMedia("(prefers-reduced-motion: reduce)").matches;
  };
  P.idle = function (fn) {
    if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1200 });
    else w.setTimeout(fn, 200);
  };

  /* ---- module registry: P27.register(name, init) ---- */
  P.register = function (name, init) {
    var m = { name: name, init: init };
    mods.push(m);
    if (started) run(m);
  };
  function run(m) {
    try {
      m.init(P);
    } catch (e) {
      if (w.console) console.error("[P27] module failed: " + m.name, e);
    }
  }

  /* Called by the gate once access is granted. Idempotent. */
  P.start = function () {
    if (started) return;
    started = true;
    P.unlocked = true;
    if (P.nav) P.nav.init();
    mods.forEach(run);
    P.emit("p27:unlocked", {});
    try {
      w.dispatchEvent(new Event("portfolio-unlocked"));
    } catch (e) {}
    if (P.nav) P.nav.start();
  };

  /* ---- boot: after the whole bundle has executed (later files register first) ---- */
  function boot() {
    if (P.facts) P.facts.apply();
    if (P.initGate) P.initGate();
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", boot);
  else w.setTimeout(boot, 0);
})(window, document);
