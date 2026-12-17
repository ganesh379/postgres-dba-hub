import { Check, Copy, Flame, Network, Rocket, Settings2, Terminal } from 'lucide-react';
import { useCallback, useState } from 'react';
import { TOPIC_RUNBOOKS } from '../../data/topicRunbooks';
import type { DbaModule } from '../../types/curriculum';

function CopyPill({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  }, [text]);

  return (
    <button
      type="button"
      onClick={onCopy}
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
        copied
          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
      }`}
    >
      {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      {copied ? 'Copied!' : label}
    </button>
  );
}

export function TopicRunbookPanel({ module }: { module: DbaModule }) {
  const runbook = TOPIC_RUNBOOKS[module.id];
  if (!runbook) return null;

  const isHowTo = runbook.kind === 'howto';
  const allStepsScript = runbook.steps.map((s) => `# --- Step ${s.step} [${s.where}]: ${s.title} ---\n${s.command}`).join('\n\n');

  return (
    <div className="space-y-3">
      {/* Header Card */}
      <article className="rounded-xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 to-cyan-500/5 p-4">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            {isHowTo ? <Rocket className="h-3.5 w-3.5" aria-hidden /> : <Flame className="h-3.5 w-3.5" aria-hidden />}
            {isHowTo ? 'Step-by-Step Setup Guide' : 'Best Production Settings (Speed & Safety)'}
          </span>
          <CopyPill text={allStepsScript} label="Copy All Steps" />
        </div>
        <h3 className="text-base font-bold leading-snug text-slate-900 dark:text-white">{runbook.headline}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">{runbook.summary}</p>
        {runbook.topology.length > 0 && (
          <div className="mt-3 rounded-lg border border-slate-200/80 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-[#0d1322]/90">
            <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
              <Network className="h-3.5 w-3.5" aria-hidden /> Example Server Setup (Sample IPs)
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {runbook.topology.map((node) => (
                <div key={`${node.role}-${node.ip}`} className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{node.role}</p>
                    <p className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">{node.detail}</p>
                  </div>
                  <span className="shrink-0 rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                    {node.ip}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </article>

      {/* What to Enable in Production (Best Settings for Speed & Reliability) */}
      <article className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
            <Settings2 className="h-4 w-4" aria-hidden /> Best Settings to Turn On in Production
          </h4>
          <CopyPill text={runbook.prodConfigBlock} label="Copy All Settings" />
        </div>
        <div className="space-y-2">
          {runbook.whatToEnable.map((item) => (
            <div key={item.setting} className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-[#0d1322]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">{item.setting}</p>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Best value: {item.recommended}</p>
                </div>
                <CopyPill text={item.command} />
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">{item.impact}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 overflow-hidden rounded-lg border border-slate-800 bg-[#05080f]">
          <div className="flex items-center justify-between border-b border-slate-800 bg-[#0b1120] px-3 py-1.5 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Terminal className="h-3.5 w-3.5 text-cyan-400" aria-hidden />
              {runbook.prodConfigLabel}
            </span>
          </div>
          <pre data-no-swipe className="overflow-x-auto p-3 font-mono text-[11.5px] leading-relaxed text-emerald-300">
            <code>{runbook.prodConfigBlock}</code>
          </pre>
        </div>
      </article>

      {/* Chronological Ready-to-Paste Steps */}
      <article className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
        <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          {isHowTo ? 'Step-by-Step Instructions (Copy & Run in Order)' : 'How to Apply & Check in Production (Copy & Run in Order)'}
        </h4>
        <ol className="space-y-3">
          {runbook.steps.map((s) => (
            <li key={s.step} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0d1322]">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-cyan-500 font-mono text-xs font-bold text-cyan-950">
                    {s.step}
                  </span>
                  <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-800 dark:text-cyan-300">
                    {s.where}
                  </span>
                </div>
                <CopyPill text={s.command} label="Copy Command" />
              </div>
              <p className="text-[13px] font-bold text-slate-900 dark:text-white">{s.title}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-600 dark:text-slate-400">{s.why}</p>
              <pre data-no-swipe className="mt-2 overflow-x-auto rounded-lg border border-slate-800 bg-[#05080f] p-2.5 font-mono text-[11.5px] leading-relaxed text-slate-100">
                <code>{s.command}</code>
              </pre>
            </li>
          ))}
        </ol>
      </article>
    </div>
  );
}
