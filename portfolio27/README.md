# Portfolio27

Private, gated portfolio presentation for `/portfolio27/`.

## Start here

Read [`CONTINUATION.md`](./CONTINUATION.md) before changing anything. It is the portable handoff for the next agent: the user’s goals, what was built, what was verified, the facts still missing, and the later creative-direction pivot.

## Local preview

```bash
node portfolio27/build.mjs
npx http-server . -p 8080 -c-1
```

Open `http://127.0.0.1:8080/portfolio27/` — never open the page as `file://`.

The existing portfolio password is required. Do not put it in source, docs, logs, tests, commit messages, or prompts.

## Build and QA

```bash
node portfolio27/build.mjs --check
node portfolio27/build.mjs
PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright" npx playwright test -c portfolio27/qa/playwright.config.mjs
```

`build.mjs` assembles `src/` into the root-level static outputs:

- `index.html`
- `portfolio27.css`
- `portfolio27.js`
- `build-manifest.json`

Do not edit those generated files by hand.

## What belongs in Git

Commit source, build outputs, portable media, and the QA harness. Generated visual QA output is intentionally ignored:

- `qa/.shots/`
- `qa/artifacts/`
- `qa/test-results/`
- one-off QA helpers and text dumps

Those files remain available in a local stash on the originating Mac but are not useful Git history.

## Guardrails

- This is a static GitHub Pages page, deliberately not a Next.js app.
- Keep typography in `rem`; interactive controls need a `:focus-visible` ring.
- No dependencies or live iframes. Use recorded media only.
- Gate with `PortfolioGate.verify()` (SHA-256); never compare a plaintext password.
- Never invent portfolio facts. Use the `F01`–`F12` fact slots in `facts.js`, whose defaults are intentionally `null`.
- Keep the page unlisted: no navigation entry, no sitemap entry, `noindex`, and the `/portfolio27/` robots rule.
- The final built HTML + CSS + JS + facts budget is ≤60 KB gzip.
