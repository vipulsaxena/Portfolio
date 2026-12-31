import { test, expect, unlock, PASSWORD } from "./helpers.mjs";

test.skip(!!process.env.SITE_URL, "expects the fallback answers, which only show without the model");
// The model does not run locally, so the page falls back to its own answers.
const FULL = "Koto guidelines";

async function ask(page, text) {
  const box = page.locator(".vipul-chat-input");
  // The chat ignores typing while it is answering.
  await expect(bot(page)).toBeVisible();
  await expect(page.locator(".vipul-chat-send")).toBeEnabled();
  await box.fill(text);
  await box.press("Enter");
}
const openChat = (page) => page.evaluate(() => VipulChat.open());
const bot = (page) => page.locator(".vipul-chat-msg--bot").last();

test("Raisin is a teaser until the password is typed in the chat", async ({ page }) => {
  const sent = [];
  page.on("request", (r) => r.method() !== "GET" && !r.url().includes("/auth/") && sent.push(r.postData() || ""));
  await page.goto("/");
  await openChat(page);
  await ask(page, "Tell me about Raisin");
  await expect(bot(page)).toContainText("password-gated");
  await ask(page, "Enter password");
  await expect(bot(page)).toContainText("Enter the portfolio password here");
  await ask(page, "wrong-1");
  await expect(bot(page)).toContainText("didn't match");
  await ask(page, PASSWORD);
  await expect(bot(page)).toContainText("You're in");
  await ask(page, "Tell me about Raisin");
  await expect(bot(page)).toContainText(FULL);
  // The password never appears in the chat or its log.
  await expect(page.locator(".vipul-chat-msg--user", { hasText: PASSWORD })).toHaveCount(0);
  expect(sent.filter((body) => body.includes(PASSWORD))).toEqual([]);
  expect(await page.locator(".trg_cnt[data-access=open]").count()).toBe(3);
  await page.goto("/raisin.html");
  await expect(page.locator("header.shell-header")).toBeVisible();
});

test("an unlocked visitor gets full answers straight away", async ({ page, context }) => {
  await unlock(context);
  await page.goto("/about.html");
  await openChat(page);
  await ask(page, "Tell me about Raisin");
  await expect(bot(page)).toContainText(FULL);
});

test("GoMart is answered in full without a password", async ({ page }) => {
  await page.goto("/");
  await openChat(page);
  await ask(page, "What was the impact of GoMart?");
  await expect(bot(page)).toContainText("reliable fulfillment");
  await expect(bot(page)).not.toContainText("password");
});

test("the locked answers need the cookie, not just the label", async ({ request, page, context, baseURL }) => {
  expect((await request.get("/js/locked/chat-knowledge.js")).status()).toBe(401);
  await context.addCookies([{ name: "folio_ui", value: "all", url: baseURL }]);
  await page.goto("/");
  await openChat(page);
  await ask(page, "Tell me about Raisin");
  await expect(bot(page)).toContainText("password-gated");
});

test("phone numbers and mistyped emails are not taken for the password", async ({ page }) => {
  let tries = 0;
  page.on("request", (r) => r.url().endsWith("/auth/unlock") && tries++);
  await page.goto("/");
  await openChat(page);
  await ask(page, "01761234567");
  await expect(page.locator(".vipul-chat-msg--user").last()).toHaveText("01761234567");
  await ask(page, "Request access");
  await expect(bot(page)).toContainText("what's your email");
  await ask(page, "john99@gmail");
  await expect(bot(page)).toContainText("doesn't look like an email");
  await expect(page.locator(".vipul-chat-msg--user").last()).toHaveText("john99@gmail");
  expect(tries).toBe(0);
});

test("in the password step even a project name is treated as a password", async ({ page }) => {
  await page.goto("/");
  await openChat(page);
  await ask(page, "Enter password");
  await expect(bot(page)).toContainText("Enter the portfolio password here");
  await ask(page, "raisin-2026");
  await expect(bot(page)).toContainText("didn't match");
  await expect(page.locator(".vipul-chat-msg--user", { hasText: "raisin-2026" })).toHaveCount(0);
});
