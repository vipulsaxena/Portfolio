// Reads the built output: run `npm run build:site` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../.site");
const PUB = path.join(root, "public");
const LOCKED = path.join(root, "locked");
const list = (dir: string) =>
  (fs.readdirSync(dir, { recursive: true }) as string[]).filter((f) => fs.statSync(path.join(dir, f)).isFile());

test("no locked file is also in the public build", () => {
  const locked = new Set(list(LOCKED));
  assert.ok(locked.size > 400);
  assert.deepEqual(list(PUB).filter((f) => locked.has(f)), []);
});

// Links that were already dead on the live site before this build existed.
const KNOWN_DEAD = new Set([
  "about/privacy/index.html", "about/terms/index.html",
  "css/icons/icon-mail.svg", "css/icons/icon-bookmark--filled.svg",
]);

test("public files only load files that exist and are public", () => {
  const bad: string[] = [];
  for (const file of list(PUB).filter((f) => /\.(html|css)$/.test(f))) {
    const text = fs.readFileSync(path.join(PUB, file), "utf8").replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const markup = text.replace(/<script\b([^>]*)>[\s\S]*?<\/script>/g, "<script$1></script>");
    const refs = file.endsWith(".html")
      ? [...markup.matchAll(/\s(?:data-)?(?:src|href|poster)="([^"]+)"/g)].map((m) => m[1])
      : [];
    for (const m of markup.matchAll(/\s(?:data-)?srcset="([^"]+)"/g)) refs.push(...m[1].split(",").map((s) => s.trim().split(/\s+/)[0]));
    for (const m of markup.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) refs.push(m[1]);
    for (const ref of refs) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|%23|\$)/i.test(ref)) continue;
      let clean = decodeURIComponent(ref.replace(/&amp;/g, "&").split(/[?#]/)[0]);
      if (!clean) continue;
      let target = clean.startsWith("/") ? clean.slice(1) : path.posix.join(path.posix.dirname(file), clean);
      if (target === "." || target === "" || target.endsWith("/")) target = path.posix.join(target, "index.html");
      if (fs.existsSync(path.join(PUB, target)) || fs.existsSync(path.join(PUB, target, "index.html"))) continue;
      if (target.endsWith(".html") && fs.existsSync(path.join(LOCKED, target))) continue;
      if (!KNOWN_DEAD.has(target)) bad.push(`${file} -> ${target}`);
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test("the public chat file holds only teasers for the locked projects", () => {
  const text = fs.readFileSync(path.join(PUB, "js/vipul-chat-knowledge.js"), "utf8");
  const scope: any = {};
  new Function("window", text)(scope);
  const about = Object.keys(scope.VipulChatKnowledge.CHUNKS).filter((id) => /^(raisin|olx|n26)/.test(id));
  assert.deepEqual(about.sort(), ["n26_public", "olx_public", "raisin_public"]);
  assert.ok(scope.VipulChatKnowledge.CHUNKS.gomart_impact);
});

test("analytics never sees a password link: portfolio-gate.js cleans the address first", () => {
  for (const file of list(PUB).filter((f) => f.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(PUB, file), "utf8");
    const analytics = html.indexOf("js/gtag-init.js");
    if (analytics < 0) continue;
    const gate = html.search(/<script src="\/?js\/portfolio-gate\.js/);
    assert.ok(gate >= 0 && gate < analytics, file);
  }
});
