/* X10 preview: chapter footer on every slide. */
(function (d) {
  "use strict";
  var C = { hello: "Portfolio", "cold-open": "Portfolio", index: "Portfolio", raisin: "Raisin", "the-problem": "Raisin", "key-jobs": "Raisin",
    "saying-no": "Mobile", "mobile-concepts": "Mobile", "the-test": "Mobile", home: "Mobile", shipped: "Mobile",
    "the-outcome": "Proof", adoption: "Proof", orders: "Proof", "parity-intro": "Parity", "built-not-drawn": "Parity", "a-miss": "Parity",
    "how-i-build": "AI adoption", orchestrate: "AI adoption", annotate: "AI adoption", "ai-rule": "AI adoption", "the-team": "AI adoption", thanks: "Portfolio · End" };
  var s = d.querySelectorAll("#deck .slide"), n = s.length;
  for (var i = 0; i < n; i++) {
    var f = d.createElement("footer");
    f.className = "ft";
    f.setAttribute("aria-hidden", "true");
    f.innerHTML = "<span>" + (C[s[i].id] || "Structure") + "</span><span>" + (i < 9 ? "0" : "") + (i + 1) + " / " + n + "</span>";
    s[i].appendChild(f);
  }
})(document);
