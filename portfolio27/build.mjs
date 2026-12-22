#!/usr/bin/env node
/*
 * Portfolio27 build. Node ESM, zero dependencies.
 *
 *   node portfolio27/build.mjs                 build index.html, portfolio27.css, portfolio27.js, build-manifest.json
 *   node portfolio27/build.mjs --check         validate + size report, write nothing
 *   node portfolio27/build.mjs --only <regex>  only slide files whose name matches (lanes: --only '^0[4-9]')
 *   node portfolio27/build.mjs --allow-empty   allow zero slides (shell-only build)
 *
 * Inputs
 *   src/shell.html          head, gate, stage, chrome, presenter containers. <!--SLIDES--> marks the injection point
 *                           inside <main id="deck">. {{V_CSS}} {{V_JS}} {{V_FACTS}} become ?v=<sha256 first 8>.
 *   src/slides/NN-*.html    one <section class="slide" ...> per file, sorted by filename. data-tone=lav|peach|mist|paper.
 *                           Visible placeholders use class="ph" ("To add: ..."); the build lists the slides that still have one.
 *   src/css/*.css           sorted. 00-15 shell (tokens..audit), 2x interactions, 3x presenter.
 *   src/js/*.js             sorted. 00-15 shell, 2x interactions, 3x presenter. No nested template literals.
 *   facts.js                shipped as is (hand edited by Vipul), counted in the budget.
 *
 * Slide fragment contract (build fails otherwise)
 *   root <section class="slide ..." id="kebab-id" data-depth="30|45|60" data-budget="<seconds at depth 45>"
 *        [data-call="0-6"] [data-appendix | data-appendix="promoted"] [data-ledger="done|future|1-6"]>
 *   Media: <img data-src alt width height>, <video data-src data-poster muted playsinline preload="none">.
 *   Never src=, poster=, autoplay, iframe, external URLs, <script>, <link>, px font sizes, yellow text colour.
 *
 * Shell data attribute API (details in review/portfolio27/05b-shell-api.md)
 *   [data-step[=n]]  progressive reveal        [data-d="45|60"]  element only shown at that depth or more
 *   [data-step-label] announced with "Step k of n"   [data-set-depth="30|45|60"] click sets the depth
 *   [data-fact="F01"][data-fact-slot="hero"] facts engine    [data-play-step="n"] video plays at step n
 *   Containers filled by Presenter: #p27-notes #p27-jump #p27-help #p27-timer #p27-depth #p27-toast
 *   Events on document: p27:unlocked, p27:slidechange, p27:stepchange, p27:depthchange, p27:key (cancelable)
 *   JS: window.P27 { go next prev state getSlides getFlow getDepth setDepth setModal register announce hydrate ... }
 *
 * Budget: html + css + js + facts.js, each gzipped, must total <= 60 KB (61440 bytes).
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
const CHECK = flag("--check");
const ONLY = opt("--only") ? new RegExp(opt("--only")) : null;
const BUDGET = 60 * 1024;
const FACT_IDS = new Set(Array.from({ length: 12 }, (_, i) => "F" + String(i + 1).padStart(2, "0")));

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const rd = (p) => fs.readFileSync(path.join(root, p), "utf8");
const list = (dir, ext) =>
  fs
    .readdirSync(path.join(root, dir))
    .filter((n) => n.endsWith(ext) && !n.startsWith("."))
    .sort();
const sha8 = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 8);
const gz = (s) => zlib.gzipSync(Buffer.from(s), { level: 9 }).length;
const kb = (n) => (n / 1024).toFixed(2).padStart(7) + " KB";

/* ---------------------------------------------------------------- slides */
function attrsOf(tag) {
  const out = {};
  const re = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
  let m;
  const body = tag.replace(/^<\w+/, "").replace(/\/?>$/, "");
  while ((m = re.exec(body))) out[m[1]] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : "";
  return out;
}

function validateSlide(file, src) {
  const f = "src/slides/" + file;
  const bare = src.replace(/<!--[\s\S]*?-->/g, "");
  const t = bare.trim();
  if (!/^<section\b/i.test(t) || !/<\/section>$/i.test(t)) {
    err(`${f}: fragment must be exactly one <section class="slide"> ... </section>`);
    return null;
  }
  let depth = 0;
  let top = 0;
  let rootTag = null;
  const re = /<(\/?)section\b[^>]*>/gi;
  let m;
  while ((m = re.exec(bare))) {
    if (m[1]) {
      depth--;
      if (depth < 0) {
        err(`${f}: unbalanced </section>`);
        return null;
      }
    } else {
      if (depth === 0) {
        top++;
        rootTag = rootTag || m[0];
      }
      depth++;
    }
  }
  if (depth !== 0) err(`${f}: unbalanced <section> tags`);
  if (top !== 1) err(`${f}: ${top} top-level sections (need exactly 1)`);
  if (!rootTag) return null;
  const a = attrsOf(rootTag);
  if (!/(^|\s)slide(\s|$)/.test(a.class || "")) err(`${f}: root section needs class "slide"`);
  if (!a.id) err(`${f}: root section missing id`);
  else if (!/^[a-z][a-z0-9-]*$/.test(a.id)) err(`${f}: id "${a.id}" must be kebab-case starting with a letter`);
  if (!/^\d+$/.test(a["data-budget"] ?? "")) err(`${f}: missing or non-integer data-budget`);
  if (!["30", "45", "60"].includes(a["data-depth"])) err(`${f}: data-depth must be 30, 45 or 60`);
  if (a["data-call"] !== undefined && !/^[0-6]$/.test(a["data-call"])) err(`${f}: data-call must be 0-6`);

  // Pre-unlock media rule: nothing may fetch before the gate opens.
  for (const tag of bare.match(/<img\b[^>]*>/gi) || []) {
    const t2 = attrsOf(tag);
    if ("src" in t2) err(`${f}: <img> uses src, use data-src (no media before unlock)`);
    if (!("data-src" in t2)) err(`${f}: <img> without data-src`);
    if (!("alt" in t2)) err(`${f}: <img> without alt`);
    if (!t2.width || !t2.height) err(`${f}: <img> needs width and height (no layout shift)`);
  }
  for (const tag of bare.match(/<video\b[^>]*>/gi) || []) {
    const t2 = attrsOf(tag);
    if ("src" in t2) err(`${f}: <video> uses src, use data-src`);
    if ("poster" in t2) err(`${f}: <video> uses poster, use data-poster`);
    if (!("data-poster" in t2)) err(`${f}: <video> without data-poster`);
    if ("autoplay" in t2) err(`${f}: <video> autoplay is forbidden`);
    if ("loop" in t2) warn(`${f}: <video> loop (spec: one-shot playback)`);
    if (t2.preload !== "none") err(`${f}: <video> needs preload="none"`);
    if (!("muted" in t2)) err(`${f}: <video> needs muted`);
    if (!("playsinline" in t2)) err(`${f}: <video> needs playsinline`);
  }
  if (/<source\b[^>]*\ssrc=/i.test(bare)) err(`${f}: <source src> would fetch media early`);
  if (/<(iframe|object|embed|script|link)\b/i.test(bare)) err(`${f}: iframe/object/embed/script/link are not allowed in slides`);
  if (/(?:href|src|url\()\s*=?\s*["']?https?:/i.test(bare)) err(`${f}: external URL`);
  for (const tag of bare.match(/<a\b[^>]*>/gi) || []) {
    const h = attrsOf(tag).href;
    if (!h || !h.startsWith("#")) err(`${f}: <a> href must be an in-page #/hash (got "${h}")`);
  }
  if (/font-size\s*:[^;"'}]*px/i.test(bare)) err(`${f}: px font size`);
  if (/(?<![-\w])color\s*:\s*(#ffda08|var\(--accent\))/i.test(bare)) err(`${f}: accent used as text colour`);
  if (/NEEDS VIPUL/.test(src)) err(`${f}: placeholder token in slide`);
  for (const m2 of bare.matchAll(/data-fact="([^"]*)"/g))
    for (const id of m2[1].split(/\s+/)) if (!FACT_IDS.has(id)) err(`${f}: unknown fact id "${id}"`);

  if (!/<h[1-3]\b/i.test(bare)) warn(`${f}: no headline element`);
  if (!/class="[^"]*\bnotes\b/.test(bare)) warn(`${f}: no speaker notes (.notes)`);
  const isApx = "data-appendix" in a;
  const ph = (bare.match(/class="ph\b/g) || []).length;

  const h = bare.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  const facts = [...new Set([...bare.matchAll(/data-fact="([^"]*)"/g)].flatMap((x) => x[1].split(/\s+/)))].sort();
  return {
    file,
    id: a.id,
    call: a["data-call"] !== undefined ? Number(a["data-call"]) : null,
    depth: Number(a["data-depth"]),
    budget: Number(a["data-budget"]),
    appendix: !isApx ? false : a["data-appendix"] === "promoted" ? "promoted" : true,
    steps: (bare.match(/\sdata-step\b/g) || []).length,
    facts,
    images: (bare.match(/<img\b/gi) || []).length,
    videos: (bare.match(/<video\b/gi) || []).length,
    placeholders: ph,
    headline: h ? decode(h[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim() : "",
  };
}

/* ------------------------------------------------------------ minifiers */
/* HTML: raw blocks (pre, textarea, script, style) stay verbatim. Elsewhere: drop comments, trim lines. */
function minHtml(src) {
  const rawRe = /<(pre|textarea|script|style)\b[\s\S]*?<\/\1>/gi;
  const parts = [];
  let last = 0;
  let m;
  while ((m = rawRe.exec(src))) {
    parts.push([false, src.slice(last, m.index)], [true, m[0]]);
    last = m.index + m[0].length;
  }
  parts.push([false, src.slice(last)]);
  return parts
    .map(([raw, s]) => {
      if (raw) return s;
      let out = "";
      let i = 0;
      for (;;) {
        const a = s.indexOf("<!--", i);
        if (a < 0) {
          out += s.slice(i);
          break;
        }
        out += s.slice(i, a);
        const b = s.indexOf("-->", a + 4);
        if (b < 0) break;
        i = b + 3;
      }
      return out
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .join("\n");
    })
    .join("\n")
    .replace(/\n{2,}/g, "\n");
}

/* CSS: scanner that respects strings and url(). Drops comments, collapses whitespace, trims around { } ; , */
function minCss(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  const tightBefore = new Set(["{", "}", ";", ","]);
  const tightAfter = new Set(["{", "}", ";", ","]);
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === "u" && src.startsWith("url(", i)) {
      const e = src.indexOf(")", i);
      out += src.slice(i, e + 1);
      i = e + 1;
      continue;
    }
    if (/\s/.test(c)) {
      let j = i;
      while (j < n && /\s/.test(src[j])) j++;
      const prev = out[out.length - 1];
      const nxt = src[j];
      // comments between whitespace runs
      if (nxt === "/" && src[j + 1] === "*") {
        i = j;
        continue;
      }
      if (prev !== undefined && !tightAfter.has(prev) && nxt !== undefined && !tightBefore.has(nxt)) out += " ";
      i = j;
      continue;
    }
    if (c === "}" && out.endsWith(";")) out = out.slice(0, -1);
    out += c;
    i++;
  }
  return out.trim();
}

/* JS: scanner that respects strings, template literals and regex literals. Drops comments and blank lines, trims lines. */
function minJs(src, file) {
  let out = "";
  let i = 0;
  const n = src.length;
  let prev = "";
  const regexOk = () => {
    if (prev === "" || "(,=:[!&|?{};+-*%<>~^".includes(prev)) return true;
    return /\b(return|typeof|case|in|of|delete|void|throw|new|else|do)\s*$/.test(out.slice(-12));
  };
  while (i < n) {
    const c = src[i];
    const c2 = src[i + 1];
    if (c === "/" && c2 === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && c2 === "*") {
      const e = src.indexOf("*/", i + 2);
      i = e < 0 ? n : e + 2;
      if (/[\w$]$/.test(out) && /[\w$]/.test(src[i] || "")) out += " ";
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      prev = c;
      continue;
    }
    if (c === "`") {
      let j = i + 1;
      while (j < n && src[j] !== "`") {
        if (src[j] === "\\") j++;
        if (src[j] === "$" && src[j + 1] === "{" && src.indexOf("`", j) < src.indexOf("}", j)) {
          err(`${file}: nested template literal not supported by the minifier`);
        }
        j++;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      prev = "`";
      continue;
    }
    if (c === "/" && regexOk()) {
      let j = i + 1;
      let cls = false;
      while (j < n) {
        const ch = src[j];
        if (ch === "\\") j++;
        else if (ch === "[") cls = true;
        else if (ch === "]") cls = false;
        else if (ch === "/" && !cls) break;
        else if (ch === "\n") break;
        j++;
      }
      j++;
      while (j < n && /[a-z]/i.test(src[j])) j++;
      out += src.slice(i, j);
      i = j;
      prev = "a";
      continue;
    }
    if (c === "\r") {
      i++;
      continue;
    }
    if (c === "\n") {
      out = out.replace(/[ \t]+$/, "");
      if (out && !out.endsWith("\n")) out += "\n";
      i++;
      while (src[i] === " " || src[i] === "\t") i++;
      continue;
    }
    if ((c === " " || c === "\t") && (out === "" || out.endsWith("\n"))) {
      i++;
      continue;
    }
    out += c;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out.trim() + "\n";
}

/* ----------------------------------------------------------------- build */
const shellSrc = rd("src/shell.html");
const slideFiles = list("src/slides", ".html").filter((f) => !ONLY || ONLY.test(f));
const slides = [];
const seenIds = new Map();
const fragments = [];
for (const file of slideFiles) {
  const src = rd("src/slides/" + file);
  const meta = validateSlide(file, src);
  if (meta) {
    if (seenIds.has(meta.id)) err(`duplicate slide id "${meta.id}" in ${file} and ${seenIds.get(meta.id)}`);
    seenIds.set(meta.id, file);
    slides.push(meta);
  }
  fragments.push(src.trim());
}
if (!slideFiles.length && !flag("--allow-empty")) err("no slide fragments found (use --allow-empty for a shell-only build)");

// Duplicate ids anywhere in the page (shell + slides).
{
  const ids = new Map();
  for (const [where, s] of [["shell", shellSrc.replace(/<!--[\s\S]*?-->/g, "")], ...fragments.map((s, i) => [slideFiles[i], s.replace(/<!--[\s\S]*?-->/g, "")])]) {
    for (const m of s.matchAll(/\sid="([^"]+)"/g)) {
      if (ids.has(m[1]) && m[1] !== "") err(`duplicate id "${m[1]}" (${ids.get(m[1])} and ${where})`);
      else ids.set(m[1], where);
    }
  }
}

if (!shellSrc.includes("<!--SLIDES-->")) err("shell.html has no <!--SLIDES--> marker");
for (const k of ["{{V_CSS}}", "{{V_JS}}", "{{V_FACTS}}"]) if (!shellSrc.includes(k)) err(`shell.html missing ${k}`);

const cssFiles = list("src/css", ".css");
const jsFiles = list("src/js", ".js");
const cssSrc = cssFiles.map((f) => ({ f, s: rd("src/css/" + f) }));
for (const { f, s } of cssSrc) {
  const bare = s.replace(/\/\*[\s\S]*?\*\//g, "");
  if (/font-size\s*:[^;{}]*\d\s*px/i.test(bare)) err(`src/css/${f}: px font size`);
  if (/(?<![-\w])color\s*:\s*(#ffda08|var\(--accent\))/i.test(bare)) err(`src/css/${f}: accent used as text colour`);
}
const css = "/* portfolio27 build. Edit src/css. */\n" + cssSrc.map(({ s }) => minCss(s)).join("\n");
const js = "/* portfolio27 build. Edit src/js. */\n" + jsFiles.map((f) => minJs(rd("src/js/" + f), "src/js/" + f)).join(";\n");
try {
  new vm.Script(js, { filename: "portfolio27.js" });
} catch (e) {
  err("minified JS does not parse: " + e.message);
}
const facts = rd("facts.js");
try {
  new vm.Script(facts, { filename: "facts.js" });
} catch (e) {
  err("facts.js does not parse: " + e.message);
}
if (/password/i.test(facts.replace(/Never put a password in this file\./, ""))) warn("facts.js mentions 'password'");

const vCss = sha8(css);
const vJs = sha8(js);
const vFacts = sha8(facts);
const html = minHtml(shellSrc.replace("<!--SLIDES-->", fragments.join("\n")))
  .replace("{{V_CSS}}", vCss)
  .replace("{{V_JS}}", vJs)
  .replace("{{V_FACTS}}", vFacts);

if (/NEEDS VIPUL/.test(html + css + js + facts)) err("placeholder token found in output");
if (/<(iframe|object|embed)\b/i.test(html)) err("iframe/object/embed in output");

/* ------------------------------------------------------------- reporting */
const sizes = [
  ["index.html", html],
  ["portfolio27.css", css],
  ["portfolio27.js", js],
  ["facts.js", facts],
].map(([name, s]) => ({ name, raw: Buffer.byteLength(s), gz: gz(s) }));
const totalGz = sizes.reduce((a, s) => a + s.gz, 0);
const totalRaw = sizes.reduce((a, s) => a + s.raw, 0);
const budgetBySeconds = {};
for (const d of [30, 45, 60])
  budgetBySeconds[d] = slides.filter((s) => s.depth <= d && (!s.appendix || s.appendix === "promoted")).reduce((a, s) => a + s.budget, 0);

console.log(`portfolio27 build ${CHECK ? "(check)" : ""}`);
console.log(`  slides: ${slides.length}${ONLY ? " (filter " + ONLY + ")" : ""}   css: ${cssFiles.length} files   js: ${jsFiles.length} files`);
console.log("  file".padEnd(20) + "raw".padStart(11) + "gzip".padStart(12));
for (const s of sizes) console.log("  " + s.name.padEnd(18) + kb(s.raw) + kb(s.gz));
console.log("  " + "TOTAL".padEnd(18) + kb(totalRaw) + kb(totalGz));
console.log(`  budget: ${kb(totalGz).trim()} of ${kb(BUDGET).trim()} gzip (${((totalGz / BUDGET) * 100).toFixed(1)}%)`);
const open = slides.filter((s) => s.placeholders);
if (open.length) console.log(`  placeholders still open on ${open.length} slide(s): ${open.map((s) => s.id).join(", ")}`);
console.log(`  versions: css ?v=${vCss}  js ?v=${vJs}  facts ?v=${vFacts}`);
if (totalGz > BUDGET) err(`over budget: ${totalGz} > ${BUDGET} gzipped bytes`);
if (warnings.length) {
  console.log(`\n  ${warnings.length} warning(s):`);
  warnings.forEach((w) => console.log("   - " + w));
}
if (errors.length) {
  console.error(`\n  ${errors.length} error(s):`);
  errors.forEach((e) => console.error("   x " + e));
  console.error("\nbuild failed, nothing written");
  process.exit(1);
}

if (CHECK) {
  console.log("\ncheck ok");
  process.exit(0);
}

const manifest = {
  note: "Generated by portfolio27/build.mjs. Do not edit.",
  budgetUnit: "seconds at depth 45 per slide; budgetBySeconds sums slides in the flow at each depth",
  versions: { css: vCss, js: vJs, facts: vFacts },
  gzipBytes: Object.fromEntries(sizes.map((s) => [s.name, s.gz])),
  gzipTotal: totalGz,
  budgetBySeconds,
  slides: slides.map((s, i) => ({ index: i, ...s })),
};
fs.writeFileSync(path.join(root, "index.html"), html);
fs.writeFileSync(path.join(root, "portfolio27.css"), css);
fs.writeFileSync(path.join(root, "portfolio27.js"), js);
fs.writeFileSync(path.join(root, "build-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log("\nwrote index.html, portfolio27.css, portfolio27.js, build-manifest.json");
