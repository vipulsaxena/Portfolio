import http from "node:http";
import { test, expect, unlock, PASSWORD } from "./helpers.mjs";

const PAGES = {
  "/raisin.html": "How I led the end-to-end", "/raisin-presentation.html": "present-slide", "/olx.html": "Ad Package",
  "/olx-presentation.html": "slide", "/n26.html": "MoneyBeam", "/n26-presentation.html": "slide", "/portfolio27/": "Portfolio <em>2027",
};
const FILES = [
  "/raisin-assets/assets/img/hero-bento/dell-desk.png", "/raisin-assets/prototypes/web-parity-dashboard/index.html",
  "/assets/olx/va-1.png", "/assets/olx/OLX%20Highlights%20-%204.png", "/assets/n26/overview.png",
  "/portfolio27/media/home.webp", "/portfolio27/portfolio27.js", "/admin/prototypes/mobile-dashboard-ideation/index.html", "/js/raisin-present.js",
];
const isGate = (html) => html.includes('id="gateForm"') && html.length < 20_000;

test("every locked page shows the password page", async ({ request }) => {
  for (const path of Object.keys(PAGES)) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()["cache-control"]).toBe("no-store");
    expect(isGate(await res.text()), path).toBe(true);
  }
});

test("locked files are refused, and readable after unlocking", async ({ context }) => {
  for (const path of FILES) {
    const res = await context.request.get(path);
    expect(res.status(), path).toBe(401);
    expect((await res.body()).length).toBeLessThan(200);
  }
  await unlock(context);
  for (const path of FILES) {
    const res = await context.request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()["cache-control"], path).toMatch(/^private, /);
  }
  for (const [path] of Object.entries(PAGES)) {
    const res = await context.request.get(path);
    expect(isGate(await res.text()), path).toBe(false);
    expect(res.headers()["cache-control"], path).toBe("private, no-cache");
  }
});

// A plain socket, because browsers and fetch tidy these up before sending.
const raw = (baseURL, path, headers = {}) => new Promise((resolve, reject) => {
  const { hostname, port } = new URL(baseURL);
  http.get({ hostname, port, path, headers }, (res) => {
    let body = "";
    res.on("data", (c) => (body += c)).on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
  }).on("error", reject);
});

test("odd spellings of a locked address never return the file", async ({ baseURL }) => {
  test.skip(!!process.env.SITE_URL, "local server only");
  for (const path of ["/raisin", "/raisin%2Ehtml", "//raisin.html", "/x/../raisin.html", "/x/%2e%2e/raisin.html", "/x%2F..%2Fraisin.html", "/%72aisin.html", "/RAISIN.html", "/raisin.html/", "/raisin.html%00", "/portfolio27/index.html", "/portfolio27//index.html", "/./raisin.html", "/%", "/raisin-assets%2Fassets/img/hero-bento/dell-desk.png", "/assets/css/../olx/va-1.png", "/.site/locked/raisin.html", "/locked/raisin.html"]) {
    for (const headers of [{}, { "Sec-Fetch-Mode": "navigate" }]) {
      const res = await raw(baseURL, path, headers);
      expect(res.status < 500, `${path} ${res.status}`).toBe(true);
      expect(res.body.length < 25_000 && !res.body.includes("shell-header"), `${path} ${res.status} ${res.body.length}`).toBe(true);
    }
  }
  expect(isGate((await raw(baseURL, "/raisin%2Ehtml")).body)).toBe(true);
  expect(isGate((await raw(baseURL, "/raisin")).body)).toBe(true);
});

test("public pages open without a password", async ({ request }) => {
  for (const path of ["/", "/index.html", "/about", "/about.html", "/gomart.html", "/gomart-presentation.html", "/goplay.html", "/admin/", "/admin/presentation/", "/robots.txt", "/images/previews/R1.webp", "/assets/olx/olx_cover.png"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    if (!/\.\w+$/.test(path) || path.endsWith("html")) expect(isGate(await res.text()), path).toBe(false);
  }
  const folder = await request.get("/admin", { maxRedirects: 0 });
  expect(folder.status()).toBe(301);
  expect(folder.headers().location).toBe("/admin/");
});

test("unpublished and unknown addresses get the 404 page", async ({ request }) => {
  for (const path of ["/worker/src/index.ts", "/t.html", "/README.md", "/nope", "/nope.png", "/portfolio27/src/shell.html"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
    expect(await res.text()).toContain("not-found.js");
  }
});

test("typing the password opens the page and stays open", async ({ page }) => {
  await page.goto("/olx.html");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("alert")).toHaveText("Incorrect password. Please try again.");
  await page.getByLabel("Password").fill(PASSWORD + " ");
  await page.keyboard.press("Enter");
  await expect(page.locator("header.shell-header")).toBeVisible();
  expect(page.url()).toMatch(/\/olx\.html$/);
  await page.goto("/n26.html");
  await expect(page.locator("header.shell-header")).toBeVisible();
});

test("too many tries says so", async ({ page }) => {
  await page.goto("/olx.html");
  for (let i = 0; i < 8; i++) {
    await page.getByLabel("Password").fill("wrong" + i);
    const done = page.waitForResponse("**/auth/unlock");
    await page.keyboard.press("Enter");
    await done;
  }
  await expect(page.getByRole("alert")).toHaveText("Too many tries. Wait a minute and try again.");
});

test("password links unlock and disappear from the address", async ({ page }) => {
  await page.goto(`/olx-presentation.html?present=1&password=${encodeURIComponent(PASSWORD)}`);
  expect(page.url()).toMatch(/\/olx-presentation\.html\?present=1(#1)?$/);
  await expect(page.locator("#gateForm")).toHaveCount(0);
});
test("a wrong password link lands on the password page", async ({ page }) => {
  await page.goto("/portfolio27/?password=wrong");
  expect(page.url()).toMatch(/\/portfolio27\/$/);
  await expect(page.locator("#gateForm")).toBeVisible();
});

test("a password link cannot send people to another website", async ({ baseURL }) => {
  test.skip(!!process.env.SITE_URL, "local server only");
  for (const path of ["//evil.example/..%2f..%2fraisin.html", "/%2f/evil.example/..%2f..%2fraisin.html", "//raisin.html"]) {
    const { status, headers } = await raw(baseURL, path + "?password=x");
    if (status === 302) expect(headers.location, path).toBe("/raisin.html");
    else expect(headers.location, path).toBeUndefined();
  }
});

test("video can be fetched in parts, public and locked", async ({ context }) => {
  await unlock(context);
  for (const path of ["/assets/goplay/opt/details_page.mp4", "/portfolio27/media/web-dashboard.mp4", "/assets/n26/final.mov"]) {
    const res = await context.request.get(path, { headers: { Range: "bytes=0-1" } });
    expect(res.status(), path).toBe(206);
    expect((await res.body()).length).toBe(2);
    expect(res.headers()["content-range"]).toMatch(/^bytes 0-1\/\d+$/);
  }
});

test("link previews keep each project's title and picture", async ({ request }) => {
  const olx = await (await request.get("/olx.html")).text();
  expect(olx).toContain('<title>OLX Ad Package');
  expect(olx).toContain('property="og:image" content="https://vipulsaxena.com/assets/olx/olx_cover.png"');
  expect(olx).toContain("images/previews/OLX01.webp");
  const deck = await (await request.get("/portfolio27/")).text();
  expect(deck).toContain("noindex");
  expect(deck).not.toContain("previews/");
});
