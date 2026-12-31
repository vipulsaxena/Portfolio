// The chat Worker, bundled and run with fake bindings: who gets what, by cookie.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { build } from "esbuild";
import { createSession } from "../src/session.ts";

const { outputFiles } = await build({
  entryPoints: [path.resolve(import.meta.dirname, "../../worker/src/index.ts")],
  bundle: true, format: "esm", write: false, logLevel: "silent",
});
const chat = (await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"))).default;

const SECRETS = { SESSION_SECRET: "test-secret", PORTFOLIO_PASSWORD: "test-password" };
function fakes(secrets: object = SECRETS) {
  const prompts: string[] = [];
  const inits: any[] = [];
  const env = {
    ...secrets, ALLOWED_ORIGINS: "", prompts, inits,
    DB: { prepare: () => ({ run: async () => ({}) }) },
    AI: { run: async (_: string, input: any) => (prompts.push(input.messages[0].content), { response: "ok" }) },
    PRESENTATION: {
      idFromName: (n: string) => n,
      get: () => ({ fetch: async (_: string, init: any) => (inits.push(JSON.parse(init.body)), Response.json({ ok: true })) }),
    },
  };
  return env;
}
const cookie = async (scope: "all" | "follow") => `folio_session=${await createSession(scope, 60, SECRETS)}`;
const post = (route: string, body: unknown, Cookie = "") =>
  new Request("https://x.test" + route, { method: "POST", body: JSON.stringify(body), headers: Cookie ? { Cookie } : {} });
const promptFor = async (Cookie?: string, secrets?: object) => {
  const env = fakes(secrets);
  const res = await chat.fetch(post("/api/chat/complete", { message: "Tell me about N26", unlocked: true }, Cookie), env);
  assert.equal(res.status, 200);
  return env.prompts[0];
};
const DETAIL = /MoneyBeam|take rate|governed email/i;

test("claiming to be unlocked is not enough", async () => {
  const prompt = await promptFor();
  assert.doesNotMatch(prompt, DETAIL);
  assert.match(prompt, /NOT unlocked/);
});
for (const scope of ["all", "follow"] as const) {
  test(`a ${scope} cookie gets the case study details`, async () => assert.match(await promptFor(await cookie(scope)), DETAIL));
}
test("without its secrets the chat still answers, as locked", async () => {
  assert.doesNotMatch(await promptFor(await cookie("all"), {}), DETAIL);
});
test("GoMart is described in full to everyone", async () => {
  const prompt = await promptFor();
  assert.match(prompt, /GoFresh B2B/);
  assert.doesNotMatch(prompt, /locked[^\n;]*GoMart/i);
});

test("only someone with the password starts a session that opens case studies", async () => {
  for (const [Cookie, expected] of [["", false], [await cookie("follow"), false], [await cookie("all"), true]] as const) {
    const env = fakes();
    assert.equal((await chat.fetch(post("/api/present/start", {}, Cookie), env)).status, 200);
    assert.equal(env.inits[0].opensCaseStudies, expected);
  }
});
