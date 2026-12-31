/**
 * Tiny Follow Me bootstrap. No-ops unless a present/follow session exists
 * or the URL carries ?f= / /f/:id. Ordinary visitors do not load follow-me.js.
 */
(function () {
  "use strict";
  var FOLLOW = "vipulFollow";
  var PRESENT = "vipulPresent";

  function capture() {
    try {
      var path = location.pathname.replace(/\/+$/, "");
      var m = path.match(/\/f\/([23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz]{6,16})$/);
      var q = new URLSearchParams(location.search).get("f");
      var id = (m && m[1]) || q;
      if (!id) return false;
      sessionStorage.setItem(
        FOLLOW,
        JSON.stringify({
          sessionId: String(id).toUpperCase(),
          participantId: null,
          following: false,
          paused: false,
        })
      );
      return true;
    } catch (e) {
      return false;
    }
  }

  function hasSession() {
    try {
      if (sessionStorage.getItem(FOLLOW) || sessionStorage.getItem(PRESENT)) return true;
      var stored = localStorage.getItem(PRESENT);
      if (stored) {
        sessionStorage.setItem(PRESENT, stored);
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  var path = location.pathname;
  var presentPage =
    /\/admin\/presentation(\/|$)/.test(path) ||
    (/\/present(\/|$|\.html)/.test(path) && path.indexOf("/admin") === -1);
  capture();
  if (!presentPage && !hasSession()) return;

  if (!window.PortfolioLightbox) {
    var lb = document.createElement("script");
    lb.src = "/js/portfolio-lightbox.js?v=8";
    (document.body || document.head).appendChild(lb);
  }
  var s = document.createElement("script");
  s.src = "/js/follow-me.js?v=35";
  (document.body || document.head).appendChild(s);
})();
