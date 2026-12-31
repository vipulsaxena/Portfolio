// Reads the built output: run `npm run build:site` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../.site");
const textFiles = (dir: string) =>
  (fs.readdirSync(path.join(root, dir), { recursive: true }) as string[])
    .filter((f) => /\.(html|js|mjs|css|json|txt|xml|svg)$/.test(f)).map((f) => path.join(dir, f));

test("no built file carries a password, its hash or the old browser-side lock", () => {
  const old = /var PASSWORD\b|EXPECTED_SHA256|DECK_SHA256|verifySync|AccessGranted|__gateAllow|PortfolioAccessBootstrap/;
  const bad = [...textFiles("public"), ...textFiles("locked")].filter((f) => old.test(fs.readFileSync(path.join(root, f), "utf8")));
  assert.deepEqual(bad, []);
});
