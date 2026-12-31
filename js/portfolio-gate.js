/**
 * Browser side of the case study password. The server checks it and decides
 * what to send (site/src/); nothing here can open a locked page.
 */
(function (global) {
  "use strict";

  var MESSAGES = {
    wrong: "Incorrect password. Please try again.",
    limited: "Too many tries. Wait a minute and try again.",
    error: "Couldn't check the password. Please try again.",
  };

  /** Resolves to "ok", "wrong", "limited" or "error". */
  function unlock(password) {
    return fetch("/auth/unlock", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: String(password) }),
    }).then(
      function (res) {
        return res.ok ? "ok" : { 401: "wrong", 429: "limited" }[res.status] || "error";
      },
      function () {
        return "error";
      }
    );
  }

  /** For labels only: a readable note that the server signed this browser in. */
  function isUnlocked() {
    return /(?:^|;\s*)folio_ui=(?:all|follow)(?:;|$)/.test(document.cookie);
  }

  /** Wires a .pw-form: checks the password, shows the message, calls onOk. */
  function handleForm(form, onOk) {
    var input = form.querySelector(".pw-input");
    var error = form.querySelector(".pw-error");
    var busy = false;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      busy = true;
      (input.value ? unlock(input.value) : Promise.resolve("wrong")).then(function (result) {
        busy = false;
        var ok = result === "ok";
        if (!ok) {
          error.textContent = MESSAGES[result];
          error.hidden = false;
          input.focus();
          input.select();
        }
        form.dispatchEvent(new CustomEvent("password-checked", { bubbles: true, detail: { ok: ok } }));
        if (ok) onOk();
      });
    });
  }

  /** Home cards: drives the cover badge, the hover cursor and the screen reader label. */
  function syncCards() {
    var open = isUnlocked();
    document.querySelectorAll(".trg_cnt[data-company]").forEach(function (card) {
      var title = card.querySelector(".title");
      card.setAttribute("data-access", open ? "open" : "locked");
      if (title) {
        card.setAttribute("aria-label", title.textContent.trim() + (open ? "" : ", password protected"));
      }
    });
  }

  /** ?password= links: take it out of the address, then check it. */
  function checkLink() {
    var url = new URL(location.href);
    var password = url.searchParams.get("password");
    if (password === null) return Promise.resolve();
    url.searchParams.delete("password");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    return unlock(password);
  }

  global.PortfolioGate = { unlock: unlock, isUnlocked: isUnlocked, handleForm: handleForm, syncCards: syncCards, fromLink: checkLink() };
})(window);
