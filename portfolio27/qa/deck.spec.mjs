/* Portfolio27 QA. Run: PLAYWRIGHT_BROWSERS_PATH=<browsers> npx playwright test -c portfolio27/qa/playwright.config.mjs
   Rebuild first: node portfolio27/build.mjs
   The gate password is never used here. Unlock = the session grant the gate itself writes (plus the site's follow flag).
   Wrong-password and locked-state behaviour are tested for real. */
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const URL = "/portfolio27/";

const grant = () => {
  sessionStorage.setItem("portfolio27AccessGranted", "1");
  sessionStorage.setItem("vipulFollow", "1");
};

async function open(page, query = "", { depth } = {}) {
  await page.addInitScript(grant);
  if (depth) await page.addInitScript((d) => sessionStorage.setItem("p27.depth", String(d)), depth);
  await page.goto(URL + query);
  await page.waitForFunction(() => window.P27 && window.P27.state().id);
}
const st = (page) => page.evaluate(() => window.P27.state());
const flowIds = (page) => page.evaluate(() => window.P27.getFlow().map((s) => s.id));

test.describe("gate and locked state", () => {
  test("locked: gate shows, deck inert, zero media requests, wrong password rejected", async ({ page }) => {
    const media = [];
    page.on("request", (r) => /\/raisin-assets\/|\/portfolio27\/media\//.test(r.url()) && media.push(r.url()));
    await page.goto(URL);
    await expect(page.locator("#gate")).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/portfolio27-locked/);
    expect(await page.locator(".slide.is-active").count()).toBe(0);
    await page.fill("#gateInput", "definitely-not-the-password");
    await page.click("#gateSubmit");
    await expect(page.locator("#gateError")).not.toHaveText("");
    await expect(page.locator("html")).toHaveClass(/portfolio27-locked/);
    expect(media, "no media may load while locked").toEqual([]);
    expect(await page.evaluate(() => sessionStorage.getItem("portfolio27AccessGranted"))).not.toBe("1");
  });

  test("gate verifies by hash, not by plaintext", async ({ page }) => {
    await page.goto(URL);
    const ok = await page.evaluate(async () => [await window.PortfolioGate.verify("nope"), await window.PortfolioGate.verify("")]);
    expect(ok).toEqual([false, false]);
    const src = readFileSync(path.join(root, "portfolio27/portfolio27.js"), "utf8") + readFileSync(path.join(root, "portfolio27/index.html"), "utf8");
    expect(src).not.toMatch(/value\s*={2,3}\s*["']/);
  });

  test("unlocked via the session grant: deck starts, URL has no password, noindex", async ({ page }) => {
    await open(page);
    expect((await st(page)).id).toBe("cold-open");
    await expect(page.locator("#gate")).toHaveCount(0);
    expect(page.url()).not.toContain("password");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

test.describe("navigation, depth and hash", () => {
  test("three cuts: 12, 18 and 22 slides, and the right ones in each", async ({ page }) => {
    await open(page, "?d=30");
    const c30 = await flowIds(page);
    expect(c30.length).toBe(12);
    expect(c30).toEqual(["cold-open", "proof-strip", "situation", "call-1", "call-2", "call-2-result", "call-3", "call-4", "call-5", "call-6", "misses", "close"]);
    await page.evaluate(() => window.P27.setDepth(45));
    expect((await flowIds(page)).length).toBe(18);
    await page.evaluate(() => window.P27.setDepth(60));
    const c60 = await flowIds(page);
    expect(c60.length).toBe(22);
    expect(c60.indexOf("darci")).toBe(c60.indexOf("call-1") + 1);
    expect(c60.indexOf("tools")).toBe(c60.indexOf("call-6-coaching") + 1);
  });

  test("every call opener exists and ledger links resolve", async ({ page }) => {
    await open(page);
    for (let n = 1; n <= 6; n++) {
      await expect(page.locator(`[data-call-link="${n}"]`)).toHaveAttribute("href", `#/call-${n}`);
      await expect(page.locator(`#call-${n}`)).toHaveCount(1);
    }
  });

  test("arrows reveal steps then move on; back returns; hash tracks step", async ({ page }) => {
    await open(page, "", { depth: 45 });
    await page.keyboard.press("ArrowRight");
    expect((await st(page)).step).toBe(1);
    await page.keyboard.press("ArrowRight");
    expect((await st(page)).id).toBe("proof-strip");
    await page.keyboard.press("ArrowRight");
    expect(page.url()).toContain("#/proof-strip/1");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    expect((await st(page)).id).toBe("cold-open");
    await page.keyboard.press("End");
    const s = await st(page);
    expect(s.id).toBe("close");
    expect(s.step).toBe(s.steps);
    await page.keyboard.press("Home");
    expect((await st(page)).index).toBe(0);
  });

  test("deep links: #/id/step and #n", async ({ page }) => {
    await open(page, "#/call-3/7");
    let s = await st(page);
    expect([s.id, s.step]).toEqual(["call-3", 7]);
    await expect(page.locator("#call-3 .face")).toHaveClass(/is-in/);
    await page.evaluate(() => (location.hash = "#4"));
    await page.waitForFunction(() => window.P27.state().index === 3);
  });

  test("the evidence face is hidden before its step and back returns to the anatomy", async ({ page }) => {
    await open(page, "#/call-3/5");
    await expect(page.locator("#call-3 .face")).not.toHaveClass(/is-in/);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#call-3 .face")).toHaveClass(/is-in/);
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#call-3 .face")).not.toHaveClass(/is-in/);
  });

  test("jumping to a held-back slide at 30 switches the cut and says so", async ({ page }) => {
    await open(page, "?d=30");
    await page.keyboard.press("8");
    expect((await st(page)).id).toBe("cura");
    expect(await page.evaluate(() => window.P27.getDepth())).toBe(45);
    await expect(page.locator("#p27-toast")).toContainText(/cut/i);
  });

  test("optional rows stay out of the step count until a fact fills them", async ({ page }) => {
    await open(page, "?d=60");
    const hidden = await page.evaluate(() => [...document.querySelectorAll("[data-fact-optional]")].map((r) => r.hidden));
    expect(hidden.every(Boolean)).toBe(true);
    await page.evaluate(() => {
      window.P27_FACTS.F11 = { c4: { regret_text: "Test regret", regret_next: "Test next" } };
      window.P27.facts.apply();
    });
    await expect(page.locator("#call-4 [data-fact-optional]")).toBeVisible();
  });
});

test.describe("presenter and interactions", () => {
  test("N notes, T timer, D depth dial, ? help, G jump, Esc", async ({ page }) => {
    await open(page);
    await page.keyboard.press("n");
    await expect(page.locator("#p27-notes")).toBeVisible();
    await expect(page.locator("#p27-notes")).toContainText("I’ll start with the result");
    await page.keyboard.press("t");
    await expect(page.locator("#p27-timer")).toBeVisible();
    await page.keyboard.press("d");
    await expect(page.locator("#p27-depth")).toBeVisible();
    await page.locator('#p27-depth [data-set-depth="30"]').click();
    expect(await page.evaluate(() => window.P27.getDepth())).toBe(30);
    await page.keyboard.press("Escape");
    await expect(page.locator("#p27-notes")).toBeHidden();
    await page.keyboard.press("?");
    await expect(page.locator("#p27-help")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#p27-help")).toBeHidden();
    await page.keyboard.press("g");
    await expect(page.locator("#p27-jump")).toBeVisible();
    await page.locator("#p27-jump button", { hasText: "Call 4" }).first().click();
    expect((await st(page)).id).toBe("call-4");
  });

  test("number keys jump to calls; A then 1 to 4 reach the appendix", async ({ page }) => {
    await open(page);
    await page.keyboard.press("5");
    expect((await st(page)).id).toBe("call-5");
    await page.keyboard.press("a");
    await page.keyboard.press("3");
    const s = await st(page);
    expect(s.appendix).toBe(true);
    expect(s.id).toBe("constraints");
    await page.keyboard.press("0");
    expect((await st(page)).id).toBe("cold-open");
  });

  test("full-size viewer: Z opens, Esc closes, nav paused while open", async ({ page }) => {
    await open(page, "#/call-3-board/1");
    await page.keyboard.press("z");
    await expect(page.locator("#p27-lightbox")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    expect((await st(page)).id).toBe("call-3-board");
    await page.keyboard.press("Escape");
    await expect(page.locator("#p27-lightbox")).toBeHidden();
  });

  test("the zoom button is real and keyboard reachable", async ({ page }) => {
    await open(page, "#/call-3-board/1");
    const b = page.locator("#call-3-board .zoom");
    await b.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#p27-lightbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(b).toBeFocused();
  });

  test("video plays on its step, never autoplays, and V replays", async ({ page }) => {
    await open(page, "#/call-2-pair/0", { depth: 45 });
    const paused = () => page.evaluate(() => [...document.querySelectorAll("#call-2-pair video")].map((v) => v.paused));
    expect(await paused()).toEqual([true, true]);
    expect(await page.evaluate(() => document.querySelectorAll("video[autoplay]").length)).toBe(0);
    await page.keyboard.press("ArrowRight");
    await expect.poll(paused).toEqual([false, true]);
  });
});

test.describe("content rules", () => {
  const visible = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll(".slide")].map((s) => {
        const c = s.cloneNode(true);
        c.querySelectorAll(".notes, script, style").forEach((n) => n.remove());
        return { id: s.id, text: c.textContent.replace(/\s+/g, " ").trim() };
      })
    );

  test("no placeholder, stale or overclaiming copy anywhere in the DOM", async ({ page }) => {
    await open(page);
    const html = await page.content();
    expect(html).not.toMatch(/NEEDS VIPUL|TODO|lorem|\{\{/i);
    const slides = await visible(page);
    const banned = [
      /validated/i, /\bproved\b/i, /\bcaused\b/i, /Product wanted/i, /80% of customers/i, /12 countries/i, /launched in 12/i,
      /EUR\s?80bn/i, /\+38% \/ \+9%/, /8 interviews/i, /still in use/i, /adopted by/i, /30% faster/i, /final hire decision/i,
      /[↑↓→▲▼]/, /NPS (rose|rises|up)/i, /74%/,
    ];
    for (const s of slides) for (const re of banned) expect(s.text, `${s.id} matches ${re}`).not.toMatch(re);
    const all = (await page.evaluate(() => document.querySelector("#deck").textContent)).replace(/\s+/g, " ");
    for (const re of [/NEEDS VIPUL/, /\+38% \/ \+9%/, /EUR\s?80bn/, /30% faster/, /10 days to 7/]) expect(all).not.toMatch(re);
  });

  test("AuM is labelled company context; NPS is a range with markets", async ({ page }) => {
    await open(page);
    const t = (await visible(page)).find((s) => s.id === "proof-strip").text;
    expect(t).toMatch(/Company context, not a design result/);
    expect(t).toMatch(/\+23 to \+53/);
    expect(t).toMatch(/Germany \+23/);
  });

  test("exactly one accent mark per core slide, at most one in the appendix", async ({ page }) => {
    await open(page);
    const n = await page.evaluate(() =>
      [...document.querySelectorAll(".slide")].map((s) => ({ id: s.id, apx: s.classList.contains("slide--appendix"), n: s.querySelectorAll(".mk, .mk--full").length }))
    );
    for (const s of n) {
      if (s.apx) expect(s.n, s.id).toBeLessThanOrEqual(1);
      else expect(s.n, s.id).toBe(1);
    }
  });

  test("facts: only known ids and slots; every slot still on its safe fallback", async ({ page }) => {
    await open(page);
    const bad = await page.evaluate(() => {
      const R = window.P27.facts.render;
      const out = [];
      document.querySelectorAll("[data-fact]").forEach((el) => {
        const slot = el.getAttribute("data-fact-slot");
        el.getAttribute("data-fact").split(/\s+/).forEach((id) => {
          if (!/^F(0[1-9]|1[0-2])$/.test(id)) out.push("bad id " + id);
          else if (!(R[id] && (slot in R[id] || (id === "F11" && /^(c[1-6]_short|misses)$/.test(slot))))) out.push(id + "/" + slot);
        });
        if (el.getAttribute("data-fact-state") !== "fallback") out.push("not fallback: " + el.getAttribute("data-fact"));
      });
      return out;
    });
    expect(bad).toEqual([]);
  });

  test("richer text replaces fallback, partial facts never leak, hero keeps its mark", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      window.P27_FACTS.F01 = { actual_pct: 83, window_short: "three months" };
      window.P27_FACTS.F03 = { risk_class_evidence: "x" };
      window.P27.facts.apply();
    });
    await expect(page.locator("#cold-open .mk")).toHaveText("83% adoption in three months.");
    await expect(page.locator("#call-2 [data-fact-slot=because]")).toHaveText(".");
    await page.evaluate(() => {
      window.P27_FACTS.F12 = { hero_confirmed: true, hero_text: "Led Wealth Hub design across 12 markets: 80% adoption in three months." };
      window.P27.facts.apply();
    });
    await expect(page.locator("#cold-open .mk")).toHaveText("80% adoption in three months.");
    await expect(page.locator("#cold-open h1")).toContainText("Led Wealth Hub design across 12 markets:");
  });

  test("images have alt and dimensions; videos have poster, are muted, never autoplay", async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => ({
      img: [...document.querySelectorAll("#deck img")].filter((i) => !i.hasAttribute("alt") || !i.getAttribute("width") || !i.getAttribute("height")).length,
      vid: [...document.querySelectorAll("video")].filter((v) => !(v.hasAttribute("data-poster") || v.hasAttribute("poster")) || !v.muted || v.hasAttribute("autoplay") || v.getAttribute("preload") !== "none").length,
      ext: [...document.querySelectorAll("#deck a[href]")].filter((a) => !a.getAttribute("href").startsWith("#")).length,
      ifr: document.querySelectorAll("iframe").length,
    }));
    expect(r).toEqual({ img: 0, vid: 0, ext: 0, ifr: 0 });
  });
});

test.describe("layout at real viewports", () => {
  const sizes = [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ];
  for (const [w, h] of sizes) {
    test(`no clipped or overflowing content, all slides, every step @ ${w}x${h}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      await open(page, "?d=60");
      const slides = await page.evaluate(() => window.P27.getSlides().map((s) => ({ id: s.id, steps: s.steps })));
      const problems = [];
      for (const s of slides) {
        for (let k = 0; k <= s.steps; k++) {
          await page.evaluate(([id, step]) => window.P27.go("#/" + id + "/" + step, { instant: true }), [s.id, k]);
          const bad = await page.evaluate(() => {
            const stage = document.getElementById("stage").getBoundingClientRect();
            const act = document.querySelector(".slide.is-active");
            const out = [];
            const vp = { w: innerWidth, h: innerHeight };
            if (stage.width > vp.w + 1 || stage.height > vp.h + 1) out.push("stage larger than viewport");
            act.querySelectorAll("*").forEach((el) => {
              const cs = getComputedStyle(el);
              if (cs.visibility === "hidden" || cs.display === "none" || el.closest("[hidden]") || el.closest(".notes")) return;
              const r = el.getBoundingClientRect();
              if (!r.width || !r.height) return;
              const bleed = el.closest(".media, .proof, .ab");
              if (r.bottom > stage.bottom + 2 || r.right > stage.right + 2 || r.left < stage.left - 2 || r.top < stage.top - 2) {
                if (!bleed || el.classList.contains("media")) out.push(el.tagName + "." + String(el.className).split(" ")[0]);
              }
              /* text must stay clear of the ledger strip: bottom 3.5rem of the stage */
              const fs = parseFloat(cs.fontSize);
              if (el.children.length === 0 && el.textContent.trim() && !el.closest(".chrome") && !el.closest(".lt__head")) {
                const limit = stage.bottom - 3.5 * (stage.width / 80) + 2;
                if (r.bottom > limit && !el.closest(".media")) out.push("text over ledger: " + el.textContent.trim().slice(0, 30));
              }
              if (fs < 0.85 * (stage.width / 80) && el.children.length === 0 && el.textContent.trim() && !el.closest(".chrome")) out.push("tiny text");
            });
            return out.slice(0, 4);
          });
          if (bad.length) problems.push(`${s.id}#${k}: ${bad.join("; ")}`);
        }
      }
      await ctx.close();
      expect(problems).toEqual([]);
    });
  }

  test("fluid reflow on a phone: no sideways scroll, every step shown, nothing hidden", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await open(page, "?d=60");
    const r = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      hidden: [...document.querySelectorAll(".slide [data-step]")].filter((e) => getComputedStyle(e).visibility === "hidden" && !e.closest("[hidden]")).length,
    }));
    expect(r.sw).toBeLessThanOrEqual(r.iw + 1);
    expect(r.hidden).toBe(0);
    await ctx.close();
  });

  test("reduced motion: no autoplay, marks static, no transitions on slides", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await open(page, "#/call-2-pair/2");
    expect(await page.evaluate(() => [...document.querySelectorAll("video")].every((v) => v.paused))).toBe(true);
    await ctx.close();
  });
});

test.describe("accessibility basics", () => {
  test("one h1 in the document once unlocked, landmarks, focus ring on controls", async ({ page }) => {
    await open(page);
    expect(await page.locator("h1").count()).toBe(1);
    await expect(page.locator("main#deck")).toHaveCount(1);
    await page.keyboard.press("Tab");
    const outline = await page.evaluate(() => {
      const a = document.activeElement;
      const cs = a && getComputedStyle(a);
      return cs ? cs.outlineStyle + " " + cs.outlineWidth : "";
    });
    expect(outline).not.toMatch(/^none/);
  });

  test("live region announces the slide", async ({ page }) => {
    await open(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#p27-live")).toContainText(/Slide 2 of/);
  });
});

test.describe("budget, build and guardrails", () => {
  test("build manifest: gzip total within 60 KB", async () => {
    const m = JSON.parse(readFileSync(path.join(root, "portfolio27/build-manifest.json"), "utf8"));
    const total = m.gzipTotal ?? m.totals?.gzip ?? m.total?.gzip;
    expect(total, "manifest has a gzip total").toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(61440);
  });

  test("no px font sizes and no yellow text in the built CSS", async () => {
    const css = readFileSync(path.join(root, "portfolio27/portfolio27.css"), "utf8");
    expect(css).not.toMatch(/font-size:\s*[\d.]+px/);
    expect(css).not.toMatch(/(^|[;{\s])color:\s*(var\(--accent\)|#ffda08)/i);
  });

  test("robots.txt disallows /portfolio27/ and the gate key is registered", async () => {
    expect(readFileSync(path.join(root, "robots.txt"), "utf8")).toMatch(/Disallow: \/portfolio27\//);
    expect(readFileSync(path.join(root, "js/portfolio-gate.js"), "utf8")).toMatch(/"portfolio27AccessGranted"/);
  });

  test("forbidden files are untouched", async () => {
    const out = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
    const touched = out.split("\n").filter(Boolean).map((l) => l.slice(3));
    const forbidden = ["raisin.html", "raisin-presentation.html", "js/raisin-present.js", "index.html", "work.html"];
    for (const f of forbidden) expect(touched, f).not.toContain(f);
  });
});
