/**
 * Light / dark theme (home page only).
 *
 * Load in <head>, before the stylesheets, so a saved dark theme applies before
 * first paint. Light is the default whatever the device setting; the choice is
 * remembered. Any `.theme-switch` toggles it, any `[data-theme-set]` picks one.
 */
(function () {
  "use strict";

  var KEY = "portfolio-theme";
  var BAR = { light: "#EEEEEE", dark: "#0d0e11" };
  var root = document.documentElement;
  var fade = null; // the running view transition, if any

  function saved() {
    try {
      return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
    } catch (e) {
      return current();
    }
  }

  function current() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.setAttribute("content", BAR[theme]);
    document.querySelectorAll(".theme-switch").forEach(function (el) {
      el.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to Designer, light mode" : "Switch to AI builder, dark mode"
      );
    });
    window.dispatchEvent(new CustomEvent("theme-change", { detail: { theme: theme } }));
  }

  function choose(theme) {
    if (theme === current()) return;
    try { localStorage.setItem(KEY, theme); } catch (e) {}

    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !document.startViewTransition) {
      apply(theme);
      return;
    }
    var mine = document.startViewTransition(function () { apply(theme); });
    fade = mine;
    // Rejects when a second click cuts the fade short; the theme still applies.
    mine.ready.catch(function () {});
    mine.finished.finally(function () {
      if (fade === mine) fade = null;
    });
  }

  // The browser skips the switch when hit-testing during the fade, so a quick
  // second click lands on whatever is behind it. Go by position then.
  function hitsSwitch(e) {
    if (e.target.closest(".theme-switch")) return true;
    if (!fade) return false;
    return Array.prototype.some.call(document.querySelectorAll(".theme-switch"), function (el) {
      var r = el.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
  }

  apply(saved());

  document.addEventListener("DOMContentLoaded", function () {
    apply(current()); // the switches exist now
  });

  document.addEventListener("click", function (e) {
    if (!(e.target instanceof Element)) return;
    var word = e.target.closest("[data-theme-set]");
    if (word) choose(word.getAttribute("data-theme-set"));
    else if (hitsSwitch(e)) choose(current() === "dark" ? "light" : "dark");
  });

  // Changed in another tab, or on another page before coming back to this one.
  window.addEventListener("storage", function (e) {
    if (e.key === KEY) apply(saved());
  });
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) apply(saved());
  });
})();
