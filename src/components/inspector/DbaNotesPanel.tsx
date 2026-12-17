import { Lightbulb, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import type { DbaNotes } from '../../types/curriculum';

export function DbaNotesPanel({ notes }: { notes: DbaNotes }) {
  return (
    <section className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <article className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
          <h4 className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            <Lightbulb className="h-4 w-4" aria-hidden /> Production tip
          </h4>
          <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">{notes.productionTip}</p>
        </article>
        <article className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <h4 className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            <TriangleAlert className="h-4 w-4" aria-hidden /> Pitfall
          </h4>
          <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">{notes.pitfallWarning}</p>
        </article>
      </div>
      <article className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Key parameters
        </h4>
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {notes.keyParameters.map((p) => (
            <li key={p.name} className="py-2 first:pt-0 last:pb-0">
              <p className="break-all font-mono text-[12.5px] font-semibold text-slate-900 dark:text-slate-100">{p.name}</p>
              <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                  <span>default:</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{p.defaultVal}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400">
                  <span>recommended:</span>
                  <span className="font-mono font-semibold">{p.recommendedVal}</span>
                </span>
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">{p.description}</p>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}
