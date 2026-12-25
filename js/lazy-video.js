/**
 * Lazy videos — load when near the screen, play only while visible.
 *
 * <video data-lazy-video data-autoplay muted loop playsinline preload="none" poster="…">
 *   <source data-src="clip.mp4" type="video/mp4">
 * </video>
 *
 * Nothing downloads until the video comes within a screen of view. With
 * data-autoplay it plays while on screen and pauses off screen (and never
 * autoplays with reduced motion; the controls and poster stay).
 */
(function () {
  "use strict";

  var videos = document.querySelectorAll("video[data-lazy-video]");
  if (!videos.length) return;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function load(v) {
    if (v.dataset.loaded) return;
    v.dataset.loaded = "1";
    v.querySelectorAll("source[data-src]").forEach(function (s) { s.src = s.dataset.src; });
    v.load();
  }
  function play(v) {
    if (reduce || !v.hasAttribute("data-autoplay")) return;
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }

  if (!("IntersectionObserver" in window)) {
    videos.forEach(function (v) { load(v); play(v); });
    return;
  }

  // Start loading a screen ahead, so it's ready by the time it's seen.
  var near = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      load(e.target);
      near.unobserve(e.target);
    });
  }, { rootMargin: "100% 0px" });

  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) { load(v); play(v); }
      else if (!v.paused) v.pause();
    });
  }, { threshold: 0.15 });

  videos.forEach(function (v) { near.observe(v); seen.observe(v); });
})();
