import { test } from "node:test";
import assert from "node:assert/strict";
import { clearCookies, createSession, readSession, sessionCookies } from "../src/session.ts";

const S = { SESSION_SECRET: "test-secret", PORTFOLIO_PASSWORD: "test-password" };
const NOW = 1_800_000_000_000;
const req = (cookie?: string) => new Request("https://x.test/", { headers: cookie ? { Cookie: cookie } : {} });
const read = (value: string, s = S, now = NOW) => readSession(req(`a=b; folio_session=${value}; c=d`), s, now);

for (const scope of ["all", "follow"] as const) {
  test(`round trip: ${scope}`, async () => assert.equal(await read(await createSession(scope, 60, S, NOW)), scope));
}
test("expired", async () => assert.equal(await read(await createSession("all", 60, S, NOW), S, NOW + 60_000), null));
test("follow edited to all", async () => {
  const v = await createSession("follow", 60, S, NOW);
  assert.equal(await read(v.replace("follow", "all")), null);
});
test("expiry edited", async () => {
  const p = (await createSession("all", 60, S, NOW)).split(".");
  p[2] = String(Number(p[2]) + 9999);
  assert.equal(await read(p.join(".")), null);
});
test("issued under another secret or an old password", async () => {
  const v = await createSession("all", 60, S, NOW);
  assert.equal(await read(v, { ...S, SESSION_SECRET: "other" }), null);
  assert.equal(await read(v, { ...S, PORTFOLIO_PASSWORD: "new-password" }), null);
});
for (const junk of ["", "v1", "v1.all.1", "v1.all.99999999999.%%%", "v1.all.99999999999.", "v1.root.99999999999.AAAA", "%E0%A4%A"]) {
  test(`malformed cookie ${JSON.stringify(junk)} is just signed out`, async () => assert.equal(await read(junk), null));
}
test("no cookie", async () => assert.equal(await readSession(req(), S), null));
test("missing secrets refuse to sign or accept", async () => {
  await assert.rejects(createSession("all", 60, { ...S, PORTFOLIO_PASSWORD: "" }));
  await assert.rejects(readSession(req(), { ...S, SESSION_SECRET: "" }));
});
test("only the label cookie is readable by scripts", () => {
  const [session, ui] = sessionCookies("v", 60, "all");
  assert.equal(session, "folio_session=v; Path=/; Max-Age=60; Secure; SameSite=Lax; HttpOnly");
  assert.equal(ui, "folio_ui=all; Path=/; Max-Age=60; Secure; SameSite=Lax");
  assert.ok(clearCookies().every((c) => c.includes("Max-Age=0")));
});
