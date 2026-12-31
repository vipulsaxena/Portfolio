# Server-side Case Study Lock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Host vipulsaxena.com on Cloudflare Workers so locked case studies and their media leave the server only after the password has been checked there.

**Architecture:** A build script sorts the repo's files into `public`, `locked` and `excluded`. Public files ship with the `portfolio-site` Worker. Locked files ship with a second Worker, `portfolio-vault`, which has no public address and is reachable only through a service binding. A URL with no public file falls through to the site Worker, which shows the password page or, with a valid signed cookie, streams the file from the vault.

**Tech Stack:** Cloudflare Workers + Static Assets, TypeScript, Wrangler 4 (already used by `worker/`), Node 22 `node --test`, Playwright. No front-end framework or new runtime dependencies.

**Spec:** the Decisions section below; there is no separate spec file.

## Decisions

| Topic | Decision |
|---|---|
| Hosting | The whole site, public and locked, is served by Cloudflare. GitHub only stores the code |
| Branches | New default branch `main` deploys to Cloudflare. `gh-pages` stays frozen as the current live site until the switch, then is retired |
| Locked | Raisin, OLX, N26 (page + presentation each), `portfolio27/`, their media, both Raisin prototypes |
| Public | GoMart (page + presentation) and everything else on the site today |
| Password | One for everything, stored only as the secret `PORTFOLIO_PASSWORD` |
| portfolio27 share key | Its separate second key is removed; old share links stop opening the deck |
| Share links | `?password=` keeps working, then the server removes it from the address |
| Stay unlocked | 7 days per browser; changing the password signs everyone out |
| Live presentations | Followers of a live session get Raisin, OLX and N26 for 2 hours, never portfolio27 (as today) |
| Link previews | The password page keeps each project's title and Open Graph tags, and returns 200 |

## Global Constraints

- Never write the password, old or new, in source, tests, docs, commits or logs. Tests use `test-password`.
- **Never merge this work into `gh-pages`.** Task 5 removes the in-page gates, so GitHub Pages would serve the case studies unlocked. It goes to `main`.
- Existing URLs keep working, including `.html`, extensionless and `/f/CODE`.
- No visual change except one shared password page, built from the current gate design.
- No file over 25 MiB in either Worker.
- portfolio27: edit `src/` and run `build.mjs`; never edit its generated files.
- Locked responses never carry a `public` Cache-Control directive.

## Review Focus

1. Odd spellings of a locked URL (`%2E`, `//`, `../`, no extension) show the password page, never the file. (Task 4)
2. A password pasted with a stray space or newline still unlocks. (Task 3)
3. Safari can play and seek video, public and locked. (Task 4)
4. Following a live presentation opens case studies without a password, but not portfolio27. (Task 6)
5. A cookie that is expired, edited, or issued under an old password shows the password page, not an error. (Task 2)

## File Structure

```
site/
  files.mjs            classify(): the only list of what is public / locked / excluded
  build.mjs            writes .site/public and .site/locked (git-ignored)
  wrangler.jsonc       portfolio-site
  src/index.ts         routing only
  src/session.ts       sign and verify the cookie (also imported by worker/)
  src/auth.ts          /auth/unlock, /auth/follow, /auth/lock
  src/files.ts         vault and asset fetch, byte ranges, cache headers
  src/gate.ts          password page per project
  src/gate.html        its markup, moved from the current gates
  vault/wrangler.jsonc portfolio-vault
  vault/index.ts       export default { fetch: (r, env) => env.ASSETS.fetch(r) }
  test/*.test.ts       node --test
  e2e/*.spec.mjs       Playwright against wrangler dev
js/portfolio-gate.js   rewritten: a thin client for /auth/*
js/locked/chat-knowledge.js   locked chat text, moved out of the public script
```

---

### Task 1: Sort and build the files

**Files:** Create `site/files.mjs`, `site/build.mjs`, `site/test/files.test.ts`. Modify `package.json`, `.gitignore` (add `.site/`).

**Interfaces — Produces:**
- `classify(path: string): "public" | "locked" | "excluded"`; throws `Unclassified: <path>` when no rule matches
- `npm run build:site`, `npm run test:site`

Rules, first match wins:
- **excluded:** dotfiles, `docs/`, `site/`, `worker/`, `tools/`, `sourcemaps/`, `package*.json`, `pnpm-lock.yaml`, `*.md`, `CNAME`, `t.html`, `template.html`, `template-2.html`, `portfolio27/{src,qa,design}/`, `portfolio27/build*`, `raisin-assets/{scripts,review-screenshots}/`, `assets/goplay/goplay_vid1.mp4`, `assets/goplay/details_page.mp4` (over the size limit, unused; `opt/` versions are used)
- **locked:** `{raisin,olx,n26}.html`, `{raisin,olx,n26}-presentation.html`, `portfolio27/`, `assets/{olx,n26}/`, `raisin-assets/` except `assets/css/` and `assets/js/` (GoMart uses those two), `admin/prototypes/`, `js/raisin-present.js`, `js/olx-web.js`, `js/n26-web.js`, `js/locked/`
- **public:** an explicit list of the remaining top-level files and folders, `template.js` included

- [ ] **Step 1: Write failing tests** for `classify`: `raisin.html`, `portfolio27/index.html`, `assets/olx/va-1.png`, `raisin-assets/assets/img/hero-bento/dell-desk.png`, `admin/prototypes/mobile-dashboard-ideation/index.html` → `locked`; `gomart.html`, `gomart-presentation.html`, `raisin-assets/assets/css/base.css`, `images/previews/R1.webp` → `public`; `t.html`, `worker/src/index.ts`, `portfolio27/src/shell.html` → `excluded`; `brand-new.html` throws.
- [ ] **Step 2:** `npm run test:site` → FAIL, module not found.
- [ ] **Step 3: Implement both files.** The build takes its list from `git ls-files`, hard-links rather than copies, and fails on an unclassified file or one over 25 MiB.
- [ ] **Step 4: Add a link test** on the built output: every local `src`, `href`, `poster`, `srcset` and CSS `url()` in a public file resolves to a public file, except page links to locked `.html` pages. Fix the classification if it finds something real.
- [ ] **Step 5:** `npm run build:site && npm run test:site` → PASS. Commit.

### Task 2: Signed session cookie

**Files:** Create `site/src/session.ts`, `site/test/session.test.ts`.

**Interfaces — Produces:**
- `type Scope = "all" | "follow"`; `interface Secrets { SESSION_SECRET: string; PORTFOLIO_PASSWORD: string }`
- `createSession(scope: Scope, ttlSeconds: number, s: Secrets, now?: number): Promise<string>`
- `readSession(request: Request, s: Secrets, now?: number): Promise<Scope | null>`
- `sessionCookies(value: string, ttlSeconds: number, scope: Scope): string[]`; `clearCookies(): string[]`

Cookie `folio_session` = `v1.<scope>.<expiry>.<base64url HMAC-SHA256>`, with `HttpOnly; Secure; SameSite=Lax; Path=/`. The signing key is HMAC(SESSION_SECRET, PORTFOLIO_PASSWORD), so a new password voids old cookies. A second, readable cookie `folio_ui=<scope>` only drives the Locked/Open labels and is never trusted by the server.

- [ ] **Step 1: Write failing tests:** round trip for both scopes; `null` for expired, scope edited from `follow` to `all`, truncated, empty, other `SESSION_SECRET`, other `PORTFOLIO_PASSWORD`; a malformed cookie returns `null` without throwing; empty secrets throw.
- [ ] **Step 2:** Run → FAIL. **Step 3: Implement** using `crypto.subtle.verify` for the comparison. **Step 4:** Run → PASS. Commit.

### Task 3: Unlock endpoint

**Files:** Create `site/src/auth.ts`, `site/test/auth.test.ts`.

**Interfaces:**
- Consumes: Task 2
- Produces: `handleAuth(request: Request, env: Env): Promise<Response | null>` (`null` when the path is not `/auth/*`); `checkPassword(input: string, env: Env): Promise<boolean>`; `overLimit(request: Request, env: Env): Promise<boolean>`

| Request | Result |
|---|---|
| `POST /auth/unlock {password}` | 204 + cookies, 401 `{"error":"wrong_password"}`, 429 `{"error":"too_many_attempts"}` |
| `POST /auth/lock` | 204, cookies cleared |

`checkPassword` compares as typed, then trimmed, by comparing SHA-256 digests in constant time. The limiter is a `ratelimits` binding named `ATTEMPTS`: 5 per 60 seconds, keyed by `CF-Connecting-IP`. It counts attempts before checking them.

- [ ] **Step 1: Write failing tests** with a fake `ATTEMPTS`: right password 204; `" test-password\n"` 204; wrong 401; over limit 429 even with the right password; invalid JSON, a non-string password, or one over 200 characters 401; a cross-site `Origin` 403; GET 405.
- [ ] **Step 2:** Run → FAIL. **Step 3: Implement.** **Step 4:** Run → PASS. Commit.

### Task 4: The two Workers, password page and file delivery

**Files:** Create `site/src/{index,files,gate}.ts`, `site/src/gate.html`, `site/wrangler.jsonc`, `site/vault/{index.ts,wrangler.jsonc}`, `site/test/range.test.ts`, `site/e2e/lock.spec.mjs`, `site/playwright.config.mjs`.

**Interfaces:**
- Consumes: Tasks 1–3
- Produces: `withRange(request: Request, full: Response): Promise<Response>`; `gatePage(project: "raisin" | "olx" | "n26" | "portfolio27"): Response`; `npm run dev:site` (builds, then `wrangler dev -c site/wrangler.jsonc -c site/vault/wrangler.jsonc`); `npm run e2e:site`

Config values (checked in a throwaway project on Wrangler 4.177):
- **Site:** `html_handling: "none"`, `not_found_handling: "none"`, flag `assets_navigation_has_no_effect`, `run_worker_first: ["/*.mp4", "/*.mov", "/*.webm"]`, bindings `ASSETS`, `VAULT`, `ATTEMPTS`
- **Vault:** `workers_dev: false`, `preview_urls: false`, no routes, `html_handling: "none"`, `run_worker_first: true`

Order in `index.ts`:
1. `/auth/*`.
2. Decode and normalise the path; malformed encoding is a 404.
3. Public file, trying the path, then `index.html` for folders, then `.html`. A folder without its trailing slash redirects.
4. `classify(path) === "locked"` (path variants as in 3): serve from the vault when the scope allows it. Otherwise a page gets `gatePage`, and any other file a bare 401.
5. `404.html` with status 404.

Other rules:
- Scope `follow` is refused for `portfolio27/`.
- A locked page with `?password=` runs `overLimit` and `checkPassword`, then redirects 302 to the same URL without it. A wrong password also redirects, to the password page.
- Headers: password page `no-store`; locked HTML `private, no-cache`; locked media `private, max-age=86400`. A `_headers` file in the public build gives images, video and fonts `max-age=86400`.
- The password page posts to `/auth/unlock`, then reloads. It keeps `js/password-feedback.js` and the preview images, and shows "Too many tries. Wait a minute and try again." on 429.

- [ ] **Step 1: Write failing range tests:** `bytes=0-99`, `bytes=100-`, `bytes=-50` → 206 with exact `Content-Range` and length; past the end → 416; none or several ranges → full 200 with `Accept-Ranges: bytes`.
- [ ] **Step 2: Write failing e2e tests:** without a cookie, every locked page, plus `/raisin`, `/raisin%2Ehtml`, `//raisin.html`, `/x/../raisin.html`, shows the password form and contains no text from the real page; one media file per locked folder returns 401. After unlocking, all of them open. `/gomart.html`, `/gomart-presentation.html`, `/`, `/about`, `/admin/` open without a cookie. `/raisin.html?password=test-password` ends at `/raisin.html`, unlocked. A `Range` request returns 206 for one public and one locked video. The password page for Raisin has its `og:title`.
- [ ] **Step 3:** Run → FAIL. **Step 4: Implement.** **Step 5:** `npm run test:site && npm run e2e:site` → PASS. Commit.

### Task 5: Move the pages to the server check

**Files:** Modify `index.html`, the six Raisin/OLX/N26 pages, `gomart.html`, `gomart-presentation.html`, `js/portfolio-gate.js`, `js/portfolio-access-index.js`, `js/portfolio-gate-previews.js`, `js/follow-me-bootstrap.js`, `js/follow-me.js`, `js/not-found.js`, `portfolio27/src/shell.html`, `portfolio27/src/js/04-gate.js`, `portfolio27/qa/deck.spec.mjs`. Delete `js/portfolio-access-bootstrap.js`, `js/portfolio-access-links.js`.

**Interfaces — Produces:** `PortfolioGate.unlock(password): Promise<"ok" | "wrong" | "limited" | "error">`, `PortfolioGate.isUnlocked(): boolean` (reads `folio_ui`), `PortfolioGate.syncCards(): void`

- [ ] **Step 1: Write failing e2e tests** in `site/e2e/pages.spec.mjs`: each of the three home pop-ups shows its error on a wrong password and opens its page on the right one; `/?password=test-password&open=olx` lands on OLX; labels read Locked before and Open after with no flash; GoMart opens in one click; portfolio27 starts on slide 1 after unlock; analytics and the raisin prototype embed still load; no console errors on any page.
- [ ] **Step 2: Write a failing leak test** in `site/test/leak.test.ts`: no built file, public or locked, contains `var PASSWORD`, `EXPECTED_SHA256` or `DECK_SHA256`.
- [ ] **Step 3:** Run both → FAIL.
- [ ] **Step 4: Implement.** Replace the three copied pop-up scripts with one that reads the company from the card. Remove gate markup, styles and scripts from locked pages; the server has decided before they load. Make sure `gtag-init.js` and anything else waiting for `portfolio-unlocked` starts straight away. Remove `gomartAccessGranted` everywhere. Rebuild portfolio27.
- [ ] **Step 5:** Run both suites plus portfolio27's QA suite → PASS. Compare before/after screenshots of the home pop-up, password page and first screen of each case study, desktop and mobile. Commit.

### Task 6: Live presentations

**Files:** Modify `worker/src/index.ts`, `worker/src/presentation.ts`, `site/src/auth.ts`, `site/src/index.ts`, `site/wrangler.jsonc` (service binding `CHAT` → `portfolio-chat`), `js/follow-me-bootstrap.js`, `js/follow-me.js`. Test `site/e2e/follow.spec.mjs`.

**Interfaces — Produces:** `GET /api/present/live?session=ID` → `{ live: boolean }` (true when the room is initialised and not ended); `POST /auth/follow {session}` → 204 + a 2-hour `follow` cookie, 403 when not live, 429 over limit.

- [ ] **Step 1: Write failing tests:** following a live session opens `/raisin.html` but `/portfolio27/` still asks for the password; an unknown or ended session gets 403; an existing `all` cookie is not downgraded; `/f/CODE` for a live session arrives at `/?f=CODE` with the cookie set.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** The Worker answers `/f/CODE`, replacing the redirect in `404.html`. Presenter start and follower join both await `/auth/follow` before navigating.
- [ ] **Step 4:** Run → PASS, including a two-browser check that a presenter moving Raisin → OLX brings the follower along. Commit.

### Task 7: Chat

**Files:** Create `js/locked/chat-knowledge.js`. Modify `js/vipul-chat.js`, `js/vipul-chat-knowledge.js`, `js/vipul-chat-config.js`, `worker/src/index.ts`, `worker/src/knowledge.ts`, `site/src/index.ts`, `worker/scripts/test-chat-knowledge.mjs`. Test `site/e2e/chat.spec.mjs`.

**Interfaces:**
- Consumes: `readSession` (Task 2), `PortfolioGate.unlock` (Task 5), `CHAT` (Task 6)
- Produces: `buildSystemPrompt(unlocked: boolean): string` in `worker/src/knowledge.ts`

- [ ] **Step 1: Write failing tests:** the built public `vipul-chat-knowledge.js` has no `raisin`, `olx` or `n26` entries other than `_public` ones; `buildSystemPrompt(false)` omits the locked section; a request claiming `unlocked: true` without a cookie gets the locked prompt; the right password in chat unlocks case studies and loads the extra answers; GoMart is answered fully without a password.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** The site Worker forwards `POST /api/chat/complete` to `CHAT` with the cookie, and the chat Worker verifies it with `readSession`, ignoring `body.unlocked`. Only this call moves to the site's address; other chat calls stay where they are. Update copy that lists GoMart as locked.
- [ ] **Step 4:** Run the new tests and the three existing `worker/` test scripts → PASS. Commit.

### Task 8: Staging, then go live

**Files:** Modify `README.md`, `worker/README.md`, `portfolio27/README.md`, `sitemap.xml`. Create `.github/workflows/deploy.yml` (test, then deploy vault → chat → site on push to `main`).

Steps marked **Owner** need Vipul. Step 2 creates new Workers and updates the live chat Worker, and steps 3–5 change the live site, so each needs their go-ahead.

- [ ] **Step 1 (Owner):** Set secrets `PORTFOLIO_PASSWORD` and `SESSION_SECRET` (`openssl rand -base64 32`) on both `portfolio-site` and `portfolio-chat`, using the new shared password, never the old one: that is public in the old site and in git history. Links with the old `?password=` stop unlocking. Add a Cloudflare deploy token to the repo's Actions secrets.
- [ ] **Step 2: Create `main` from this branch and deploy to staging from it.** `main` is Cloudflare's publishing branch from the first deploy on. Staging is a `workers.dev` address with `noindex`. Run the e2e suite against it, and confirm the vault has no public address. Deploy the chat Worker for staging under its own name (`portfolio-chat-staging`, own database, the staging address in `ALLOWED_ORIGINS`) and bind `CHAT` to it there. The live `portfolio-chat` stays as it is, because the updated one would treat every visitor to the old site as locked. Run the e2e suite with `SITE_URL`, `SITE_PASSWORD` and `CHAT_URL` set; check the chat's real AI answers and video in Safari by hand.
- [ ] **Step 3 (Owner): Move DNS.** Add `vipulsaxena.com` to Cloudflare, compare every imported record with the current provider (email records above all), turn off DNSSEC at the registrar if it is on, then change nameservers. Records still point at GitHub Pages, so visitors see no change.
- [ ] **Step 4: Switch over.** Update the live `portfolio-chat`, point `CHAT` at it, then attach `vipulsaxena.com` to the site Worker in place of the GitHub records, redirect `www`, turn off its `workers.dev` address, and run the e2e suite on the live domain. **Rollback (until step 5):** detach the domain and restore the GitHub records; `gh-pages` is unchanged.
- [ ] **Step 5 (Owner): Close the old doors.** Once the live domain checks pass, unpublish GitHub Pages, make the repo private, and make `main` the default branch. Delete `gh-pages` after a week without needing the rollback.
- [ ] **Step 6: Check from outside:** the old GitHub Pages address, raw GitHub links and direct media links no longer return locked files. Request removal of cached copies from Google where they exist.
