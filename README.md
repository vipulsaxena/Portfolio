# Portfolio

Personal portfolio website for showcasing product design work, case studies, and background. The site is a static front-end project deployed via GitHub Pages.

## Tech stack

| Layer | Technologies |
| --- | --- |
| **Markup & content** | HTML5, semantic structure, Open Graph / Twitter meta tags |
| **Styling** | CSS3 (custom stylesheets), [Inter](https://fonts.google.com/specimen/Inter) via Google Fonts |
| **Layout (case studies)** | [Tailwind CSS](https://tailwindcss.com/) (CDN) on selected project pages |
| **3D & motion** | [Spline](https://spline.design/) viewer, [PixiJS](https://pixijs.com/) (animated background), [Vanilla Tilt](https://mickuuh.com/VanillaTilt.js/) |
| **Scripts** | Vanilla JavaScript (ES modules + classic scripts), jQuery (legacy helpers on index) |
| **Local dev** | [http-server](https://www.npmjs.com/package/http-server) |
| **Hosting** | GitHub Pages (`gh-pages` branch) |
| **API** | Cloudflare Workers (TypeScript) + D1, Workers AI (via AI Gateway), Durable Objects |

## Backend (`worker/`)

A single Cloudflare Worker serves every API route. See [worker/README.md](worker/README.md) for one-time setup (D1 database, `ADMIN_PASSWORD` secret, deploy).

| Area | Routes | Notes |
| --- | --- | --- |
| **Visitor chat** | `POST/PATCH /api/chat/session`, `POST /api/chat/message` | Sessions and messages stored in D1 (`schema.sql`, `migrations/`). |
| **AI replies** | `POST /api/chat/complete` | Workers AI (Llama 3.1 8B, falling back to Mistral 7B) through AI Gateway, grounded in `src/knowledge.ts` and `src/highlights.ts`. |
| **Admin** | `/api/admin/login`, `logout`, `me`, `sessions`, `sessions/:id` (GET/PATCH/DELETE) | Gated by the `ADMIN_PASSWORD` secret. Login is disabled until it is set. |
| **Live presentation** | `POST /api/present/start`, `/api/present/ws` (WebSocket) | `PresentationRoom` Durable Object (`src/presentation.ts`) syncs slide and scroll position from presenter to audience, with rate limits and session time limits. |

Allowed origins (CORS) are set in `ALLOWED_ORIGINS` in [worker/wrangler.toml](worker/wrangler.toml).

### Admin pages (`/admin/`)

- `/admin/` — chat conversation inbox
- `/admin/llm-chat/` — LLM chat console
- `/admin/presentation/` — presentation mode (`/present.html` redirects here)
- `/admin/about-hero/` — About hero archive
- `/admin/prototypes/` — built prototypes embedded in case studies

### Configuration

Set the Worker URL in **both** [js/vipul-chat-config.js](js/vipul-chat-config.js) and [admin/admin-config.js](admin/admin-config.js).

### Local API development

```bash
# Terminal 1 — static site
npm start

# Terminal 2 — API
cd worker && npm install && npm run db:migrate:local && npm run dev
```

The API runs at `http://localhost:8787`. Chat works offline without the API (UI + built-in answers); messages persist once the API is reachable.

### Worker tests

From `worker/` (override the target with `API_BASE_URL`):

```bash
npm run test:sync        # chat session/message sync
npm run test:knowledge   # knowledge-base answers
npm run test:complete    # AI completion endpoint
```

## Codebase overview

```
Portfolio/
├── index.html               # Home — featured work stack, gated previews, more-work grid
├── about.html               # About — bio, interactive avatar, Spline scene
├── raisin.html, olx.html,   # Case studies (Tailwind CDN + shared shell)
│   n26.html, gomart.html,
│   goplay.html, instalively.html, silent-ninja-redesign.html
├── *-presentation.html      # Slide-deck versions (raisin, olx, n26, gomart)
├── template*.html, t.html   # Case study layout references
├── present.html             # Redirect to /admin/presentation/
├── 404.html, robots.txt, sitemap.xml, CNAME
├── css/
│   ├── style.css            # Global styles, layout, components
│   ├── shell.css            # Shared header, footer, navigation shell
│   ├── portfolio-deck-motion.css  # Deck slide crossfade timing
│   ├── vipul-chat.css       # Chat widget
│   └── ...                  # zoom, tiny-slider, cursor, n26-web, follow-me
├── js/
│   ├── portfolio-gate.js    # Case study password gate (SHA-256 hash compare)
│   ├── portfolio-access-*.js, portfolio-gate-previews.js  # Gate state on links/previews
│   ├── vipul-chat*.js       # Chat widget, knowledge base, config
│   ├── raisin-present.js    # Raisin deck builder (clones beats from the case study)
│   ├── portfolio-deck-crossfade.js, n26-web.js, olx-web.js  # Deck/case study helpers
│   ├── featured-stack.js    # Home page featured work stack
│   ├── custom.js            # AI Colors background (PixiJS orbs)
│   ├── dot-grid.js, liquid-glass.js, field-surface.js, scroll-surface.js
│   ├── custom-cursor.js, sonic.js, zoom.js, portfolio-lightbox.js, transition.js
│   ├── about-avatar.js, about-hover-reveal.js
│   └── gtag-init.js, lazy-third-party.js, defer-spline.js  # Analytics and lazy loading
├── images/                  # Logos, previews, avatars
├── assets/<project>/        # Case study media (screenshots, video)
├── raisin-assets/, gomart-assets/  # Raisin / GoMart media and prototypes
├── admin/                   # Password-gated admin tools (see above)
├── worker/                  # Cloudflare Worker API, D1 schema, tests
└── package.json             # Local dev server script
```

### Main pages

- **Home (`index.html`)** — Featured work stack with password-gated preview modals, plus a "more work" grid.
- **About (`about.html`)** — Profile copy with hover-triggered avatar transitions over a Spline 3D board.
- **Case studies** — Long-form project pages built with Tailwind and shared shell components.
- **Presentation decks** — Slide versions of the case studies for interviews and reviews. The Raisin deck is assembled at runtime by `js/raisin-present.js` from sections of `raisin.html`.

### Case study access

Raisin, OLX, N26 and GoMart are gated by `js/portfolio-gate.js`, which compares the SHA-256 of the entered password to a stored hash and remembers access in `localStorage`. The chat widget can also unlock them. This is a deterrent, not server-side security.

### Notable interactions

- **AI Colors** — Procedural background palette randomization (`js/custom.js`).
- **Liquid glass** — Frosted card hover states (`js/liquid-glass.js`).
- **Sonic feedback** — Optional UI sounds (`js/sonic.js`).
- **Haptics** — Small taps on touch devices, home and about pages (`js/haptics.js`, using a committed copy of [web-haptics](https://github.com/lochie/web-haptics) in `js/vendor/`).
- **Label morphs** — Luminescence and SFX labels morph between values, home and about pages (`js/label-morph.js`, using a committed copy of [torph](https://github.com/lochie/torph)).
- **Password feedback** — A wrong password shakes the field and eases the message in (`js/password-feedback.js`).
- **Loading blocks** — Shimmering placeholders for images, videos and embeds on every page except the presentations (`js/media-skeletons.js`, using a committed copy of [skullet](https://github.com/lochie/skullet)).
- **Avatar morph** — Crossfades between PNG avatars when hovering highlighted bio phrases (`js/about-avatar.js`).
- **Chat widget** — Step-by-step flow (email → intent → optional password) with built-in answers and AI replies (`js/vipul-chat.js`).

### Maintenance notes

- **Gated case studies:** when adding one, update the gate key list in both `js/portfolio-gate.js` and `js/vipul-chat-config.js`.
- **Cache busting:** script tags use manual `?v=` query strings, and the chat config has `ASSET_VERSION`. Bump them when changing those files.
- **Raisin media:** ship WebP and MP4 only. PNG/MOV masters stay in `raisin-assets/_sources/` (git-ignored).

## Local development

```bash
npm install
npm start
```

This runs `http-server` and serves the site at `http://localhost:8080` (default port). Open `index.html` or `about.html` in the browser.

> **Note:** Some features (ES modules, WASM, Spline) require serving over HTTP — opening files directly via `file://` may not work reliably.

## Deployment

The live site is published from the **`gh-pages`** branch to GitHub Pages. Push to that branch to update production.

## Browser support

Modern evergreen browsers (Chrome, Firefox, Safari, Edge). CSS uses `rem` units, flexbox, and progressive enhancement; reduced-motion preferences are respected where implemented.

## License

ISC — see `package.json`.
