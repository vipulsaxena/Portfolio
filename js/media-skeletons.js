/**
 * Loading blocks for images, videos and embeds (web pages, not presentations).
 *
 * Loaded in <head>, so plain blocks are there from the first paint. skullet's
 * shimmer is added when it arrives, without holding up any other script. It
 * runs on the element itself, so nothing is added to carousels or stacked
 * cards and the block has the exact shape of the media.
 * `shimmer` is one of skullet's internal exports: check it after upgrading.
 */
(function () {
  "use strict";

  var DELAY = 150; // a fast load never flashes a block
  var FADE = 200;
  var VIDEO_TIMEOUT = 10000;
  var BASE = "var(--skullet-base, rgb(128 128 128 / 0.2))";
  var MEDIA = "img[src], img[data-src], video, iframe";
  // The hover pictures, full-screen viewers and chat show media on demand.
  var EXCLUDE = ".about-hover-photos, .lightbox, #lightbox, .gfq-wrap";
  var READY = "data-media-ready";
  var STYLES = ["width", "color", "background-color", "background-image", "background-size", "background-repeat"];

  var skullet = import(new URL("vendor/skullet.js", document.currentScript.src).href).catch(function () {
    return null; // plain blocks still work
  });
  var clearers = new WeakMap();
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------------------------------------------------- from the first paint */
  // An animation, so it can wait and still win over the page's own background.
  var style = document.createElement("style");
  style.textContent =
    "@keyframes media-block{to{color:transparent;background-color:" + BASE + "}}" +
    ":is(img[src],video,iframe):not([" + READY + "],[data-skeleton],[data-preview-img],:is(" + EXCLUDE + ") *)" +
    "{animation:media-block 0s " + DELAY + "ms forwards}";
  document.head.appendChild(style);

  function markReady(el) {
    if (el.hasAttribute(READY)) return;
    el.setAttribute(READY, "");
    var clear = clearers.get(el);
    if (clear) clear();
  }

  // Load events don't bubble, but they can be captured.
  ["load", "error", "loadeddata", "suspend"].forEach(function (type) {
    document.addEventListener(
      type,
      function (e) {
        var el = e.target;
        if (el instanceof HTMLSourceElement) {
          var video = el.parentElement;
          if (type === "error" && video instanceof HTMLVideoElement && !el.nextElementSibling) markReady(video);
        } else if (el instanceof HTMLVideoElement) {
          // iOS stops at the metadata until the video plays.
          if (type !== "suspend" || el.readyState >= 1) markReady(el);
        } else if (el instanceof HTMLImageElement || el instanceof HTMLIFrameElement) {
          if (el.getAttribute("src")) markReady(el);
        }
      },
      true
    );
  });

  /* ------------------------------------------------------------- the shimmer */
  // Images sized only by max-width and max-height have no size until they load.
  // Work out the size they will have from their proportions.
  function holdSize(img) {
    var ratio = img.style.aspectRatio.match(/([\d.]+) \/ ([\d.]+)/);
    if (!ratio) return;
    img.style.width = ratio[1] + "px";
    var fitted = (img.offsetHeight * ratio[1]) / ratio[2];
    if (fitted < img.offsetWidth) img.style.width = fitted + "px";
  }

  function draw(el) {
    var done = false;
    var added = [];
    var before = STYLES.map(function (name) {
      return [name, el.style.getPropertyValue(name), el.style.getPropertyPriority(name)];
    });

    el.style.setProperty("color", "transparent"); // alt text, until it's needed
    el.style.setProperty("background-color", BASE);
    if (el instanceof HTMLImageElement && !el.offsetWidth) holdSize(el);
    el.setAttribute("data-skeleton", "");

    skullet.then(function (lib) {
      if (!lib || done) return;
      var running = new Set(el.getAnimations());
      lib.shimmer(el);
      added = el.getAnimations().filter(function (animation) {
        return !running.has(animation);
      });
    });

    return function () {
      done = true;
      added.forEach(function (animation) {
        animation.cancel();
      });
      before.forEach(function (rule) {
        el.style.setProperty(rule[0], rule[1], rule[2]);
      });
      if (!el.getAttribute("style")) el.removeAttribute("style");
      el.removeAttribute("data-skeleton");
    };
  }

  function start(el) {
    if (el.hasAttribute(READY)) return;
    // Password previews stay invisible until loaded, so draw on what holds them.
    var preview = el.matches("[data-preview-img]") && el.closest("picture");
    var clear = null;
    var timer = setTimeout(function () {
      clear = draw(preview || el);
    }, DELAY);

    clearers.set(el, function () {
      clearTimeout(timer);
      if (!clear) return;
      clear();
      // Previews already fade in through their own stylesheet.
      if (!preview && !reduced.matches) {
        el.animate([{ opacity: 0, offset: 0 }], { duration: FADE, easing: "ease-out" });
      }
    });

    if (el instanceof HTMLVideoElement) {
      setTimeout(function () {
        markReady(el);
      }, VIDEO_TIMEOUT);
    }
  }

  var observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        start(entry.target);
      });
    },
    { rootMargin: "200px" }
  );

  function init() {
    document.querySelectorAll(MEDIA).forEach(function (el) {
      if (!el.closest(EXCLUDE)) observer.observe(el);
    });
  }

  // "interactive" comes before deferred scripts run; DOMContentLoaded after.
  if (document.readyState !== "loading") init();
  else document.addEventListener("readystatechange", init, { once: true });
})();
