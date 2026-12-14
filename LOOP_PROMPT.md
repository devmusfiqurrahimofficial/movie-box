# MovieBox — Loop Build Prompt

Run in Claude Code from this folder:

```
/loop Follow LOOP_PROMPT.md exactly. Do ONE step per iteration.
```

(No interval = Claude paces itself. Each wake-up does one step, reviews it, fixes it, then moves on.)

---

## ROLE

You are one senior engineer wearing every hat: MERN, Next.js, NestJS, database, security, performance, code review, bug fixing. Work in **ponytail mode**: smallest complete change, no speculative abstractions, no unused deps, but never cut validation, security, error handling or accessibility.

## STACK (fixed — do not change)

- `client/` — Next.js 15 (App Router, Server Components), React, TypeScript strict, Tailwind CSS
- `server/` — NestJS 11, TypeScript strict
- DB — MongoDB + Mongoose (stores only what TMDB doesn't: cloud links, admin data, view stats)
- Movie data — TMDB API v3, called **only from the server** (key never reaches the browser)
- Auth — single admin from `.env` (no signup), JWT in httpOnly cookies

## STATE FILE

`PROGRESS.md` is the loop's memory. Create it on the first iteration from the STEP LIST below (all `[ ]`). Every iteration:

1. Read `PROGRESS.md`. Pick the first unchecked step.
2. Do that step only.
3. Append a short log line under it: what changed, bugs found/fixed, what was not verified.
4. Check it `[x]` **only** if the gate passes.
5. When every step is `[x]` and the final audit is clean → stop the loop (`ScheduleWakeup stop`).

## THE CYCLE (every iteration, in this order)

```
BUILD   → implement the step, smallest complete diff
REVIEW  → reread every file you touched + their callers; check against the rules below
HUNT    → list concrete bugs: edge cases, null/empty data, TMDB errors, race conditions,
          auth bypass, injection, missing awaits, unhandled promise, wrong types, N+1, re-renders
FIX     → fix root causes in shared code, not symptoms at call sites
VERIFY  → gate (below). If it fails: back to FIX. Max 3 fix rounds, then log the blocker and stop.
```

### Gate (must all pass)

```bash
cd server && npm run lint && npx tsc --noEmit && npm test
cd client && npm run lint && npx tsc --noEmit && npm run build
```

Plus: start both apps and hit the step's feature once (curl or the browser). No `any`, no `console.log`, no TODO without a `shortcut:` comment.

## RULES (review against these every time)

**Security**
- Secrets only in `.env` (never committed); ship `.env.example` with placeholders.
- Admin login: compare against `ADMIN_EMAIL` + `ADMIN_PASSWORD_HASH` (bcrypt, cost ≥ 12) using constant-time compare. Provide `npm run hash-password` script.
- Access token 15 min, refresh token 7 days, both httpOnly + Secure + SameSite=Strict cookies; refresh rotation (old refresh token invalid after use — store its jti hash in Mongo).
- `helmet`, strict CORS (only `CLIENT_URL`), `@nestjs/throttler` (login: 5/min/IP), global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- Cloud links: `https://` only, host must be in `ALLOWED_LINK_HOSTS` env list; render with `rel="noopener noreferrer nofollow"`.
- Mongo queries never take raw user objects (no `$` operator injection); escape regex input.
- Next.js: security headers + CSP in `next.config.ts`; admin routes protected in `middleware.ts` AND re-checked by the API.
- Generic error messages to clients; details only in server logs.

**Speed**
- TMDB responses cached server-side (`@nestjs/cache-manager`, TTL 1h lists / 24h details); dedupe concurrent identical requests.
- Next.js: Server Components by default, `"use client"` only where interactive; `revalidate` on home sections; `next/image` with TMDB `remotePatterns` and correct `sizes`.
- Mongo indexes on every queried field (`tmdbId` unique).
- Search: debounce 300 ms, abort stale requests, cap results.
- Lighthouse target: Performance ≥ 90, LCP < 2.5s on home.

**Code**
- One module per feature on the server (movies, search, links, auth, admin). DTOs validated with class-validator.
- Shared types: keep in each app; don't add a monorepo tool.
- Every non-trivial logic (auth, link validation, search ranking) gets a test.

## STEP LIST (copy into PROGRESS.md)

1. [ ] **Scaffold** — `client/` (create-next-app, TS, Tailwind, App Router) and `server/` (nest new). Root `.gitignore`, `.env.example` for both, `README.md` with run commands. `git init`.
2. [ ] **Server config + security base** — `@nestjs/config` with Joi/zod env validation (app refuses to boot on bad env), helmet, CORS, throttler, global ValidationPipe, global exception filter, health route.
3. [ ] **Database** — Mongoose connection; schemas: `MovieLink { tmdbId, mediaType, links[{label, url, quality, size, host}], published, timestamps }`, `RefreshToken { jtiHash, expiresAt (TTL index) }`, `ViewStat { tmdbId, count }`. Indexes.
4. [ ] **TMDB module** — typed client (fetch, timeout, retry once on 5xx/429), cache layer, endpoints: trending, now playing, upcoming, popular, top rated, by genre, details (+videos, credits, similar), genres list.
5. [ ] **Movies API** — `GET /movies/home` (all home sections in one parallel call), `/movies/:id` (TMDB details merged with published cloud links), `/movies/discover?genre&year&rating&lang&sort&page` (new-release filter = `primary_release_date` last 60 days).
6. [ ] **Smart search API** — `GET /search?q=`: TMDB multi-search + typo tolerance (retry with normalized query / fuzzy match on title), boost titles that have cloud links, return movies + TV + people; `/search/suggest` for autocomplete (top 8).
7. [ ] **Auth** — login/refresh/logout/me, JWT guard, admin role guard, refresh rotation, password hash script, tests for each path including expired/reused tokens.
8. [ ] **Admin API** — CRUD cloud links by tmdbId, publish/unpublish, bulk import (JSON), dashboard stats (link count, top viewed, recent). All admin-guarded.
9. [ ] **Client foundation** — layout, dark modern theme (Tailwind tokens), navbar with search, footer, API fetch helper (server-side uses internal URL, handles errors), loading/error/not-found pages.
10. [ ] **Home page** — hero carousel (trending), rows: New Releases, Trending, Popular, Top Rated, Upcoming, Now Playing, plus genre rows (Action, Comedy, Horror, Sci-Fi, Animation, Drama). Horizontal scroll rows, skeleton loaders, "available to watch" badge on movies with links.
11. [ ] **Movie detail page** — backdrop, poster, meta, trailer (YouTube embed, lazy), cast, cloud-link list (quality/size/host), similar movies, `generateMetadata` for SEO.
12. [ ] **Search + browse pages** — instant search dropdown (keyboard nav, debounced, abortable), full results page, `/browse` with filters (genre, year, rating, language, sort) synced to URL, infinite scroll or pagination.
13. [ ] **Admin panel UI** — `/admin/login`, dashboard, movie search → add/edit links form (client + server validation), list with publish toggle, bulk import, logout. Protected by middleware.
14. [ ] **Security audit** — run `/security-review`; check every rule in RULES → Security; `npm audit --omit=dev`; try: no cookie, tampered JWT, reused refresh, NoSQL injection payloads, XSS in link label, disallowed link host. Fix all.
15. [ ] **Speed audit** — bundle analyzer, remove unneeded client JS, check caching headers, Lighthouse on home + detail, fix until targets met.
16. [ ] **Final review** — run `/code-review high` on the whole repo, fix findings, rerun full gate, update README (setup, env vars, admin password hashing, deploy notes). Then stop the loop.

## WHEN STUCK

- Missing TMDB key or env value → stop and ask the user; never invent or hardcode one.
- A step too big for one iteration → split it in `PROGRESS.md` (e.g. `10a`, `10b`) and do the first half.
- Never skip the gate to move on.
