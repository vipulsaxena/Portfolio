# Portfolio27 continuation context

## Status 2026-12-22, round 3

27 slides, 39:15 of talk budget, 23 QA tests pass. Key results: 80% adoption, then order rate +38% (app +58%). Order:
hello, raisin, wealth-hub (component wall), the-problem (old web, then old app), key-jobs (customer insights),
block-model, the-structure (savings / investments / pension with sub-products and crafted glyphs), the-complexity,
critique (wireframes only: concept A, then B), final-components (design critique video), direction (selected
direction, then colour map and component anatomy), before-after, the-cost, saying-no, home, the-test (with the
Maze report), shipped, built-not-drawn (prototype toward parity), the-outcome, a-miss, still-wrong, orchestrate,
ai-rule, the-team, whats-next (Cura in the Raisin app layout, source design/cura-home.src.html), for-you.
Dropped: the-conflict and the-case (merged into the-structure), the-range, tested, winning-the-room, one-rule, craft.
To confirm: sub-product lists per market, block-model colours, the Orchestrate role.

## Status on 2026-12-22 (read this first)

The rebuild described below has happened. Gates 1 (story), 2 (visual style) and 3 (screen vs voice) are approved; the gate pages live in Vipul's private Notion knowledge base, not in this repo.

- **Deck:** 26 slides in `src/slides/`, one per Gate 3 entry, about 39 minutes spoken. Built with `node portfolio27/build.mjs`.
- **Style:** locked keynote style, see `design/keynote-style-samples.html`. Pastel gradient stages (`data-tone="lav|peach|mist"`), Newsreader headlines, Jost text, Inter numbers, bare UI heroes, a frosted magnifier, dotted fills, rulers, spring motion. Fonts are self-hosted in `fonts/`.
- **Engine:** `src/js/10-nav.js` (canvas, steps, hash), `20-motion.js` (declarative `data-in` entrances and `data-fx` effects: count, ring, ruler, coins, bar, regroup, swipe), `30-presenter.js` (N notes, P notes window, T timer, G jump, F fullscreen, ? help). The gate, core and lazy-media modules are unchanged.
- **Placeholders:** shown on screen as "To add: …" chips (class `ph`); the build lists the slides that still have one. Speaker notes mark open items as [Vipul to add: …].
- **QA:** `qa/deck.spec.mjs` (22 tests) and `qa/shots.mjs`.
- Nothing deploys to `gh-pages` until Vipul approves the build.

Everything below is the earlier history, kept for context.

---

Last updated: 2026-12-21
Purpose: give the next agent enough context to continue without the private chat transcript. This file is deliberately candid about what is built, what is verified, what is unconfirmed, and what direction has since changed.

## The user and the current decision

Vipul is building a gated, unlisted portfolio page at `vipulsaxena.com/portfolio27`, positioned around Raisin work and a Staff/Product Design leadership narrative.

The current deck implementation is **on hold, not approved**.

The user’s latest design feedback was:

> “I think it lacks creativity, taste and its so heavy with text… I was hoping for a much minimal deck. The content itself should have been thought through again in structure and still present core assets as it like the Before/After or showing the 4x tabs or the vibe coded prototype. No chapters, No need of navigation just a simplified deck.”

Do **not** merely trim the existing “Six calls” deck. Its template, row anatomy, presenter UI, chapter numbers and ledger were built around a defensibility-first strategy; that is exactly what the user rejected. First return a concise, visual-first story proposal for approval. Then rebuild only after the user responds.

The recommended new direction is:

1. No chapters, numbered calls, jump index, depth control, appendix in the main flow, or on-screen provenance chips.
2. Roughly 8–12 slides, with one assertion or one asset per slide.
3. Let images carry the case: full-size before/after dashboard, paired hierarchy concepts, donut/treemap evidence, four mobile tabs, vibe-coded earnings prototype, an honest miss, Cura.
4. Keep caveats, fact definitions and Q&A in notes/private material rather than on every screen.
5. Retain fact safety. “Minimal” must mean **fewer claims**, not unqualified claims.

Nothing should deploy to `gh-pages` until the visual rethink is approved.

## Why this exists

The original work combined:

- panel-feedback analysis;
- Alex Fitch / Descript presentation principles;
- Riffle design-hiring workshop guidance;
- a requirement to show design leadership without claiming unverified attribution.

The earlier direction was named **“Six calls”**: an outcome-led case narrated as six decisions, each with situation, options, my call, result and regret. It was rigorous and well-tested but became too much like a projected case-study document.

This branch preserves that work as source material and a fact-safe baseline. It is not the target visual expression anymore.

## User decisions and history

### Original brief

- Raisin only; Staff Product Designer / systems-leadership positioning.
- Public by URL but gated behind the existing password; no new navigation entry point.
- Static GitHub Pages rather than a new app framework.
- Vipul’s site identity: minimal ink/white/yellow, Inter, not a generic portfolio template.
- Recorded video only, no live embeds.
- Take ownership, write in an executive but human voice.
- Never invent facts; use graceful fallback copy where evidence is not confirmed.

### Source material supplied or referenced

- Alex Fitch / Descript “Sneak Peek” presentation video/transcript.
- Riffle Design Hiring Handbook workshop/transcript.
- Existing Raisin case study and presentation assets in this repository.

### Earlier slide-level feedback (superseded by the minimal-deck pivot)

- Remove the “B2C” chip on the old slides 4 and 11.
- Add “Product & Design” and “Parallel track” chips on the old slide 18.
- Scale the old slide 19 image to 1.3×.
- Improve the old slide 11 title.

Those requests were absorbed into the prior deck work; do not spend time preserving its slide numbering after the redesign.

### Site work kept separate

On 2026-12-19, a separate `gh-pages` commit was published for homepage, About and public GoMart work:

`a2107ad Refresh homepage, About, and GoMart access`

Do not mix that published site work into this portfolio redesign unless the user asks.

## What is currently built

The old implementation is a static deck generator:

```text
portfolio27/
  src/
    shell.html
    slides/*.html
    css/*.css
    js/*.js
  media/
  qa/
  build.mjs
  facts.js
  index.html              generated
  portfolio27.css         generated
  portfolio27.js          generated
  build-manifest.json     generated
```

`node portfolio27/build.mjs` concatenates and validates all slide fragments. `--check` validates without rewriting.

The deck has 22 slides in the 60-minute flow, 18 at 45 minutes and 12 at 30 minutes. The initial full QA result was:

- build total: **34.85 KB gzip** of a 60 KB budget;
- `32/32` Playwright tests passing;
- no console, network or overflow problems at 1280×720, 1440×900 and 1920×1080;
- manual portrait pass at 390×844 after reflow fixes.

Those numbers describe the old deck, not acceptance of the new direction. Re-run all checks after any redesign.

## Source architecture worth retaining

### Builder contract

`build.mjs` expects:

- one top-level `<section class="slide …">` per fragment;
- unique kebab-case IDs;
- `data-budget` seconds, `data-depth` 30/45/60, `data-call` 1–6;
- appendix sections via `data-appendix` / `.slide--appendix`;
- images with `data-src`, `alt`, `width`, `height`;
- videos with `data-src`, `data-poster`, `muted`, `playsinline`, `preload="none"` and no `autoplay`;
- internal links only (`href` beginning `#`);
- fact IDs F01–F12 only.

It rejects external links, iframes, scripts in slide fragments and px font sizes.

### Runtime

`window.P27` provides:

- `go('#/id/step')`, `state()`, `getSlides()`, `getFlow()`;
- depth `getDepth()` / `setDepth()`;
- `setModal()`, `announce()`, media hydrate/play/reset helpers;
- `facts.apply()`;
- events `p27:unlocked`, `p27:slidechange`, `p27:stepchange`, `p27:depthchange`, `p27:key`.

The old presenter features include notes, timer, depth dial, jump index, help, image lightbox and video replay. The new minimal deck probably needs only navigation, notes, accessible media/lightbox and maybe timer. Delete complexity only after confirming nothing in the gate/build contract depends on it.

### Gate and shared files

This branch includes two shared-file changes:

- `js/portfolio-gate.js`: adds `"portfolio27AccessGranted"` to `GATE_KEYS`.
- `robots.txt`: adds `Disallow: /portfolio27/`.

The page itself uses `PortfolioGate.verify()` (SHA-256). Never write or log the password. The gate is a client-side deterrent, not real access control: the HTML and media remain fetchable by someone with the URL.

## Fact discipline

`facts.js` intentionally sets every fact to `null`. That leaves fallback wording on screen. Fill a fact only when Vipul confirms it; renderer slots in `src/js/02-facts.js` safely replace copy using `textContent`.

| Fact | Needed confirmation | Why it matters |
|---|---|---|
| F01 | Adoption numerator, denominator, window, markets, actual | Makes the hero concrete |
| F02 | Whether mobile 74% is target/result/other | Avoids a misleading mobile claim |
| F03 | Flat-list dissent, rationale, decision-maker, cost | Strongest leadership decision |
| F04 | One named system/craft choice, alternative, effect, regret | Makes craft credible |
| F05 | Baseline/concept/Maze sample counts | Makes evidence precise |
| F06 | Formal title, level, team context | Role framing |
| F07 | Final say for web hierarchy and mobile tabs | Ownership accuracy |
| F08 | Durable enablement measure and coaching story | Makes capability human |
| F09 | Cura status and authorship | Vision versus shipped work |
| F10 | Market rollout/live count | Prevents “live in 12” overclaim |
| F11 | Per-call regrets | Old ledger completeness; may be less relevant after rethink |
| F12 | Approval of exact hero line | Locks the headline |

Safe current claims:

- “Led Wealth Hub design for Raisin’s 12 B2C markets. Three months after launch, adoption met its 80% target.”
- NPS is a range by market: Germany +23, Netherlands +35, Poland +53, Spain +53. Do not average it or show an arrow.
- ~€85bn AuM is **company context**, dated H1 2026, never design impact.
- Engagement `+38% / 58%` has no confirmed baseline/period and must remain observed, not causal, or be removed.
- Mobile Maze comparison is 92.9% versus 71.4%, 14 responses. Keep the small-sample qualifier if used.
- Cura is a design vision, not a shipped product.
- AI programme: four tools, eight designers coached, four playbooks; do not claim a usage or speed result not confirmed.
- Zero-state had no conversion lift; Wrapped had no significant assets gain.

Never use:

- “80% of customers”;
- “12 countries” or “launched in 12”;
- “validated”, “proved”, “caused”, “Product wanted”;
- `+38% / +9%`;
- “30% faster”, “still in use”, “final hiring decision”;
- an NPS arrow or a claimed before/after;
- any gate password.

## Assets to put first in the new story

These are the assets the user explicitly wants to lead with:

| Moment | Asset(s) |
|---|---|
| Before / after | `raisin-assets/assets/img/proof/dash-old.webp`, `dash-new.webp` |
| Portfolio hierarchy comparison | the paired web dashboard concepts in `raisin-assets/assets/img/dashboard-web/` and old `06-call-2-pair.html` |
| Evidence: donut versus treemap | posters `portfolio27/media/posters/{treemap,donut}.webp` and the source dashboard assets |
| Four mobile tabs | `raisin-assets/assets/img/dashboard-mobile/tabs/{l1,l2,l3,l4}.webp` (and dark variants `d1`–`d4`) |
| Mobile test | `raisin-assets/assets/img/dashboard-mobile/maze-report.webp` |
| Vibe-coded prototype | `raisin-assets/assets/img/dashboard-mobile/samsung-earnings-mockup.webp` |
| Team capability | `portfolio27/media/orchestrate.webp` and AI-enablement assets |
| Cura | `portfolio27/media/cura-slide-{1,3,5}.webp` |
| Honest miss | `portfolio27/media/{zero-state-demo-12s.mp4,critique-lite.mp4}` and posters |

When redesigning, do not shrink these into evidence panels with dense captions. Use them as the slide.

## Old “Six calls” story, for reference only

1. Set the bar and the order: define success, web first; regret mobile waited.
2. Structure over a list: holdings/portfolio before product catalogue; trade-off catalogue familiarity.
3. Evidence over opinion: test donut/treemap, structured/flat and unified/split attention; directional small sample.
4. One system, twelve markets: colour encodes risk class; system spans three market types.
5. Re-ground mobile: inherit the concept, redesign the surface; tabs beat portfolio-card home in Maze.
6. Build capability: tools, coaching and playbooks; not an organisation-wide claim.
7. Misses: zero-state and Wrapped.
8. Cura: future-state vision.

The narrative material remains valuable. The visual framing and level of on-screen explanation do not.

## QA and local commands

```bash
node portfolio27/build.mjs --check
node portfolio27/build.mjs
PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright" \
  npx playwright test -c portfolio27/qa/playwright.config.mjs
```

The QA suite covers gate behaviour without knowing the password, slide/hash navigation, cuts, presenter controls, fact slots, banned claims, media semantics, budget, responsive geometry, reduced motion and basic accessibility.

Run local preview from repository root:

```bash
npx http-server . -p 8080 -c-1
```

Then open `http://127.0.0.1:8080/portfolio27/`.

On the originating Mac, `http-server` can fail under the sandbox due to `uv_interface_addresses`; an unsandboxed local run worked. Playwright may need `PLAYWRIGHT_BROWSERS_PATH=/Users/vipulsaxena/Library/Caches/ms-playwright`.

## Git and portability

- This branch is intentionally separate from the published `gh-pages` work.
- Commit source, portable media, built outputs, the QA harness, `README.md` and this file.
- Do **not** commit `qa/.shots`, `qa/artifacts`, `qa/test-results` or the one-off QA helpers. They are 421 generated files / about 65 MB and are reproducible.
- The originating Mac keeps those generated files in local stashes as a backup.
- No Portfolio27 page has been deployed.

## Recommended first prompt on the other Mac

> Read `portfolio27/CONTINUATION.md` and `portfolio27/README.md`. Do not continue the existing “Six calls” layout. Propose an 8–12 slide, visual-first Raisin portfolio deck with no chapters or navigation UI. Lead with the before/after, mobile tabs and vibe-coded prototype. Keep all factual claims safe and ask before rebuilding.
