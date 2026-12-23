/* X10 preview: chapter footer on every slide. */
(function (d) {
  "use strict";
  var C = { hello: "Portfolio", "cold-open": "Portfolio", index: "Portfolio · Index", raisin: "01 · Raisin", "the-problem": "01 · Raisin", "key-jobs": "01 · Raisin",
    "saying-no": "03 · Mobile", "mobile-concepts": "03 · Mobile", "the-test": "03 · Mobile", home: "03 · Mobile", shipped: "03 · Mobile",
    "the-outcome": "04 · Proof", adoption: "04 · Proof", orders: "04 · Proof", "parity-intro": "05 · Parity", "built-not-drawn": "05 · Parity", "a-miss": "05 · Parity",
    "how-i-build": "06 · How I build", orchestrate: "06 · How I build", annotate: "06 · How I build", "ai-rule": "06 · How I build", "the-team": "06 · How I build", thanks: "Portfolio · End" };
  var s = d.querySelectorAll("#deck .slide"), n = s.length;
  for (var i = 0; i < n; i++) {
    var f = d.createElement("footer");
    f.className = "ft";
    f.setAttribute("aria-hidden", "true");
    f.innerHTML = "<span>" + (C[s[i].id] || "02 · Structure") + "</span><span>" + (i < 9 ? "0" : "") + (i + 1) + " / " + n + "</span>";
    s[i].appendChild(f);
  }
})(document);
