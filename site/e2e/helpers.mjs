import { test as base, expect } from "@playwright/test";

// Only the local test password; the real one is never written down here.
export const PASSWORD = process.env.SITE_PASSWORD || "test-password";
let n = 0;

export const test = base.extend({
  // Attempts are limited per address, so each test gets its own.
  extraHTTPHeaders: async ({}, use, info) => {
    n += 1;
    await use(process.env.SITE_URL ? {} : { "CF-Connecting-IP": `10.${info.workerIndex % 250}.${n >> 8}.${n & 255}` });
  },
  // Nothing outside this site is needed, and this container cannot reach it.
  context: async ({ context, baseURL }, use) => {
    await context.route((url) => url.origin !== new URL(baseURL).origin && url.port !== "8787", (r) => r.abort());
    await use(context);
  },
});
export { expect };

export async function unlock(context) {
  const res = await context.request.post("/auth/unlock", { data: { password: PASSWORD } });
  expect(res.status()).toBe(204);
}
