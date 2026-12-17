import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, CircleCheck, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DbaModule } from '../../types/curriculum';
import { PART_META } from '../../data/curriculumIndex';

interface CurriculumSidebarProps {
  modules: DbaModule[];
  activeModuleId: string;
  activeStep: number;
  visited: Record<string, number[]>;
  onSelect: (moduleId: string, stepIndex: number) => void;
  onResetProgress: () => void;
  onClose?: () => void;
}

interface Match {
  module: DbaModule;
  stepIdx: number[];
}

function includes(hay: string, needle: string) {
  return hay.toLowerCase().includes(needle);
}

export function CurriculumSidebar({ modules, activeModuleId, activeStep, visited, onSelect, onResetProgress, onClose }: CurriculumSidebarProps) {
  const [query, setQuery] = useState('');
  const [pg19Only, setPg19Only] = useState(false);
  const q = query.trim().toLowerCase();

  const matches: Match[] = useMemo(() => {
    const out: Match[] = [];
    for (const m of modules) {
      if (!q && !pg19Only) {
        out.push({ module: m, stepIdx: [] });
        continue;
      }
      const moduleHit =
        !pg19Only &&
        (includes(m.title, q) || includes(m.subtitle, q) || includes(m.docsReference, q) || m.pg19Highlights.some((h) => includes(h, q)));
      const stepIdx = m.steps
        .map((s, i) => {
          if (pg19Only && !s.isPg19New) return -1;
          if (!q) return i;
          return includes(s.title, q) || includes(s.summary, q) || includes(s.cliCommand.code, q) || s.dbaNotes.keyParameters.some((p) => includes(p.name, q))
            ? i
            : -1;
        })
        .filter((i) => i >= 0);
      if (moduleHit || stepIdx.length) out.push({ module: m, stepIdx });
    }
    return out;
  }, [modules, q, pg19Only]);

  const totalSteps = modules.reduce((n, m) => n + m.steps.length, 0);
  const seenSteps = modules.reduce((n, m) => n + (visited[m.id]?.length ?? 0), 0);
  const pct = Math.round((seenSteps / totalSteps) * 100);

  const parts = (['core-pg19', 'ecosystem'] as const).map((part) => ({ part, items: matches.filter((x) => x.module.part === part) }));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2.5 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden />
          <h2 className="flex-1 text-sm font-bold text-slate-900 dark:text-white">All Topics</h2>
          {onClose && (
            <button type="button" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close curriculum">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div>
          <div className="mb-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {seenSteps} / {totalSteps} steps completed
            </span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{pct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <label htmlFor="curriculum-search" className="relative block">
          <span className="sr-only">Search modules, steps, commands and parameters</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            id="curriculum-search"
            name="curriculum-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search topics, commands, settings…"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPg19Only((v) => !v)}
            aria-pressed={pg19Only}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              pg19Only
                ? 'border-emerald-400 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="h-3 w-3" aria-hidden />
            Only New in PG 19
          </button>
          {(q || pg19Only) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPg19Only(false);
              }}
              className="text-[11px] font-medium text-cyan-600 hover:underline dark:text-cyan-400"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {matches.length === 0 && <p className="p-4 text-center text-sm text-slate-500">No modules match “{query}”.</p>}
        {parts.map(({ part, items }) =>
          items.length ? (
            <section key={part} className="mb-3">
              <h3 className="px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">{PART_META[part].label}</h3>
              <ul className="space-y-1">
                {items.map(({ module: m, stepIdx }) => {
                  const active = m.id === activeModuleId;
                  const seen = visited[m.id]?.length ?? 0;
                  const done = seen >= m.steps.length;
                  const showSteps = q || pg19Only ? stepIdx : active ? m.steps.map((_, i) => i) : [];
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(m.id, (q || pg19Only) && stepIdx.length ? stepIdx[0]! : active ? activeStep : 0)}
                        className={`flex min-h-[44px] w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors ${
                          active ? 'bg-cyan-500/10 ring-1 ring-cyan-500/40' : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span
                          className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                            done ? 'bg-emerald-500 text-emerald-950' : active ? 'bg-cyan-500 text-cyan-950' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {done ? <CircleCheck className="h-4 w-4" aria-label="completed" /> : String(m.number).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-[13px] font-semibold leading-snug ${active ? 'text-cyan-800 dark:text-cyan-200' : 'text-slate-800 dark:text-slate-200'}`}>{m.title}</span>
                          <span className="mt-1 flex items-center gap-2">
                            <span className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <span className="block h-full rounded-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${(seen / m.steps.length) * 100}%` }} />
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {seen}/{m.steps.length}
                            </span>
                          </span>
                        </span>
                      </button>
                      <AnimatePresence initial={false}>
                        {showSteps.length > 0 && (
                          <motion.ol
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="mb-1 ml-9 mt-1 space-y-0.5 overflow-hidden border-l border-slate-200 pl-2 dark:border-slate-800"
                          >
                            {showSteps.map((i) => {
                              const s = m.steps[i]!;
                              const current = active && i === activeStep;
                              return (
                                <li key={i}>
                                  <button
                                    type="button"
                                    onClick={() => onSelect(m.id, i)}
                                    className={`flex min-h-[40px] w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[12px] leading-snug ${
                                      current ? 'bg-cyan-500/15 font-semibold text-cyan-800 dark:text-cyan-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
                                    }`}
                                  >
                                    <span className="font-mono text-[10px] text-slate-400">{s.stepNumber}</span>
                                    <span className="min-w-0 flex-1">{s.title}</span>
                                    {s.isPg19New && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" title="PG 19 NEW" />}
                                    {visited[m.id]?.includes(i) && !current && <CircleCheck className="h-3 w-3 shrink-0 text-emerald-500" aria-label="visited" />}
                                  </button>
                                </li>
                              );
                            })}
                          </motion.ol>
                        )}
                      </AnimatePresence>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null,
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-slate-200 p-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Reset all module progress?')) onResetProgress();
          }}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>Reset</span>
        </button>
        <a
          href="https://www.linkedin.com/in/ptganesh/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0A66C2] px-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#004182]"
          aria-label="Follow Ganesh on LinkedIn"
          title="Follow on LinkedIn (opens profile directly)"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true">
            <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
          </svg>
          <span>Follow</span>
        </a>
      </div>
    </div>
  );
}
