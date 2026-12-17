import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, Boxes, Download, FileCode2, GitCompareArrows, GraduationCap, HelpCircle, ListOrdered, Printer, Rocket, Sliders } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MODULE_GUIDES } from '../../data/moduleGuides';
import { TOPIC_RUNBOOKS } from '../../data/topicRunbooks';
import { buildStepFlowLines, downloadModuleCommands, downloadModuleMarkdown, downloadPrintableHtml } from '../../lib/practiceExport';
import type { DbaModule } from '../../types/curriculum';
import { Pg19Badge } from '../common/Pg19Badge';
import { CliCommandBlock } from './CliCommandBlock';
import { DbaNotesPanel } from './DbaNotesPanel';
import { PgSizingCalculator } from './PgSizingCalculator';
import { TerminalOutput } from './TerminalOutput';
import { TopicRunbookPanel } from './TopicRunbookPanel';

export type FocusLevel = 'all' | 'runbook' | 'calculator' | 'junior' | 'hands-on' | 'advanced';

interface StepInspectorProps {
  module: DbaModule;
  stepIndex: number;
  direction: 1 | -1;
  onSelectStep: (index: number) => void;
  /** Optional controlled tab state (for URL deep-linking). */
  level?: FocusLevel;
  onLevelChange?: (level: FocusLevel) => void;
}

function terminalTitle(lang: string, moduleNumber: number): string {
  if (lang === 'sql') return 'psql (19.1) — postgres@pg19-primary:5432';
  if (lang === 'conf' || lang === 'yaml') return `dba@pg19-node-1: ~ (module ${moduleNumber})`;
  return 'dba@pg19-node-1: ~ — bash';
}

export function StepInspector({ module, stepIndex, direction, onSelectStep, level: controlledLevel, onLevelChange }: StepInspectorProps) {
  const [internalLevel, setInternalLevel] = useState<FocusLevel>('all');
  const level = controlledLevel ?? internalLevel;
  const setLevel = (next: FocusLevel) => {
    if (onLevelChange) onLevelChange(next);
    else setInternalLevel(next);
  };
  const step = module.steps[stepIndex];
  const guide = MODULE_GUIDES[module.id];
  const runbook = TOPIC_RUNBOOKS[module.id];
  const flowLines = useMemo(() => (step ? buildStepFlowLines(step) : []), [step]);

  if (!step) return null;

  const showJunior = level === 'all' || level === 'junior';
  const showHandsOn = level === 'all' || level === 'hands-on';
  const showAdvanced = level === 'all' || level === 'advanced';

  const levelBtn = (id: FocusLevel, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setLevel(id)}
      aria-pressed={level === id}
      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
        level === id
          ? 'bg-cyan-500 text-cyan-950'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
      }`}
    >
      {label}
    </button>
  );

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

      {/* Level Switcher + Practice Downloads bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter detail level">
          {levelBtn('all', 'Complete Guide')}
          {levelBtn('runbook', runbook?.kind === 'howto' ? 'Ready-to-Paste Setup' : 'Production Settings')}
          <button
            type="button"
            onClick={() => setLevel('calculator')}
            aria-pressed={level === 'calculator'}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              level === 'calculator'
                ? 'bg-cyan-500 text-cyan-950'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <Sliders className="h-3 w-3" aria-hidden />
            RAM Calculator
          </button>
          {levelBtn('junior', 'Beginner Basics')}
          {levelBtn('hands-on', 'Steps & Commands')}
          {levelBtn('advanced', 'Tips & Q&A')}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => downloadModuleMarkdown(module)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            title="Download full Markdown study guide for this topic"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            Study Guide (.md)
          </button>
          <button
            type="button"
            onClick={() => downloadModuleCommands(module)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Download ready-to-run SQL & shell script"
          >
            <FileCode2 className="h-3.5 w-3.5" aria-hidden />
            SQL Script
          </button>
          <button
            type="button"
            onClick={() => downloadPrintableHtml(module)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Download printable study guide (open in browser and Print -> Save as PDF)"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden />
            Printable PDF
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        {level === 'runbook' ? (
          <motion.div
            key={`${module.id}-runbook`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <TopicRunbookPanel module={module} />
          </motion.div>
        ) : level === 'calculator' ? (
          <motion.div
            key="pg-calculator"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <PgSizingCalculator />
          </motion.div>
        ) : (
        <motion.div
          key={`${module.id}-${stepIndex}`}
          custom={direction}
          initial={{ opacity: 0, x: direction * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -24 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="space-y-3"
        >
          {/* Core Step Explanation */}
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

          {/* Direct jump to Ready-to-Paste Runbook / Prod Settings */}
          {level === 'all' && runbook && (
            <button
              type="button"
              onClick={() => setLevel('runbook')}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3 text-left transition-colors hover:bg-emerald-500/10 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/15"
            >
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  <Rocket className="h-3.5 w-3.5" aria-hidden />
                  {runbook.kind === 'howto' ? 'Full Step-by-Step Setup (Ready to Copy & Paste)' : 'Best Settings to Turn On in Production (Speed & Safety)'}
                </p>
                <p className="mt-0.5 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{runbook.headline}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-emerald-950">
                Open <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </span>
            </button>
          )}

          {/* Junior Mental Model + Component Glossary */}
          {showJunior && guide && (
            <article className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 dark:bg-sky-500/10">
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                <GraduationCap className="h-4 w-4" aria-hidden /> Simple Explanation (Start Here)
              </h4>
              <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">{guide.juniorSummary}</p>
              <p className="mt-2 rounded-lg bg-white/80 px-3 py-2 text-[12.5px] leading-relaxed text-slate-700 dark:bg-[#0d1322]/80 dark:text-slate-300">
                <span className="font-semibold text-sky-700 dark:text-sky-300">Analogy: </span>
                {guide.realWorldAnalogy}
              </p>
              <details className="mt-2.5">
                <summary className="cursor-pointer text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
                  Learning roadmap (Junior → Senior) & prerequisites
                </summary>
                <div className="mt-2 space-y-1.5 text-[12.5px] text-slate-700 dark:text-slate-300">
                  <ul className="list-disc space-y-1 pl-4">
                    {guide.prerequisites.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                  <div className="grid gap-1.5 pt-1 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0d1322]">
                      <p className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Junior</p>
                      <p className="mt-0.5 text-[11.5px]">{guide.learningPath.junior}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0d1322]">
                      <p className="text-[10px] font-bold uppercase text-cyan-600 dark:text-cyan-400">Intermediate</p>
                      <p className="mt-0.5 text-[11.5px]">{guide.learningPath.intermediate}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0d1322]">
                      <p className="text-[10px] font-bold uppercase text-violet-600 dark:text-violet-400">Advanced</p>
                      <p className="mt-0.5 text-[11.5px]">{guide.learningPath.advanced}</p>
                    </div>
                  </div>
                </div>
              </details>
            </article>
          )}

          {showJunior && step.diagram.nodes.length > 0 && (
            <article className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                <Boxes className="h-4 w-4 text-cyan-500" aria-hidden /> What Each Box in the Diagram Means
              </h4>
              <dl className="grid gap-2 sm:grid-cols-2">
                {step.diagram.nodes.map((n) => (
                  <div key={n.id} className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-[#0d1322]">
                    <dt className="flex items-center justify-between gap-1 text-xs font-bold text-slate-900 dark:text-white">
                      <span>{n.label}</span>
                      {n.isPg19 && <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">PG 19</span>}
                    </dt>
                    <dd className="mt-0.5 text-[11.5px] leading-snug text-slate-600 dark:text-slate-400">{n.tooltip}</dd>
                  </div>
                ))}
              </dl>
            </article>
          )}

          {/* Step-by-Step Internal Process Sequence */}
          {showHandsOn && flowLines.length > 0 && (
            <article className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                <ListOrdered className="h-4 w-4" aria-hidden /> How It Works (Step by Step)
              </h4>
              <ol className="space-y-1.5">
                {flowLines.map((line, i) => (
                  <li key={i} className="flex items-start gap-2 text-[12.5px] text-slate-700 dark:text-slate-300">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                      {i + 1}
                    </span>
                    <span className="leading-snug">{line}</span>
                  </li>
                ))}
              </ol>
            </article>
          )}

          {showHandsOn && (
            <>
              <CliCommandBlock command={step.cliCommand} />
              <TerminalOutput output={step.terminalOutput} title={terminalTitle(step.cliCommand.language, module.number)} />
            </>
          )}

          {showHandsOn && guide?.practiceSetup && (
            <details className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
              <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                <BookOpen className="h-4 w-4" aria-hidden /> Local Practice Sandbox Setup (Click to expand)
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-[#05080f] p-2.5 font-mono text-[11.5px] text-emerald-300">
                <code>{guide.practiceSetup}</code>
              </pre>
            </details>
          )}

          {showAdvanced && step.pg19DeltaNote && (
            <article className="rounded-xl border border-emerald-500/50 bg-gradient-to-br from-emerald-500/10 to-cyan-500/5 p-4">
              <h4 className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <GitCompareArrows className="h-4 w-4" aria-hidden /> What&apos;s New in PostgreSQL 19 (vs. PG 16–18)
                <Pg19Badge size="xs" />
              </h4>
              <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">{step.pg19DeltaNote}</p>
            </article>
          )}

          {showAdvanced && <DbaNotesPanel notes={step.dbaNotes} />}

          {/* Common Doubts Answered (FAQ) */}
          {showAdvanced && guide?.commonDoubts.length ? (
            <article className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
              <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-400">
                <HelpCircle className="h-4 w-4" aria-hidden /> Common Questions & Answers
              </h4>
              <div className="space-y-3">
                {guide.commonDoubts.map((d) => (
                  <div key={d.q} className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0d1322]">
                    <p className="text-[12.5px] font-bold text-slate-900 dark:text-white">Q: {d.q}</p>
                    <p className="mt-1 text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">{d.a}</p>
                    {d.cmd && (
                      <pre className="mt-2 overflow-x-auto rounded-md bg-[#05080f] p-2 font-mono text-[11px] text-cyan-300">
                        <code>{d.cmd}</code>
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ) : null}
        </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
