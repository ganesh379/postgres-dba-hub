# PostgreSQL 19 DBA Visual Academy — Project Rules

These rules are **non-negotiable**. Every change must keep them true.

## Stack
- React 19 + TypeScript (strict) + Vite + Tailwind CSS (v4, `@tailwindcss/vite`) + Framer Motion + Lucide React.
- Static SPA. Zero backend. All curriculum data lives in `src/data/modules/mod01.ts` … `mod12.ts`
  and is exported from `src/data/curriculumIndex.ts`.
- Verification gate before any hand-off: `npx tsc --noEmit && npm run build` must exit with code `0`.
- No placeholder modules or stub steps. Every module has exactly **6** fully authored steps.

## Mobile-first layout (`< 768px`)
- The top `42dvh` is a sticky, non-scrolling interactive SVG canvas:
  `viewBox="0 0 800 450"`, `preserveAspectRatio="xMidYMid meet"`.
- Zero horizontal overflow on a `375px` viewport (`overflow-x: hidden`, `min-w-0`, wrap long code with
  horizontal scroll **inside** code blocks only).
- The bottom `58dvh` is a scrollable inspector card deck: step explanation, copyable `psql`/CLI command,
  simulated terminal output, DBA tuning notes (production tip, pitfall, key parameter table).
- A fixed bottom navigation bar (`h-14`) with `>= 44px` tap targets: `[Prev]`, `[Step X / 6]`,
  `[Auto-Play]`, `[Next]`.
- Horizontal touch-swipe step navigation via `onTouchStart` / `onTouchEnd`.

## Desktop layout (`>= 768px`)
- Collapsible left curriculum sidebar (`280px`) + `55%` interactive SVG stage +
  `45%` synchronized step walkthrough & terminal panel.

## Interaction contract
- `useStepController` owns the active step: 4.5 s auto-play loop, `ArrowLeft` / `ArrowRight`,
  `Space` toggles play/pause, swipe gestures. Keyboard shortcuts are ignored while typing in inputs.
- Module progress (visited steps + last position) persists in `localStorage`.

## Theme & PG 19 badges
- Dark mode by default: `#0B0F19` canvas, `#111827` elevated cards.
  Semantic node colors: emerald (healthy/primary), cyan (active/standby), amber (dirty/warning),
  rose (locked/failed), violet (shadow objects). A light-mode toggle is always available.
- Every PostgreSQL 19 feature shows an emerald **`PG 19 NEW`** badge and a `pg19DeltaNote`
  explaining the operational change compared to PG 16–18.
- The "Highlight PG 19 Changes" toggle dims non-PG 19 nodes/edges and glows PG 19 ones.

## Authoring rules for curriculum data
- Types live in `src/types/curriculum.ts`; never loosen them with `any`.
- Build diagrams with helpers from `src/data/builders.ts` (`pickNodes`, `edge`, `packet`, `callout`, `diagram`).
  Packets are authored by node id and resolved to `(x1, y1) → (x2, y2)` coordinates at build time.
- Keep node centres inside `x ∈ [70, 730]`, `y ∈ [40, 410]` so nothing clips on the 800×450 canvas.
- Reuse node ids across the steps of a module so Framer Motion animates state/position changes.
- SQL / CLI must be realistic PostgreSQL 19 syntax; terminal output must look like real `psql` / shell output.
