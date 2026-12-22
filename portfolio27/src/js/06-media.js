/* Lazy media. Locked = zero media requests: slides carry data-src / data-poster only.
     <img data-src="/raisin-assets/..." alt width height>
     <video data-src="..." data-poster="..." muted playsinline preload="none" [data-play-step="2"]>
   After unlock: the active slide is hydrated, the next slide's images and posters are hydrated when idle.
   Videos never autoplay; data-play-step="N" plays when step N is reached (never under reduced motion). */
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

  function stepPlay(s) {
    P.$$("video[data-play-step]", s.el).forEach(function (v) {
      if (P.int(v.getAttribute("data-play-step"), -1) === s.step) P.playVideo(v);
    });
  }

  P.register("media", function () {
    P.on("p27:slidechange", function (e) {
      var s = e.detail;
      if (s.fromEl) P.resetVideos(s.fromEl);
      P.hydrate(s.el);
      P.$$("video", s.el).forEach(P.armVideo);
      stepPlay(s);
      P.idle(function () {
        var flow = P.getFlow();
        var n = flow[s.index + 1];
        if (n) P.hydrate(n.el);
      });
    });
    P.on("p27:stepchange", function (e) {
      stepPlay(e.detail);
    });
  });
})(window, document);
