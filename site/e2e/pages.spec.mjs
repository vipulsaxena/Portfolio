import { test, expect, unlock, PASSWORD } from "./helpers.mjs";

const CASES = { raisin: "raisin.html", olx: "olx.html", n26: "n26.html" };
const openPopup = async (page, company) => {
  await page.locator(`.trg_cnt[data-company="${company}"]`).evaluate((card) => card.click());
  const popup = page.locator(`.pw-modal[data-company="${company}"]`);
  await expect(popup).toBeVisible();
  return popup;
};

for (const [company, file] of Object.entries(CASES)) {
  test(`home pop-up: ${company}`, async ({ page }) => {
    await page.goto("/");
    const popup = await openPopup(page, company);
    await popup.getByLabel("Password").fill("wrong");
    await page.keyboard.press("Enter");
    await expect(popup.getByRole("alert")).toHaveText("Incorrect password. Please try again.");
    await expect(popup.getByLabel("Password")).toHaveAttribute("aria-invalid", "true");
    await popup.getByLabel("Password").fill(PASSWORD);
    await popup.getByRole("button", { name: "Unlock" }).click();
    await page.waitForURL("**/" + file);
    await expect(page.locator("header.shell-header")).toBeVisible();
  });
}

test("the pop-up closes with Escape and clears itself", async ({ page }) => {
  await page.goto("/");
  const popup = await openPopup(page, "olx");
  await popup.getByLabel("Password").fill("wrong");
  await page.keyboard.press("Enter");
  await expect(popup.getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
  await openPopup(page, "olx");
  await expect(popup.getByRole("alert")).toBeHidden();
  await expect(popup.getByLabel("Password")).toHaveValue("");
});

test("a home link with the password opens the project", async ({ page }) => {
  await page.goto(`/?password=${encodeURIComponent(PASSWORD)}&open=olx`);
  await page.waitForURL("**/olx.html");
  await expect(page.locator("header.shell-header")).toBeVisible();
});

test("a public page takes the password out of the address and unlocks", async ({ page }) => {
  await page.goto(`/about.html?password=${encodeURIComponent(PASSWORD)}`);
  await expect(page).toHaveURL(/\/about\.html$/);
  await expect.poll(() => page.evaluate(() => PortfolioGate.isUnlocked())).toBe(true);
});

test("cards say Locked, then Open, from the first paint", async ({ page, context }) => {
  // Records every value the cards ever had, so a flash of the wrong one fails.
  await page.addInitScript(() => {
    window.seen = new Set();
    new MutationObserver(() => document.querySelectorAll(".trg_cnt[data-access]").forEach((c) => seen.add(c.dataset.access)))
      .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-access"] });
  });
  await page.goto("/");
  expect(await page.evaluate(() => [...seen])).toEqual(["locked"]);
  await unlock(context);
  await page.goto("/");
  expect(await page.evaluate(() => [...seen])).toEqual(["open"]);
  await page.locator('.trg_cnt[data-company="n26"]').evaluate((card) => card.click());
  await page.waitForURL("**/n26.html");
});

test("GoMart opens from the home page in one click", async ({ page }) => {
  await page.goto("/");
  await page.locator('a[href*="gomart.html"]').first().evaluate((a) => { a.removeAttribute("target"); a.click(); });
  await page.waitForURL("**/gomart.html");
  await expect(page.locator("#gateForm, .pw-form")).toHaveCount(0);
});

test("portfolio27 starts on slide 1 after typing the password", async ({ page }) => {
  await page.goto("/portfolio27/");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.locator("#deck")).toBeVisible();
  expect(await page.evaluate(() => P27.unlocked)).toBe(true);
  await expect(page.locator("section.slide:not([inert])").first()).toBeVisible();
});

test("moving between a case study and its presentation needs no second password", async ({ page, context }) => {
  await unlock(context);
  for (const p of ["raisin", "olx", "n26"]) {
    await page.goto(`/${p}.html`);
    await page.locator(".nav-btn--present").click();
    await page.waitForURL(`**/${p}-presentation.html*`);
    await expect(page.locator("#gateForm, .pw-form")).toHaveCount(0);
  }
});

test("no page logs errors or misses a file", async ({ page, context }) => {
  test.setTimeout(120_000);
  await unlock(context);
  const problems = [];
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && new URL(r.url()).port === new URL(page.url()).port && problems.push(`${r.status()} ${r.url()}`));
  for (const path of ["/", "/raisin.html", "/raisin-presentation.html", "/olx.html", "/olx-presentation.html", "/n26.html", "/n26-presentation.html", "/gomart.html", "/gomart-presentation.html", "/portfolio27/", "/about.html", "/goplay.html", "/instalively.html", "/silent-ninja-redesign.html", "/admin/", "/raisin-assets/prototypes/web-parity-dashboard/index.html"]) {
    await page.goto(path);
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 900) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } });
    await page.waitForTimeout(300);
  }
  // Tailwind's CDN is blocked here; its inline config then has nothing to configure.
  // The three N26 posters are missing from the repo, as they are on the old site.
  const known = /tailwind is not defined|\/assets\/n26\/hyp(-1|3|-3)\.png/;
  expect([...new Set(problems)].filter((p) => !known.test(p))).toEqual([]);
});
