/* X10 preview motion: word-by-word headline reveals and live amount count-ups. */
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
  /* live amounts count up, in Raisin's format */
  function fmt(v, p) { return (p == null ? "\u20ac" : p) + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  d.addEventListener("p27:slidechange", function (e) {
    var el = e.detail && e.detail.el; if (!el) return;
    el.querySelectorAll(".ct").forEach(function (c) {
      var to = parseFloat(c.getAttribute("data-v")), t0 = 0, dur = 1800, delay = 700;
      var pre = c.getAttribute("data-p"), d0 = parseFloat(c.getAttribute("data-d") || delay);
      c.textContent = fmt(0, pre);
      function f(t) { if (!t0) t0 = t; var k = Math.min(1, Math.max(0, (t - t0 - d0) / dur)); k = 1 - Math.pow(1 - k, 4); c.textContent = fmt(to * k, pre); if (k < 1) w.requestAnimationFrame(f); }
      w.requestAnimationFrame(f);
    });
    el.querySelectorAll(".ctn").forEach(function (c) {
      var to = parseFloat(c.getAttribute("data-v")), t0 = 0, dur = 1600, d0 = 900;
      c.textContent = "0";
      function f(t) { if (!t0) t0 = t; var k = Math.min(1, Math.max(0, (t - t0 - d0) / dur)); k = 1 - Math.pow(1 - k, 4); c.textContent = String(Math.round(to * k)); if (k < 1) w.requestAnimationFrame(f); }
      w.requestAnimationFrame(f);
    });
  });
})(window, document);
