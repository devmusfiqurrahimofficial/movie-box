# MovieBox

Movie discovery site: Next.js 15 client, NestJS 11 API, MongoDB, and TMDB data fetched only by the server. The site is free-first: a "Free to watch" home row, a free-only browse filter, and on each movie page the legal services where it streams for free (including with ads), per country, from TMDB with data by JustWatch. Paid options are one link away. Classic films that are public domain or Creative Commons play right on the site from the Internet Archive ("Watch full movies here" row, `/watch` page, a player on the movie page). A single admin can also attach direct links to their own cloud files (Google Drive, MEGA, …); Drive and MEGA file links also play on the page.

```
browser ──► Next.js (client/, :3000) ──/api/* rewrite──► NestJS API (server/, :4000) ──► MongoDB
                │ server-side fetches (x-internal-token)        └──► TMDB API (key never leaves the server)
                └──/_next/image──► image.tmdb.org (resized, WebP, cached on disk)
```

The browser only ever talks to the Next.js origin. Auth cookies stay first-party, and the API never needs to be public.

## Layout

- `client/`: Next.js 15 (App Router, TypeScript, Tailwind v4). `src/middleware.ts` gates `/admin`.
- `server/`: NestJS 11 API with these modules: `tmdb` (cached TMDB client), `movies`, `search`, `auth`, `admin`, `links`.
- `PROGRESS.md`: build log, with what was verified at each step and the known limits.

## Requirements

- Node.js 22.18+ (client unit tests use Node's built-in TypeScript support; developed on Node 26).
- MongoDB 6+ for running the app. Tests need no database: they download a MongoDB binary through `mongodb-memory-server`, about 100 MB on the first run.
- A TMDB v3 API key: https://www.themoviedb.org/settings/api

## Setup

```bash
cd server && npm install && cp .env.example .env
cd ../client && npm install && cp .env.example .env.local
```

Fill in `server/.env`:

```bash
# random secrets: run once per value (JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, INTERNAL_API_TOKEN)
openssl rand -base64 48

# admin password hash: prompts without echo (min 12 chars), prints a bcrypt hash (cost 12)
cd server && npm run hash-password
```

Then copy `INTERNAL_API_TOKEN` into `client/.env.local` as the same value. The API refuses to boot if any value is missing, malformed, or still an `.env.example` placeholder. The error names the bad key but never prints its value.

### Server env (`server/.env`)

| Var | Meaning |
| --- | --- |
| `PORT` | API port (default 4000) |
| `NODE_ENV` | `development` / `production` / `test` |
| `CLIENT_URL` | Public origin of the Next.js site, with no trailing slash. Used for CORS. In production it must be `https://` (only `localhost` may use http), because auth cookies are always `Secure`. |
| `MONGODB_URI` | `mongodb://…` or `mongodb+srv://…` |
| `TMDB_API_KEY` | TMDB v3 key (server only) |
| `WATCH_REGION` | Country for the free row, the free filter and the default on movie pages (2-letter code, default `US`). Viewers can switch on each movie page with `?region=`. TMDB lists no free services for some countries, e.g. Bangladesh. With one of those, the free row stays empty and is hidden. |
| `TRUST_PROXY` | Number of reverse-proxy hops in front of the API, used to find the client IP for rate limits. The default is 1, the Next.js rewrite. Add one per extra proxy in front of Next. |
| `ADMIN_EMAIL` | The single admin's login email |
| `ADMIN_PASSWORD_HASH` | bcrypt hash, cost ≥ 12 (`npm run hash-password`) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | ≥ 32 chars each, must differ |
| `INTERNAL_API_TOKEN` | ≥ 32 chars, shared with the client server. Lets page renders skip the per-IP limit, since they all come from one IP. |
| `ALLOWED_LINK_HOSTS` | Comma-separated hostnames that cloud links may use (exact match, https only) |
| `NEXSTREAM_API_KEY` | NexStream embed API key (server only; domain-locked key from https://api.codespecters.com) |

### Client env (`client/.env.local`)

| Var | Meaning |
| --- | --- |
| `API_INTERNAL_URL` | Where the Next.js server reaches the API (e.g. `http://localhost:4000`). Not exposed to the browser. |
| `SITE_URL` | Public site URL, used for canonical / Open Graph links. If it is `https://`, production builds also send HSTS and `upgrade-insecure-requests`. |
| `INTERNAL_API_TOKEN` | Same value as the server's |
| `NEXT_COMPRESS` | Set to `false` when a reverse proxy or CDN compresses responses (see Deploy) |

## Run

```bash
# dev
cd server && npm run start:dev   # http://localhost:4000
cd client && npm run dev         # http://localhost:3000

# production
cd server && npm run build && NODE_ENV=production node dist/main
cd client && npm run build && npm start
```

The admin panel is at `/admin` (login at `/admin/login`).

## Checks

```bash
cd server && npm run lint && npx tsc --noEmit && npm test     # Jest + in-memory MongoDB
cd client && npm run lint && npx tsc --noEmit && npm test && npm run build
```

Server tests run Jest with `--experimental-vm-modules`, which is already in the npm script. The MongoDB driver loads `os` through a dynamic `import()`, and Jest's VM sandbox rejects that without the flag.

## Deploy notes

- **Keep the API private.** Expose only Next.js. The API should be reachable from the Next.js server alone, for example on a private network or bound to localhost. Browsers reach it through `/api/*`.
- **Use HTTPS.** Auth cookies are `HttpOnly; Secure; SameSite=Strict`. Browsers drop `Secure` cookies on plain-http origins other than `localhost`, and Safari drops them even on `http://localhost`. Use Chrome or Firefox for local admin testing, or serve over https.
- **Client IPs:** put Next.js behind a proxy that sets `X-Forwarded-For`, and set `TRUST_PROXY` on the API to the number of hops. The login limit is 5/min per IP. A global cap of 30 failed logins/min also applies, because IPs can be spoofed. A browser that has logged in before (`mb_device` cookie) can still log in while that cap is full.
- **Compression:** Next.js gzips streamed pages chunk by chunk, which costs about 3.5× more bytes. In tests the home page was 145 KB that way versus 36 KB when compressed as one stream. Behind nginx or a CDN, set `NEXT_COMPRESS=false` and let the proxy compress. Lighthouse (mobile) measured home at performance 96–99 with LCP about 2.1 s that way, against an LCP of 2.7–3.4 s with Next's own gzip.
- **Images** go through the Next.js optimizer (only `image.tmdb.org/t/p/**`, one quality level, 7 widths). Transformed files are cached in `client/.next/cache/images` for 30 days, capped at 1 GB, so keep that directory on persistent disk. The first view of each size costs about 0.1–0.7 s of CPU.
- **Caches are per process:** the TMDB response cache (LRU, 2000 entries) and the failed-login counter live in memory. Running more than one API instance needs Redis (marked `shortcut:` in the code).
- **Attribution:** the footer credits TMDB and the streaming box credits JustWatch, as their terms require. Provider logos link to TMDB's watch page for the title, which hands off to each service.

## Full movies on the site

- **Internet Archive (public domain / Creative Commons).** In the admin panel, open *Bulk import* and press *Import all free movies*. It takes every film in the Archive's curated collections (`feature_films`, which includes the noir / sci-fi / silent sub-collections, plus `prelinger`, `classic_cartoons` and `more_animation`) whose license is a creativecommons.org public domain or CC URL (about 11,700; 9,500 with a year). Community-upload collections are left out on purpose: their license claims are often false, matches each one to TMDB (title within 15%, year ±1), and adds new matches. It runs in the background (about 13 minutes) with a progress bar; one import at a time, safe to repeat (only new films are added). API: `POST /admin/archive/import` (202, optional `limit` 1–20000), `GET /admin/archive/import` for progress. Progress lives in the API process: restarting the API mid-run stops it, so just run it again. Only films released by 1977 are added automatically; uploaders set their own license, and a modern film marked as open is usually piracy. To attach a specific item (or a newer, genuinely open film such as *Sita Sings the Blues*), open the movie's edit page in the admin and use *Full movie (Internet Archive)*. The API re-checks that the item is a video with an open license.
- **Your own Drive or MEGA files.** Links to `drive.google.com/file/d/…` and `mega.nz/file/…#key` play in the on-page player (their official embed players). The file must be shared as "anyone with the link". Only add files you have the rights to share.
- Nothing plays until the viewer presses play (no third-party iframe or cookies before that). The CSP `frame-src` allows only YouTube (nocookie), archive.org, drive.google.com and mega.nz.

## Known limits

- Full movies on the site are classics: the open catalog has no new releases. The license on an Archive item is the uploader's claim; the Archive removes items on takedown requests, and the player then shows the Archive's "item not available" page. Remove the video in the admin when that happens.
- The home row and `/watch` show new imports within 10 minutes (Next data cache).
- Free streaming depends on the country. The home row and browse filter use `WATCH_REGION` only, and the movie-page picker lists only countries where that film is free.
- When a deploy changes the API's response shape, pages may serve the old cached shape for up to 10 minutes (Next.js keeps `.next/cache/fetch-cache` across builds). Rows tolerate this. Delete that folder on deploy for an instant switch.

- Search tolerates typos late in a word ("intersteller" finds Interstellar) but not early ones ("intrstellar"). Fixing that needs a local title index.
- TV entries can be stored and linked, but there is no TV detail page, and admin lists don't resolve TV titles.
- Bulk import validates every item before writing anything, but it doesn't check that movie ids exist on TMDB. A single save does check.
- After logout or a revoked session, an access token stays valid until it expires (15 min max). Tokens are stateless by design.
# movie-box
