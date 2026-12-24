/* Portfolio27 QA. Run: npx playwright test -c portfolio27/qa/playwright.config.mjs   (rebuild first: node portfolio27/build.mjs)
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
async function open(page, hash = "") {
  await page.addInitScript(grant);
  await page.goto(URL + hash);
  await page.waitForFunction(() => window.P27 && window.P27.state().id);
}
const st = (page) => page.evaluate(() => window.P27.state());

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

  test("unlocked via the session grant: deck starts, noindex, gate removed", async ({ page }) => {
    await open(page);
    expect((await st(page)).id).toBe("hello");
    await expect(page.locator("#gate")).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

test.describe("navigation", () => {
  test("28 slides in the approved order, with talk budgets summing to about 38 minutes", async ({ page }) => {
    await open(page);
    const s = await page.evaluate(() => P27.getSlides().map((x) => [x.id, x.budget]));
    expect(s.length).toBe(28);
    expect(s[0][0]).toBe("hello");
    expect(s[1][0]).toBe("raisin");
    expect(s[5][0]).toBe("the-structure");
    expect(s[15][0]).toBe("home");
    expect(s[27][0]).toBe("thanks");
    const min = s.reduce((a, x) => a + x[1], 0) / 60;
    expect(min).toBeGreaterThan(36);
    expect(min).toBeLessThan(41);
  });

  test("arrows reveal steps, then move on; back returns; hash tracks", async ({ page }) => {
    await open(page, "#/the-problem");
    await expect(page.locator("#the-problem .pb-m")).not.toHaveClass(/is-on/);
    await page.keyboard.press("ArrowRight");
    expect((await st(page)).step).toBe(1);
    await expect(page.locator("#the-problem")).toHaveClass(/st-1/);
    await expect(page.locator("#the-problem .pb-m")).toHaveClass(/is-on/);
    expect(page.url()).toContain("#/the-problem/1");
    await page.keyboard.press("ArrowRight");
    expect((await st(page)).id).toBe("key-jobs");
    await page.keyboard.press("ArrowLeft");
    expect(await st(page)).toMatchObject({ id: "the-problem", step: 1 });
    await page.keyboard.press("ArrowLeft");
    expect((await st(page)).step).toBe(0);
    await expect(page.locator("#the-problem")).not.toHaveClass(/st-1/);
  });

  test("deep links: #/id/step and #n; Home and End", async ({ page }) => {
    await open(page, "#/the-problem/1");
    expect(await st(page)).toMatchObject({ id: "the-problem", step: 1 });
    await page.evaluate(() => (location.hash = "#16"));
    await expect.poll(async () => (await st(page)).id).toBe("home");
    await page.keyboard.press("End");
    expect((await st(page)).id).toBe("thanks");
    await page.keyboard.press("Home");
    expect((await st(page)).id).toBe("hello");
  });

  test("the home magnifier counts up to the values in the UI behind it", async ({ page }) => {
    await open(page, "#/home");
    await expect(page.locator("#home .vl b span").first()).toHaveText("602,972.41", { timeout: 8000 });
    await expect(page.locator("#home .vl b span").nth(1)).toHaveText("24,987.00", { timeout: 8000 });
  });
});

test.describe("presenter", () => {
  test("N notes, T timer, G jump, ? help, Esc", async ({ page }) => {
    await open(page, "#/the-problem");
    await page.keyboard.press("n");
    await expect(page.locator("#p27-notes")).toBeVisible();
    await expect(page.locator("#p27-notes")).toContainText("twelve customer markets");
    await page.keyboard.press("n");
    await expect(page.locator("#p27-notes")).toBeHidden();
    await page.keyboard.press("t");
    await expect(page.locator("#p27-timer")).toBeVisible();
    await expect(page.locator("#p27-timer")).toContainText("of 39:00");
    await page.keyboard.press("g");
    await expect(page.locator("#p27-jump")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    expect((await st(page)).id, "nav paused while a modal is open").toBe("the-problem");
    await page.keyboard.press("Escape");
    await expect(page.locator("#p27-jump")).toBeHidden();
    await page.keyboard.press("?");
    await expect(page.locator("#p27-help")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("g");
    await page.locator(".jump__item").nth(23).click();
    expect((await st(page)).id).toBe("the-team");
  });

  test("every slide has speaker notes", async ({ page }) => {
    await open(page);
    const empty = await page.evaluate(() => P27.getSlides().filter((s) => s.notes.length < 20).map((s) => s.id));
    expect(empty).toEqual([]);
  });
});

test.describe("content rules", () => {
  test("no raw placeholder tokens; open items are visible 'To add' chips only", async ({ page }) => {
    await open(page);
    const txt = await page.evaluate(() => document.getElementById("deck").innerText);
    expect(txt).not.toMatch(/NEEDS VIPUL|ASSET:|TODO|lorem/i);
    const ph = await page.evaluate(() => [...document.querySelectorAll("#deck .ph")].map((e) => e.textContent));
    for (const t of ph) expect(t).toMatch(/^To add: /);
  });

  test("on-screen words stay lean (Gate 3 budget plus the round-2 additions)", async ({ page }) => {
    await open(page);
    const words = await page.evaluate(() =>
      [...document.querySelectorAll("#deck .slide")]
        .map((s) => {
          const c = s.cloneNode(true);
          /* .is-ui, .ko-f: rebuilt product UI (like a screenshot), not slide copy */
          c.querySelectorAll(".notes, .sr, .ph, .is-ui, .ko-f, [aria-hidden=\"true\"]").forEach((n) => n.remove());
          return c.textContent;
        })
        .join(" ")
        .split(/\s+/)
        .filter((w) => /[a-z]/i.test(w)).length
    );
    console.log("on-screen words:", words);
    expect(words).toBeLessThanOrEqual(250); // +10 for the round-6 mono eyebrows
  });

  test("images have alt and dimensions; videos have poster, are muted, never autoplay", async ({ page }) => {
    await open(page);
    const bad = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll("#deck img").forEach((i) => {
        if ((!i.alt && !i.closest('[aria-hidden="true"]')) || !i.getAttribute("width") || !i.getAttribute("height")) out.push(i.outerHTML.slice(0, 80));
      });
      document.querySelectorAll("#deck video").forEach((v) => {
        if (v.autoplay || !v.muted || !(v.getAttribute("poster") || v.getAttribute("data-poster"))) out.push(v.outerHTML.slice(0, 80));
      });
      return out;
    });
    expect(bad).toEqual([]);
  });

  test("never more than one screenshot visible at a time on a slide", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await open(page);
    const n = (await st(page)).total;
    const bad = [];
    /* Allowed: intro coverflow, Raisin mockup photos, the Wealth Hub component wall, before/after, a UI with its lifted component, the Maze numbers beside their report, and the shipped app in light and dark. */
    const allow = new Set(["hello", "raisin", "before-after", "home", "the-outcome", "the-test", "shipped"]);
    for (let i = 0; i < n; i++) {
      await page.evaluate((i) => P27.go(i, 99), i);
      const r = await page.evaluate(() => {
        const a = document.querySelector(".slide.is-active");
        const vis = [...a.querySelectorAll("img, video")].filter((m) => {
          let e = m;
          while (e && e !== a) {
            const cs = getComputedStyle(e);
            if (cs.opacity === "0" || cs.display === "none") return false;
            e = e.parentElement;
          }
          return true;
        });
        return [a.id, vis.length];
      });
      if (!allow.has(r[0]) && r[1] > 1) bad.push(r.join(": "));
    }
    expect(bad).toEqual([]);
    await ctx.close();
  });

  test("every media file the deck references exists", async ({ page, request }) => {
    await open(page);
    const urls = await page.evaluate(() =>
      [...document.querySelectorAll("#deck [data-src], #deck [src], #deck [data-poster], #deck [poster]")].flatMap((e) =>
        ["data-src", "src", "data-poster", "poster"].map((a) => e.getAttribute(a)).filter(Boolean)
      )
    );
    for (const u of [...new Set(urls)]) expect((await request.get(u)).status(), u).toBe(200);
  });
});

test.describe("layout", () => {
  for (const [w, h] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [390, 844],
  ]) {
    test(`canvas fits the viewport, text stays on the canvas @ ${w}x${h}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      await open(page);
      await page.evaluate(() => document.fonts.ready);
      const n = (await st(page)).total;
      const problems = [];
      for (let i = 0; i < n; i++) {
        await page.evaluate((i) => P27.go(i, 99), i);
        await page.waitForTimeout(250);
        problems.push(
          ...(await page.evaluate(() => {
            const d = document.getElementById("deck").getBoundingClientRect();
            const vw = innerWidth;
            const vh = innerHeight;
            const out = [];
            if (d.width > vw + 1 || d.height > vh + 1) out.push("canvas larger than viewport");
            const act = document.querySelector(".slide.is-active");
            act.querySelectorAll("h1, h2, p, .ph, .lab, .pill").forEach((el) => {
              if (el.closest(".notes, .sr") || el.classList.contains("sr")) return;
              const r = el.getBoundingClientRect();
              if (!r.width) return;
              if (r.left < d.left - 2 || r.right > d.right + 2 || r.top < d.top - 2 || r.bottom > d.bottom + 2)
                out.push(act.id + ": " + el.tagName + " " + el.textContent.trim().slice(0, 30));
              if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== "visible") out.push(act.id + ": clipped " + el.textContent.slice(0, 30));
            });
            return out;
          }))
        );
      }
      expect(problems).toEqual([]);
      await ctx.close();
    });
  }

  test("reduced motion: counters land on their final values immediately", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await open(page, "#/adoption");
    await expect(page.locator('#adoption [data-fx="count"]')).toHaveText("80");
    await ctx.close();
  });
});

test.describe("accessibility basics", () => {
  test("one h1 once unlocked; inactive slides are inert; live region announces", async ({ page }) => {
    await open(page);
    expect(await page.locator("h1").count()).toBe(1);
    expect(await page.locator(".slide[inert]").count()).toBe(27);
    await page.keyboard.press("End");
    await expect(page.locator("#p27-live")).toContainText("Slide 28 of 28");
  });
});

test.describe("budget, build and guardrails", () => {
  test("build manifest: gzip total within 60 KB", async () => {
    const m = JSON.parse(readFileSync(path.join(root, "portfolio27/build-manifest.json"), "utf8"));
    expect(m.gzipTotal).toBeGreaterThan(0);
    expect(m.gzipTotal).toBeLessThanOrEqual(61440);
  });

  test("no px font sizes in the built CSS", async () => {
    const css = readFileSync(path.join(root, "portfolio27/portfolio27.css"), "utf8");
    expect(css).not.toMatch(/font-size:\s*[\d.]+px/);
  });

  test("robots.txt disallows /portfolio27/ and the gate key is registered", async () => {
    expect(readFileSync(path.join(root, "robots.txt"), "utf8")).toMatch(/Disallow: \/portfolio27\//);
    expect(readFileSync(path.join(root, "js/portfolio-gate.js"), "utf8")).toMatch(/"portfolio27AccessGranted"/);
  });

  test("forbidden files are untouched", async () => {
    const out = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
    const touched = out.split("\n").filter(Boolean).map((l) => l.slice(3));
    for (const f of ["raisin.html", "raisin-presentation.html", "js/raisin-present.js", "index.html", "work.html"]) expect(touched, f).not.toContain(f);
  });
});
