# Postgres DBA Hub — PostgreSQL 19 DBA Visual Academy

Interactive, animated PostgreSQL 19 DBA training as a static SPA (React 19 + TypeScript + Vite + Tailwind CSS v4 + Framer Motion + Lucide).

- **12 modules · 72 animated steps** — Part I: PG 19 internals (memory & async I/O, MVCC & `REPACK`, WAL & online checksums, planner & `pg_plan_advice`, locking, replication & `WAIT FOR LSN`, partitioning & FDW, security & `pg_upgrade`). Part II: PgBouncer/Pgpool-II, Patroni + etcd + HAProxy, pgBackRest/WAL-G, observability/CDC/pgvector.
- Each step: animated 800×450 SVG diagram, explanation, copyable SQL/CLI, simulated terminal output, DBA notes and a parameter table. PG 19 features carry a `PG 19 NEW` badge and a "what changed vs. PG 16–18" note.
- Mobile: sticky 42dvh stage, scrollable inspector, bottom nav, swipe. Desktop: collapsible sidebar + 55/45 stage/walkthrough. Keys: ← → steps, Space auto-play.

```bash
npm install
npm run dev        # http://localhost:5173
npx tsc --noEmit && npm run build
```

Terminal output is simulated for teaching. PostgreSQL 19 syntax and defaults should be checked against the official release documentation before production use.

## Deploy (Firebase Hosting)

`.github/workflows/firebase-hosting.yml` builds and deploys `dist/` to Firebase Hosting on every push to `main` (or manually via *Run workflow*). It needs, in the GitHub repo settings → *Secrets and variables → Actions*:

- **Variable** `FIREBASE_PROJECT_ID` — optional; defaults to `postgrespilot`.
- **Secret** `FIREBASE_SERVICE_ACCOUNT` (deploy job is skipped until this is set) — JSON key of a service account with the *Firebase Hosting Admin* and *API Keys Viewer* roles.

Manual deploy from a machine with the Firebase CLI: `npm run build && npx firebase-tools deploy --only hosting --project <project-id>`.

### Custom domain

Production is served at **https://postgrespilot.tech** (connected in Firebase console → Hosting → *Add custom domain*; `www` redirects to the apex). DNS records live at the domain registrar.

## Brand & SEO assets

- Sources: `public/favicon.svg` (master mark), `public/logo.svg` (wordmark lockup), `brand/mark-fullbleed.svg` (opaque/maskable variant), `brand/og-image.html` (1200×630 social card).
- Regenerate the rasters (`favicon.ico`, `apple-touch-icon.png`, `icon-192/512.png`, `icon-maskable-512.png`, `og-image.png`) after editing a source: `node brand/generate.mjs` (uses local Chrome/Edge headless; set `CHROME_PATH` if not auto-detected). The in-app header mark lives in `src/components/common/BrandMark.tsx` — keep it in sync with `favicon.svg`.
- Crawlers: `public/robots.txt`, `public/sitemap.xml` (root URL only — hash deep links are not separate pages), `public/llms.txt`, `public/site.webmanifest`. Meta, Open Graph, Twitter card and JSON-LD (`WebSite`, `Organization`, `Course`) are in `index.html`.
- After deploying, refresh link-preview caches with the LinkedIn Post Inspector and Facebook Sharing Debugger, and submit the sitemap in Google Search Console / Bing Webmaster Tools.
