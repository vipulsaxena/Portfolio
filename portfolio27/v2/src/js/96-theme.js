/* Light and dark, switched only from the first slide. The choice is remembered on this device. */
(function (w, d) {
  "use strict";
  var K = "p27-theme", root = d.documentElement;
  function sync() {
    var on = root.classList.contains("p27-light");
    d.querySelectorAll(".thm").forEach(function (b) { b.setAttribute("aria-checked", on ? "true" : "false"); });
  }
  function flip() {
    var on = !root.classList.contains("p27-light");
    var go = function () { root.classList.toggle("p27-light", on); sync(); };
    var calm = w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (d.startViewTransition && !calm) d.startViewTransition(go); else go();
    try { w.localStorage.setItem(K, on ? "light" : "dark"); } catch (e) {}
  }
  d.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".thm");
    if (!b) return;
    e.preventDefault(); e.stopPropagation(); flip();
  }, true);
  d.addEventListener("keydown", function (e) {
    if (!(e.target.closest && e.target.closest(".thm"))) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); flip(); }
  }, true);
  /* On small screens the stage is scaled down, so the switch leaves it and keeps its real size,
     bottom centre of the viewport, still shown only on the first slide. */
  var btn = d.querySelector(".thm"), home = btn && btn.closest(".slide"), stage = d.querySelector(".stage");
  function place() {
    if (!btn || !home || !stage) return;
    var k = stage.getBoundingClientRect().width / 1280, small = k > 0 && k < 0.75;
    if (small && btn.parentNode !== d.body) { d.body.appendChild(btn); btn.classList.add("thm-fx"); }
    if (!small && btn.parentNode !== home) { home.insertBefore(btn, home.querySelector(".notes")); btn.classList.remove("thm-fx"); }
    btn.hidden = btn.classList.contains("thm-fx") && !home.classList.contains("is-active");
  }
  d.addEventListener("p27:slidechange", function () { w.requestAnimationFrame(place); });
  w.addEventListener("resize", place);
  w.addEventListener("orientationchange", place);
  place();
  sync();
})(window, document);
