/**
 * Home page: opens the case studies, or their password pop-up while locked.
 * Also handles links such as /?password=…&open=olx.
 */
(function () {
  "use strict";

  var PAGES = { raisin: "raisin.html", olx: "olx.html", n26: "n26.html" };
  var Gate = window.PortfolioGate;
  if (!Gate) return;

  function close(modal) {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  }

  function closeAll() {
    document.querySelectorAll(".pw-modal.open").forEach(close);
  }

  function open(modal) {
    var input = modal.querySelector(".pw-input");
    if (window.loadCaseStudyPreviews) window.loadCaseStudyPreviews();
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    modal.querySelector(".pw-error").hidden = true;
    input.value = "";
    setTimeout(function () {
      input.focus();
    }, 60);
  }

  document.querySelectorAll(".trg_cnt[data-company]").forEach(function (card) {
    var company = card.getAttribute("data-company");
    var modal = document.querySelector('.pw-modal[data-company="' + company + '"]');
    if (!PAGES[company] || !modal) return;

    card.addEventListener("click", function (e) {
      e.preventDefault();
      if (Gate.isUnlocked()) location.assign(PAGES[company]);
      else open(modal);
    });
    modal.querySelectorAll("[data-pw-close]").forEach(function (el) {
      el.addEventListener("click", function () {
        close(modal);
      });
    });
    Gate.handleForm(modal.querySelector("form"), function () {
      location.assign(PAGES[company]);
    });
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeAll();
  });

  // Coming back with the browser's Back button can restore this page as it was.
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) closeAll();
    Gate.syncCards();
  });

  Gate.fromLink.then(function () {
    Gate.syncCards();
    var company = (new URLSearchParams(location.search).get("open") || "").toLowerCase();
    if (PAGES[company] && Gate.isUnlocked()) location.replace(PAGES[company]);
  });
})();
