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
