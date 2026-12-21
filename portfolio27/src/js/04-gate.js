/* Gate. Contract with the head guard (see shell.html):
   - <html class="portfolio27-locked"> is baked in; the guard + PortfolioAccessBootstrap decide window.__gateAllow.
   - Password check = PortfolioGate.verify (SubtleCrypto), falling back to verifySync when subtle is unavailable.
   - The password is never stored, logged or written; the input is cleared on success.
   - Grant = PortfolioGate.grant("portfolio27AccessGranted"). */
(function (w, d) {
  "use strict";

  var P = w.P27;
  var KEY = "portfolio27AccessGranted";
  var LOCKED = "portfolio27-locked";

  /* Promise<boolean>. verify() rejects when SubtleCrypto is missing (http on a LAN IP): use the sync hash then. */
  function check(Gate, value) {
    var subtle = w.isSecureContext !== false && w.crypto && w.crypto.subtle;
    if (subtle && typeof Gate.verify === "function") {
      return Gate.verify(value).catch(function () {
        return Gate.verifySync(value);
      });
    }
    return Promise.resolve(Gate.verifySync(value));
  }

  function init() {
    var gate = d.getElementById("gate");
    var form = d.getElementById("gateForm");
    var input = d.getElementById("gateInput");
    var error = d.getElementById("gateError");
    var submit = d.getElementById("gateSubmit");
    var deck = d.getElementById("deck");

    function unlock(moveFocus) {
      d.documentElement.classList.remove(LOCKED);
      if (gate && gate.parentNode) gate.parentNode.removeChild(gate);
      if (deck) {
        deck.setAttribute("tabindex", "-1");
        /* Only steal focus when the gate form was just used; on an already
           unlocked load the skip link must stay first in the tab order. */
        if (moveFocus) deck.focus({ preventScroll: true });
      }
      P.start();
    }

    if (w.__gateAllow) {
      unlock();
      return;
    }
    if (!gate || !form || !input || !error) return;

    input.focus();
    w.requestAnimationFrame(function () {
      input.focus();
    });

    function fail(msg) {
      error.textContent = msg;
      input.setAttribute("aria-invalid", "true");
      input.focus();
      input.select();
    }

    input.addEventListener("input", function () {
      if (error.textContent) error.textContent = "";
      input.removeAttribute("aria-invalid");
    });

    var busy = false;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (busy) return;
      var Gate = w.PortfolioGate;
      if (!Gate || typeof Gate.verifySync !== "function") {
        fail("The password check could not run in this browser.");
        return;
      }
      var raw = input.value;
      if (!raw) {
        fail("Enter the password.");
        return;
      }
      busy = true;
      if (submit) submit.disabled = true;
      error.textContent = "";
      /* Paste-friendly: as typed first, then trimmed (stray space or newline from a paste). */
      var tries = raw.trim() !== raw && raw.trim() ? [raw, raw.trim()] : [raw];
      tries
        .reduce(function (p, v) {
          return p.then(function (ok) {
            return ok || check(Gate, v);
          });
        }, Promise.resolve(false))
        .then(function (ok) {
          if (ok) {
            Gate.grant(KEY);
            input.value = "";
            unlock(true);
          } else {
            fail("That password did not match.");
          }
        })
        .catch(function () {
          fail("The password check could not run in this browser.");
        })
        .then(function () {
          busy = false;
          if (submit) submit.disabled = false;
        });
    });
  }

  P.initGate = init;
})(window, document);
