import { test, expect, unlock, rewriteApi, CHAT, PASSWORD } from "./helpers.mjs";

test.skip(!!process.env.SITE_URL && !process.env.CHAT_URL, "set CHAT_URL to the chat Worker behind SITE_URL");

async function start(context) {
  const res = await context.request.post("/api/present/start");
  expect(res.status()).toBe(200);
  return res.json();
}

test("a live link opens the case studies but not portfolio27", async ({ browser, context, baseURL }) => {
  await unlock(context);
  const { sessionId } = await start(context);
  const audience = await browser.newContext({ baseURL });
  const res = await audience.request.get(`/f/${sessionId.toLowerCase()}`, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers().location).toBe(`/?f=${sessionId}`);
  expect(await (await audience.request.get("/raisin.html")).text()).not.toContain('id="gateForm"');
  expect((await audience.request.get("/assets/olx/va-1.png")).status()).toBe(200);
  expect(await (await audience.request.get("/portfolio27/")).text()).toContain('id="gateForm"');
  expect((await audience.request.get("/portfolio27/portfolio27.js")).status()).toBe(401);
  // Followers cannot start sessions of their own to let others in.
  expect((await audience.request.post("/api/present/start")).status()).toBe(401);
  await audience.close();
});

test("a leftover label from an old visit does not keep a follower out", async ({ browser, context, baseURL }) => {
  await unlock(context);
  const { sessionId } = await start(context);
  const audience = await browser.newContext({ baseURL });
  await audience.route((url) => ![baseURL, CHAT].includes(url.origin), (r) => r.abort());
  await rewriteApi(audience);
  await audience.addCookies([{ name: "folio_ui", value: "all", url: baseURL }]);
  const viewer = await audience.newPage();
  const asked = viewer.waitForResponse("**/auth/follow");
  await viewer.goto(`/?f=${sessionId}`);
  expect((await asked).status()).toBe(204);
  await viewer.goto("/raisin.html");
  await expect(viewer.locator("header.shell-header")).toBeVisible();
  await audience.close();
});

test("a session started without the password opens nothing", async ({ request }) => {
  expect((await request.post("/api/present/start")).status()).toBe(401);
  // Straight to the chat Worker's own address, around the site.
  const { sessionId } = await (await request.post(CHAT + "/api/present/start")).json();
  expect((await request.post("/auth/follow", { data: { session: sessionId } })).status()).toBe(403);
  const res = await request.get(`/f/${sessionId}`, { maxRedirects: 0 });
  expect(res.headers()["set-cookie"]).toBeUndefined();
});

test("the follower moves with the presenter, Raisin then OLX, until the end", async ({ browser, context, page, baseURL }) => {
  test.setTimeout(60_000);
  await page.route("**/api/admin/me", (r) => r.fulfill({ json: { authenticated: true }, headers: { "Access-Control-Allow-Origin": baseURL, "Access-Control-Allow-Credentials": "true" } }));
  await page.addInitScript(() => sessionStorage.setItem("portfolioAdminToken", "x"));
  await page.goto("/admin/presentation/");
  await page.getByRole("button", { name: "Start presentation" }).click();
  // The presenter has not typed the password in this browser yet.
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Unlock" }).click();
  const link = await page.locator("#present-share-url").textContent();

  const audience = await browser.newContext({ baseURL });
  await audience.route((url) => ![baseURL, CHAT].includes(url.origin), (r) => r.abort());
  await rewriteApi(audience);
  const viewer = await audience.newPage();
  await viewer.goto(link);
  await expect(page.locator("#present-connected")).toHaveText("1");
  await page.getByTitle("Force everyone to follow").click();
  const presenter = await context.newPage();
  await presenter.goto("/raisin.html");
  await viewer.waitForURL("**/raisin.html*");
  await expect(viewer.locator("header.shell-header")).toBeVisible();
  await presenter.goto("/olx.html");
  await viewer.waitForURL("**/olx.html*");
  await expect(viewer.locator("header.shell-header")).toBeVisible();
  await audience.close();
});
