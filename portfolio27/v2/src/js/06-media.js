/* Lazy media. Locked = zero media requests: slides carry data-src / data-poster only.
     <img data-src="/raisin-assets/..." alt width height>
     <video data-src="..." data-poster="..." muted playsinline preload="none" [data-play-step="2"]>
   After unlock: the active slide is hydrated, the next slide's images and posters are hydrated when idle.
   Videos play only on the slide being shown, and always from the start: every landing (also going
   back, or replaying with R) rewinds first. data-play-step="N" plays when step N is reached;
   data-play-after="swipe" waits for the before/after reveal (20-motion.js). Never under reduced motion. */
(function (w, d) {
  "use strict";

  var P = w.P27;

  P.hydrate = function (root) {
    if (!root || !root.querySelectorAll) return;
    P.$$("img[data-src]", root).forEach(function (im) {
      im.setAttribute("src", im.getAttribute("data-src"));
      im.removeAttribute("data-src");
    });
    P.$$("video[data-poster]", root).forEach(function (v) {
      v.setAttribute("poster", v.getAttribute("data-poster"));
      v.removeAttribute("data-poster");
    });
  };

  /* Attach the video source. preload="none" keeps the network quiet until play. */
  P.armVideo = function (v) {
    var s = v.getAttribute("data-src");
    if (s) {
      v.setAttribute("src", s);
      v.removeAttribute("data-src");
    }
  };

  P.playVideo = function (v) {
    if (P.reduceMotion()) return false;
    P.armVideo(v);
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    return true;
  };

  P.resetVideos = function (root) {
    P.$$("video", root).forEach(function (v) {
      v.pause();
      if (v.readyState) {
        try {
          v.currentTime = 0;
        } catch (e) {}
      }
    });
  };

  /* On entry, a video waits for the slide's entrance to settle, as a Keynote build would. */
  var entryTimer = 0;
  function stepPlay(s, entry) {
    w.clearTimeout(entryTimer);
    var go = function () {
      P.$$("video[data-play-step]", s.el).forEach(function (v) {
        if (P.int(v.getAttribute("data-play-step"), -1) === s.step) P.playVideo(v);
      });
    };
    P.resetVideos(d);
    if (entry) entryTimer = w.setTimeout(go, 1000);
    else go();
  }
  /* Warm the next slide: decode its images and buffer its videos before they are needed. */
  function warm(el) {
    P.hydrate(el);
    P.$$("img", el).forEach(function (im) {
      if (im.decode) im.decode().catch(function () {});
    });
    P.$$("video", el).forEach(function (v) {
      P.armVideo(v);
      v.preload = "auto";
    });
  }

  P.register("media", function () {
    P.on("p27:slidechange", function (e) {
      var s = e.detail;
      P.hydrate(s.el);
      P.$$("video", s.el).forEach(P.armVideo);
      stepPlay(s, true);
      P.idle(function () {
        var flow = P.getFlow();
        var n = flow[s.index + 1];
        var b = flow[s.index - 1];
        if (n) warm(n.el);
        if (b) P.hydrate(b.el);
      });
    });
    P.on("p27:stepchange", function (e) {
      stepPlay(e.detail, false);
    });
  });
})(window, document);
