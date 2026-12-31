/** Sorts the repo's files into .site/public and .site/locked. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { classify } from "./files.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, ".site");
const MAX_BYTES = 25 * 1024 * 1024;

// Tracked files plus new ones that git does not ignore, so local work shows up.
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26,
}).split("\0").filter((f) => f && fs.existsSync(path.join(ROOT, f)));

const totals = { public: [0, 0], locked: [0, 0], excluded: [0, 0] };
fs.rmSync(OUT, { recursive: true, force: true });
for (const dir of ["public", "locked"]) fs.mkdirSync(path.join(OUT, dir), { recursive: true });

for (const file of files) {
  const kind = classify(file);
  const from = path.join(ROOT, file);
  const { size } = fs.statSync(from);
  totals[kind][0] += 1;
  totals[kind][1] += size;
  if (kind === "excluded") continue;
  if (size > MAX_BYTES) throw new Error(`Over Cloudflare's 25 MiB limit: ${file}`);
  const to = path.join(OUT, kind, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.linkSync(from, to);
}

for (const [kind, [count, bytes]] of Object.entries(totals)) {
  console.log(`${kind.padEnd(9)}${String(count).padStart(5)} files ${(bytes / 1e6).toFixed(1).padStart(7)} MB`);
}
