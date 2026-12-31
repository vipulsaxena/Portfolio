import { test as base, expect } from "@playwright/test";

// Only the local test password; the real one is never written down here.
export const PASSWORD = process.env.SITE_PASSWORD || "test-password";
export const CHAT = process.env.CHAT_URL || "http://localhost:8787";
let n = 0;

// Against a deployed site every test shares one address and its 5 tries a
// minute, so tests reuse one sign-in and pause before the tries run out.
const REMOTE = !!process.env.SITE_URL;
let tries = 0;
let cookies = null;

export const test = base.extend({
  // Attempts are limited per address, so each test gets its own.
  extraHTTPHeaders: async ({}, use, info) => {
    n += 1;
    await use(process.env.SITE_URL ? {} : { "CF-Connecting-IP": `10.${info.workerIndex % 250}.${n >> 8}.${n & 255}` });
  },
  // Nothing outside this site is needed, and this container cannot reach it.
  context: async ({ context, baseURL }, use, info) => {
    if (REMOTE && tries > 2) {
      info.setTimeout(info.timeout + 65_000);
      await new Promise((r) => setTimeout(r, 61_000));
      tries = 0;
    }
    context.on("request", (r) => /\/auth\/unlock|[?&]password=/.test(r.url()) && tries++);
    await context.route((url) => ![new URL(baseURL).origin, CHAT].includes(url.origin), (r) => r.abort());
    if (!REMOTE || process.env.CHAT_URL) await rewriteApi(context);
    await use(context);
  },
});
export { expect };

export async function unlock(context) {
  if (REMOTE && cookies) return context.addCookies(cookies);
  tries += 1;
  const res = await context.request.post("/auth/unlock", { data: { password: PASSWORD } });
  expect(res.status()).toBe(204);
  cookies = await context.cookies();
}

/** Points the pages at the local chat Worker instead of the live one. */
export async function rewriteApi(context) {
  await context.route(/\/(js\/(vipul-chat-config|follow-me)|admin\/admin-config)\.js/, async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replaceAll("https://portfolio-chat.vipul-saxena01.workers.dev", CHAT);
    await route.fulfill({ response: res, body });
  });
}
