/* Interactions: full-size viewer for any <img data-lightbox>, and video replay.
   - Every [data-lightbox] image gets a real "Open full size" button (keyboard and touch friendly).
   - Z opens the topmost visible full-size image on the current slide. V replays the videos already shown.
   - While the viewer is open the nav is paused (P27.setModal) and Escape, click or the Close button closes it. */
(function (w, d) {
  "use strict";

  var P = w.P27;
  var box, img, cap, closeBtn;
  var opener = null;
  P.lightboxOpen = false;

  function visible(el) {
    return w.getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden]");
  }

  /* The topmost visible zoomable image of the current slide: later in the DOM = painted on top. */
  function topmost() {
    var s = P.state();
    if (!s || !s.el) return null;
    var list = P.$$("img[data-lightbox]", s.el).filter(visible);
    return list.length ? list[list.length - 1] : null;
  }

  function openFull(el, from) {
    if (!el || P.lightboxOpen) return;
    opener = from || el;
    P.hydrate(el.parentElement);
    img.src = el.currentSrc || el.getAttribute("src") || el.getAttribute("data-src") || "";
    img.alt = el.getAttribute("alt") || "";
    cap.textContent = el.getAttribute("alt") || "";
    box.hidden = false;
    P.lightboxOpen = true;
    P.setModal(true);
    closeBtn.focus();
  }

  function close() {
    if (!P.lightboxOpen) return;
    box.hidden = true;
    img.removeAttribute("src");
    P.lightboxOpen = false;
    P.setModal(false);
    if (opener && opener.focus && d.contains(opener)) opener.focus({ preventScroll: true });
    opener = null;
  }
  P.closeLightbox = close;

  function replay() {
    var s = P.state();
    if (!s || !s.el) return false;
    var n = 0;
    P.$$("video[data-play-step]", s.el).forEach(function (v) {
      if (P.int(v.getAttribute("data-play-step"), 99) <= s.step && visible(v)) {
        P.resetVideos(v.parentElement);
        P.playVideo(v);
        n++;
      }
    });
    return n > 0;
  }

  P.register("interactions", function () {
    box = P.h("div", { id: "p27-lightbox", class: "p27-ui lightbox", role: "dialog", "aria-modal": "true", "aria-label": "Full-size image", hidden: "" });
    closeBtn = P.h("button", { type: "button", class: "lightbox__close", text: "Close (Esc)" });
    img = P.h("img", { alt: "" });
    cap = P.h("p", { class: "lightbox__cap" });
    box.appendChild(closeBtn);
    box.appendChild(img);
    box.appendChild(cap);
    d.body.appendChild(box);

    box.addEventListener("click", close);
    closeBtn.addEventListener("click", close);
    box.addEventListener("keydown", function (e) {
      if (e.key === "Tab") {
        e.preventDefault();
        closeBtn.focus();
      }
    });

    P.$$("img[data-lightbox]").forEach(function (el) {
      var host = el.closest(".media") || el.parentElement;
      var b = P.h("button", { type: "button", class: "zoom", "aria-label": "Open full size: " + (el.getAttribute("alt") || "image"), text: "Full size" });
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        openFull(el, b);
      });
      host.appendChild(b);
    });

    P.on("p27:key", function (e) {
      var k = (e.detail.key || "").toLowerCase();
      if (P.lightboxOpen) {
        if (k === "escape") close();
        e.preventDefault();
        if (e.detail.event && k !== "tab") e.detail.event.preventDefault();
        return;
      }
      if (k === "z") {
        var t = topmost();
        if (t) {
          openFull(t);
          e.preventDefault();
        } else if (P.toast) P.toast("No full-size image on this step");
      } else if (k === "v") {
        if (replay()) e.preventDefault();
      }
    });
  });
})(window, document);
