import { test } from "node:test";
import assert from "node:assert/strict";
import { handleAuth } from "../src/auth.ts";
import { readSession } from "../src/session.ts";

function env(allow = true) {
  const keys: string[] = [];
  return {
    SESSION_SECRET: "test-secret", PORTFOLIO_PASSWORD: "test-password", keys,
    ATTEMPTS: { limit: async ({ key }: { key: string }) => (keys.push(key), { success: allow }) },
  } as any;
}
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://x.test" + path, {
    method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "CF-Connecting-IP": "1.2.3.4", ...headers },
  });
const unlock = (password: unknown, e = env()) => handleAuth(post("/auth/unlock", { password }), e);

test("right password signs in for 7 days", async () => {
  const e = env();
  const res = (await unlock("test-password", e))!;
  assert.equal(res.status, 204);
  const [session] = res.headers.getSetCookie();
  assert.match(session, /Max-Age=604800/);
  assert.equal(await readSession(new Request("https://x.test", { headers: { Cookie: session.split(";")[0] } }), e), "all");
  assert.deepEqual(e.keys, ["1.2.3.4"]);
});
test("pasted whitespace is forgiven", async () => assert.equal((await unlock(" test-password\n"))!.status, 204));
for (const bad of ["wrong", "", "Test-Password", 42, null, "x".repeat(201)]) {
  test(`refuses ${JSON.stringify(bad)?.slice(0, 20)}`, async () => {
    const res = (await unlock(bad))!;
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: "wrong_password" });
    assert.deepEqual(res.headers.getSetCookie(), []);
  });
}
test("invalid JSON", async () => assert.equal((await handleAuth(post("/auth/unlock", "{"), env()))!.status, 401));
test("over the limit even the right password waits", async () => {
  const res = (await unlock("test-password", env(false)))!;
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { error: "too_many_attempts" });
});
test("another site cannot post here", async () => {
  const res = await handleAuth(post("/auth/unlock", { password: "test-password" }, { Origin: "https://evil.test" }), env());
  assert.equal(res!.status, 403);
});
test("GET is refused", async () => {
  assert.equal((await handleAuth(new Request("https://x.test/auth/unlock"), env()))!.status, 405);
});
test("lock clears the cookies", async () => {
  const res = (await handleAuth(post("/auth/lock", ""), env()))!;
  assert.equal(res.status, 204);
  assert.equal(res.headers.getSetCookie().length, 2);
});
test("other paths are not handled", async () => {
  assert.equal(await handleAuth(new Request("https://x.test/index.html"), env()), null);
});
