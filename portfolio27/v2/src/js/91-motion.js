/* X10 preview motion: word-by-word headline reveals, pointer parallax. */
(function (w, d) {
  "use strict";
  var reduce = w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  var n = 0;
  function split(node) {
    Array.prototype.slice.call(node.childNodes).forEach(function (c) {
      if (c.nodeType === 3) {
        var parts = c.textContent.split(/(\s+)/), f = d.createDocumentFragment();
        parts.forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) { f.appendChild(d.createTextNode(p)); return; }
          var o = d.createElement("span"), i = d.createElement("span");
          o.className = "w"; i.className = "wi"; i.style.setProperty("--i", n++); i.textContent = p;
          o.appendChild(i); f.appendChild(o);
        });
        node.replaceChild(f, c);
      } else if (c.nodeType === 1 && c.tagName !== "BR" && !c.classList.contains("ph")) split(c);
    });
  }
  d.querySelectorAll("#deck .hl").forEach(function (h) {
    if (h.querySelector(".ph")) return;
    n = 0; split(h); h.classList.add("split");
  });
  /* a light sweep layer on every framed screenshot */
  d.querySelectorAll("#deck .slide:not(#hello) .ui").forEach(function (u) { if (u.querySelector("video")) return; var i = d.createElement("i"); i.className = "sheen"; u.appendChild(i); });
  /* live amounts count up, in Raisin's format */
  function fmt(v, dec) { return "\u20ac" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  d.addEventListener("p27:slidechange", function (e) {
    var el = e.detail && e.detail.el; if (!el) return;
    el.querySelectorAll(".ct").forEach(function (c) {
      var to = parseFloat(c.getAttribute("data-v")), t0 = 0, dur = 1800, delay = 700;
      c.textContent = fmt(0);
      function f(t) { if (!t0) t0 = t; var k = Math.min(1, Math.max(0, (t - t0 - delay) / dur)); k = 1 - Math.pow(1 - k, 4); c.textContent = fmt(to * k); if (k < 1) w.requestAnimationFrame(f); }
      w.requestAnimationFrame(f);
    });
  });
  var deck = d.getElementById("deck"), tx = 0, ty = 0, raf = 0;
  w.addEventListener("pointermove", function (e) {
    tx = (e.clientX / w.innerWidth) * 2 - 1; ty = (e.clientY / w.innerHeight) * 2 - 1;
    if (!raf) raf = w.requestAnimationFrame(function () {
      raf = 0; deck.style.setProperty("--mx", tx.toFixed(3)); deck.style.setProperty("--my", ty.toFixed(3));
    });
  }, { passive: true });
})(window, document);
