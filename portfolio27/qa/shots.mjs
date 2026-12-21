/* Visual review harness: one PNG per slide per step.
   Usage: node portfolio27/qa/shots.mjs [width] [height] [onlyIdRegex]
   Unlocks by setting the session grant flag. It never needs or handles the password. */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const W = Number(process.argv[2] || 1280);
const H = Number(process.argv[3] || 720);
const only = process.argv[4] ? new RegExp(process.argv[4]) : null;
const out = `portfolio27/qa/.shots/${W}x${H}`;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, reducedMotion: "reduce" });
await ctx.addInitScript(() => {
  /* A returning, already-authorised session: the grant for this gate plus the site's follow flag. */
  sessionStorage.setItem("portfolio27AccessGranted", "1");
  sessionStorage.setItem("vipulFollow", "1");
  sessionStorage.setItem("p27.depth", "60");
});
const page = await ctx.newPage();
const problems = [];
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && problems.push(`console ${m.type()}: ${m.text()}`));
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("response", (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()} ${r.url()}`));

await page.goto("http://127.0.0.1:4173/portfolio27/?d=60");
await page.waitForFunction(() => window.P27 && window.P27.state && window.P27.state().id);
const slides = await page.evaluate(() => window.P27.getSlides().map((s) => ({ id: s.id, steps: s.steps })));

for (const s of slides) {
  if (only && !only.test(s.id)) continue;
  for (let k = 0; k <= s.steps; k++) {
    await page.evaluate(([id, step]) => window.P27.go("#/" + id + "/" + step, { instant: true }), [s.id, k]);
    await page.waitForTimeout(350);
    const overflow = await page.evaluate(() => {
      const st = document.getElementById("stage").getBoundingClientRect();
      const act = document.querySelector(".slide.is-active");
      const bad = [];
      if (!act) return bad;
      act.querySelectorAll("*").forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0") return;
        if (el.closest("[hidden]") || el.closest(".notes")) return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (r.bottom > st.bottom + 2 || r.right > st.right + 2 || r.left < st.left - 2 || r.top < st.top - 2) {
          if (!el.closest(".media") || el.classList.contains("media")) bad.push(`${el.tagName.toLowerCase()}.${(el.className || "").toString().split(" ")[0]} bottom=${Math.round(r.bottom - st.bottom)} right=${Math.round(r.right - st.right)}`);
        }
      });
      return bad.slice(0, 5);
    });
    if (overflow.length) problems.push(`overflow ${s.id}#${k}: ${overflow.join("; ")}`);
    await page.screenshot({ path: `${out}/${s.id}_${String(k).padStart(2, "0")}.png` });
  }
}
await browser.close();
console.log(`slides: ${slides.length}`);
console.log(problems.length ? problems.join("\n") : "no console/network/overflow problems");
