/**
 * Morphs the Luminescence and SFX labels between values (home and about).
 *
 * torph loads once the page is idle. Until then, or if it never arrives, the
 * labels change instantly, so callers always go through `LabelMorph` if it
 * exists and set the text themselves if it doesn't.
 */
const SELECTOR = "#cta-cluster .hud-value";

async function init() {
  const { TextMorph } = await import("./vendor/torph.js");
  const morphs = new WeakMap();

  document.querySelectorAll(SELECTOR).forEach((element) => {
    const text = element.textContent;
    const morph = new TextMorph({ element });
    morph.update(text); // the first update only sets the text
    morphs.set(element, morph);
  });

  window.LabelMorph = {
    set(element, text) {
      const morph = morphs.get(element);
      if (morph) morph.update(text);
      else element.textContent = text;
    },
  };
}

function whenIdle() {
  if ("requestIdleCallback" in window) requestIdleCallback(init, { timeout: 3000 });
  else setTimeout(init, 300);
}

if (document.readyState === "complete") whenIdle();
else window.addEventListener("load", whenIdle, { once: true });
