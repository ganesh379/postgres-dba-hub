import { motion } from 'framer-motion';
import { ArrowDown, CheckCircle2, Play, RotateCcw, Terminal, Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { DbaModule, VisualizerStep } from '../../types/curriculum';
import { buildStepFlowLines } from '../../lib/practiceExport';

interface ProcessFlowchartViewProps {
  module: DbaModule;
  step: VisualizerStep;
  onCopyCommand?: (code: string) => void;
}

interface FlowNode {
  id: string;
  phase: string;
  title: string;
  detail: string;
  code?: string;
  tone: 'cyan' | 'emerald' | 'amber' | 'violet';
}

const TONE_STYLES: Record<FlowNode['tone'], { border: string; badge: string; dot: string }> = {
  cyan: {
    border: 'border-cyan-500/40 bg-cyan-500/5 dark:bg-cyan-500/10',
    badge: 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-300',
    dot: 'bg-cyan-500',
  },
  emerald: {
    border: 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-500/10',
    badge: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  amber: {
    border: 'border-amber-500/40 bg-amber-500/5 dark:bg-amber-500/10',
    badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  violet: {
    border: 'border-violet-500/40 bg-violet-500/5 dark:bg-violet-500/10',
    badge: 'bg-violet-500/15 text-violet-800 dark:text-violet-300',
    dot: 'bg-violet-500',
  },
};

export function ProcessFlowchartView({ module, step }: ProcessFlowchartViewProps) {
  const [activePhase, setActivePhase] = useState(0);
  const [animating, setAnimating] = useState(true);

  const flowNodes = useMemo<FlowNode[]>(() => {
    const traceLines = buildStepFlowLines(step);
    const firstCmdLine = step.cliCommand.code.split('\n').slice(0, 4).join('\n');
    const firstOutLine = step.terminalOutput.split('\n').slice(0, 5).join('\n');

    const nodes: FlowNode[] = [
      {
        id: 'goal',
        phase: '1 · What Happens & Why',
        title: step.title,
        detail: step.summary,
        tone: 'cyan',
      },
      ...traceLines.map((line, i) => ({
        id: `trace-${i}`,
        phase: `2.${i + 1} · Step-by-Step Flow`,
        title: line,
        detail:
          step.diagram.nodes[i]?.tooltip ??
          `Part of ${module.title}.`,
        tone: (step.isPg19New ? 'emerald' : 'violet') as FlowNode['tone'],
      })),
      {
        id: 'cmd',
        phase: '3 · Command to Copy & Run',
        title: step.cliCommand.label,
        detail: `Run this ${step.cliCommand.language.toUpperCase()} command in your practice session:`,
        code: firstCmdLine + (step.cliCommand.code.split('\n').length > 4 ? '\n-- (see full command on the right panel)' : ''),
        tone: 'emerald',
      },
      {
        id: 'verify',
        phase: '4 · What Good Output Looks Like',
        title: 'Check that it worked',
        detail: 'Confirm your terminal output looks similar to this:',
        code: firstOutLine,
        tone: 'cyan',
      },
      {
        id: 'guardrail',
        phase: '5 · Best Practice & Warning',
        title: 'Production Tip & Common Mistake',
        detail: `${step.dbaNotes.productionTip} Watch out: ${step.dbaNotes.pitfallWarning}`,
        tone: 'amber',
      },
    ];
    return nodes;
  }, [module.title, step]);

  useEffect(() => {
    setActivePhase(0);
    setAnimating(true);
  }, [module.id, step.stepNumber]);

  useEffect(() => {
    if (!animating) return undefined;
    const id = window.setInterval(() => {
      setActivePhase((cur) => {
        if (cur >= flowNodes.length - 1) {
          setAnimating(false);
          return cur;
        }
        return cur + 1;
      });
    }, 1100);
    return () => window.clearInterval(id);
  }, [animating, flowNodes.length]);

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-slate-50/70 p-3 dark:bg-[#0B0F19]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#111827]">
        <div>
          <p className="text-xs font-bold text-slate-900 dark:text-white">Step-by-Step Process Flowchart</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Easy sequence: What Happens → Flow → Command → Output Check → Tips</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActivePhase(0);
              setAnimating(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-cyan-950 hover:bg-cyan-400"
          >
            {animating ? <RotateCcw className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
            {animating ? 'Restart Flow' : 'Replay Flow'}
          </button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-stretch pb-4">
        {flowNodes.map((node, idx) => {
          const st = TONE_STYLES[node.tone];
          const isCurrent = idx === activePhase;
          const isDone = idx < activePhase;
          return (
            <div key={node.id} className="flex flex-col items-center">
              <motion.button
                type="button"
                onClick={() => {
                  setAnimating(false);
                  setActivePhase(idx);
                }}
                initial={{ opacity: 0, y: 10 }}
                animate={{
                  opacity: idx <= activePhase || !animating ? 1 : 0.45,
                  y: 0,
                  scale: isCurrent ? 1.01 : 1,
                }}
                transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.25) }}
                className={`w-full rounded-xl border p-3 text-left transition-shadow ${st.border} ${
                  isCurrent ? 'ring-2 ring-cyan-500/70 shadow-md' : 'hover:shadow-sm'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${st.badge}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot} ${isCurrent ? 'animate-ping' : ''}`} />
                    {node.phase}
                  </span>
                  {isDone && <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden />}
                </div>
                <p className="text-[13px] font-bold text-slate-900 dark:text-white">{node.title}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">{node.detail}</p>
                {node.code && (
                  <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-2 font-mono text-[11px] leading-relaxed text-emerald-300 dark:border-slate-700 dark:bg-[#05080f]">
                    <span className="mb-1 inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
                      <Terminal className="h-3 w-3" aria-hidden /> snippet
                    </span>
                    {'\n'}
                    {node.code}
                  </pre>
                )}
              </motion.button>

              {idx < flowNodes.length - 1 && (
                <div className="relative flex h-6 items-center justify-center">
                  <div className={`h-full w-0.5 transition-colors duration-300 ${isDone || isCurrent ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'}`} />
                  {isCurrent && (
                    <motion.span
                      initial={{ y: -8, opacity: 0 }}
                      animate={{ y: 8, opacity: [0, 1, 0] }}
                      transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute text-cyan-500"
                    >
                      <Zap className="h-3.5 w-3.5" aria-hidden />
                    </motion.span>
                  )}
                  <ArrowDown className={`absolute -bottom-1 h-3 w-3 ${isDone || isCurrent ? 'text-cyan-500' : 'text-slate-400 dark:text-slate-600'}`} aria-hidden />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
