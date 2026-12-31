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

// The password page keeps each locked page's own title and link-preview tags.
const heads = {};
for (const file of files.filter((f) => /^(\w+(-presentation)?|portfolio27\/index)\.html$/.test(f) && classify(f) === "locked")) {
  const head = fs.readFileSync(path.join(ROOT, file), "utf8").split("</head>")[0].replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "");
  heads[file] = head.match(/<title>[^<]*<\/title>|<link rel="canonical"[^>]*>|<meta\s+(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+)["'][^>]*>/g).join("\n");
}
fs.writeFileSync(path.join(OUT, "gate-heads.json"), JSON.stringify(heads, null, 1));
fs.copyFileSync(path.join(ROOT, "site/_headers"), path.join(OUT, "public/_headers"));

// The test site must not write to the live chat. Written as new files: the ones
// above are links to the originals, and editing those would change the repo.
const LIVE_CHAT = "https://portfolio-chat.vipul-saxena01.workers.dev";
if (process.env.CHAT_URL) {
  for (const file of files.filter((f) => /\.(js|html)$/.test(f) && classify(f) !== "excluded")) {
    const to = path.join(OUT, classify(file), file);
    const text = fs.readFileSync(to, "utf8");
    if (!text.includes(LIVE_CHAT)) continue;
    fs.rmSync(to);
    fs.writeFileSync(to, text.replaceAll(LIVE_CHAT, process.env.CHAT_URL));
    console.log(`chat address changed in ${file}`);
  }
}

for (const [kind, [count, bytes]] of Object.entries(totals)) {
  console.log(`${kind.padEnd(9)}${String(count).padStart(5)} files ${(bytes / 1e6).toFixed(1).padStart(7)} MB`);
}
