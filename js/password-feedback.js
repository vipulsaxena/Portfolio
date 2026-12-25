/**
 * Wrong password: a short shake on the field, and the message eases in.
 * Used by the home page pop-ups and the case study password screens.
 *
 * Under reduced motion nothing moves; the red field and message still show.
 * Dispatches "password-result" ({ ok }) on the form so haptics can follow.
 */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
  var wasHidden = true;

  function parts(form) {
    var error = form.querySelector(".pw-error");
    var input = form.querySelector(".pw-input");
    return error && input ? { error: error, input: input } : null;
  }

  function shake(input) {
    input.animate(
      [0, -6, 5, -3, 2, 0].map(function (x) {
        return { transform: "translateX(" + x + "px)" };
      }),
      { duration: 360, easing: "ease-out" }
    );
  }

  // Its space is reserved in portfolio-gate-previews.css, so the box never resizes.
  function easeIn(error) {
    error.animate(
      [
        { opacity: 0, transform: "translateY(-4px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 320, easing: EASE_OUT }
    );
  }

  // The page's own handler shows the message when the password is wrong, so
  // clear it first and read the result afterwards.
  window.addEventListener(
    "submit",
    function (e) {
      var p = parts(e.target);
      if (!p) return;
      wasHidden = p.error.hidden;
      p.error.hidden = true;
    },
    true
  );

  window.addEventListener("submit", function (e) {
    var p = parts(e.target);
    if (!p) return;
    var ok = p.error.hidden;
    if (ok) {
      p.input.removeAttribute("aria-invalid");
    } else {
      p.input.setAttribute("aria-invalid", "true");
      p.input.setAttribute("aria-describedby", p.error.id);
      if (!reduced.matches) {
        shake(p.input);
        if (wasHidden) easeIn(p.error);
      }
    }
    e.target.dispatchEvent(new CustomEvent("password-result", { bubbles: true, detail: { ok: ok } }));
  });

  // Typing again clears the red field.
  document.addEventListener("input", function (e) {
    if (e.target.matches(".pw-input[aria-invalid]")) e.target.removeAttribute("aria-invalid");
  });

  // So does reopening a pop-up, which hides the message.
  document.querySelectorAll(".pw-error").forEach(function (error) {
    new MutationObserver(function () {
      if (error.hidden) parts(error.closest("form")).input.removeAttribute("aria-invalid");
    }).observe(error, { attributes: true, attributeFilter: ["hidden"] });
  });
})();
