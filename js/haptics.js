/**
 * Haptics: small taps on touch devices (home and about pages).
 *
 * Android uses the Vibration API; iOS falls back to the library's hidden
 * Safari switch. Independent of the SFX toggle, off under reduced motion.
 */
import { b as WebHaptics } from "./vendor/web-haptics.js";

// First match wins, so a link inside a card feels like the card.
const TAPS = [
  [".orb-cta, .theme-switch, [data-theme-set]", "light"],
  [
    ".gfq-badge, .vipul-chat-close, #footer-contact-trigger, [data-chat-open], [data-pw-request]",
    "light",
  ],
  [".featured-stack .post-item, .more-work-card", "medium"],
  ["a[href]", "selection"],
];

const touch = window.matchMedia("(pointer: coarse)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const haptics = new WebHaptics();

function play(preset) {
  if (touch.matches && !reducedMotion.matches) haptics.trigger(preset);
}

// Capture on window: some card handlers stop propagation at document level.
window.addEventListener(
  "click",
  (e) => {
    // The iOS fallback clicks its own hidden switch; ignore scripted clicks.
    if (!e.isTrusted || !(e.target instanceof Element)) return;
    const tap = TAPS.find(([selector]) => e.target.closest(selector));
    if (tap) play(tap[1]);
  },
  true
);

// Case study password, reported by js/password-feedback.js.
document.addEventListener("password-result", (e) => play(e.detail.ok ? "success" : "error"));
