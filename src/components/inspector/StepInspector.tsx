import { AnimatePresence, motion } from 'framer-motion';
import { GitCompareArrows } from 'lucide-react';
import type { DbaModule } from '../../types/curriculum';
import { Pg19Badge } from '../common/Pg19Badge';
import { CliCommandBlock } from './CliCommandBlock';
import { DbaNotesPanel } from './DbaNotesPanel';
import { TerminalOutput } from './TerminalOutput';

interface StepInspectorProps {
  module: DbaModule;
  stepIndex: number;
  direction: 1 | -1;
  onSelectStep: (index: number) => void;
}

function terminalTitle(lang: string, moduleNumber: number): string {
  if (lang === 'sql') return 'psql (19.1) — postgres@pg19-primary:5432';
  if (lang === 'conf' || lang === 'yaml') return `dba@pg19-node-1: ~ (module ${moduleNumber})`;
  return 'dba@pg19-node-1: ~ — bash';
}

export function StepInspector({ module, stepIndex, direction, onSelectStep }: StepInspectorProps) {
  const step = module.steps[stepIndex];
  if (!step) return null;
  return (
    <div className="space-y-3">
      {/* step chips */}
      <nav aria-label="Steps in this module" className="flex gap-1.5" data-no-swipe>
        {module.steps.map((s, i) => (
          <button
            key={s.stepNumber}
            type="button"
            onClick={() => onSelectStep(i)}
            aria-current={i === stepIndex ? 'step' : undefined}
            aria-label={`Step ${s.stepNumber}: ${s.title}`}
            className={`relative h-2.5 flex-1 rounded-full transition-colors before:absolute before:-inset-y-4 before:inset-x-0 before:content-[''] ${
              i === stepIndex
                ? 'bg-cyan-500 dark:bg-cyan-400'
                : i < stepIndex
                  ? 'bg-cyan-500/40'
                  : 'bg-slate-300 dark:bg-slate-700'
            } ${s.isPg19New ? 'ring-2 ring-emerald-500/70 ring-offset-1 ring-offset-white dark:ring-offset-[#0B0F19]' : ''}`}
          />
        ))}
      </nav>

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div
          key={`${module.id}-${stepIndex}`}
          custom={direction}
          initial={{ opacity: 0, x: direction * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -24 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="space-y-3"
        >
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-700 dark:text-cyan-400">
                Step {step.stepNumber} / {module.steps.length}
              </span>
              {step.isPg19New && <Pg19Badge />}
            </div>
            <h3 className="text-base font-bold leading-snug text-slate-900 md:text-lg dark:text-white">{step.title}</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">{step.summary}</p>
          </article>

          {step.pg19DeltaNote && (
            <article className="rounded-xl border border-emerald-500/50 bg-gradient-to-br from-emerald-500/10 to-cyan-500/5 p-4">
              <h4 className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <GitCompareArrows className="h-4 w-4" aria-hidden /> What changed vs. PG 16–18
                <Pg19Badge size="xs" />
              </h4>
              <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">{step.pg19DeltaNote}</p>
            </article>
          )}

          <CliCommandBlock command={step.cliCommand} />
          <TerminalOutput output={step.terminalOutput} title={terminalTitle(step.cliCommand.language, module.number)} />
          <DbaNotesPanel notes={step.dbaNotes} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
