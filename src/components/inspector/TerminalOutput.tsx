import { Fragment, useMemo } from 'react';

type LineKind = 'prompt' | 'error' | 'warning' | 'notice' | 'rule' | 'footer' | 'header' | 'plain' | 'comment';

interface ParsedLine {
  kind: LineKind;
  prompt?: string;
  rest: string;
}

const PROMPT_RE = /^((?:[\w.-]+@[\w.-]+:[^$#]*[$#] )|(?:\$ )|(?:# )|(?:[\w-]+=[#>] )|(?:[\w-]+-[#>] )|(?:[\w-]+\(\w+\)=[#>] ))(.*)$/;

function parse(text: string): ParsedLine[] {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const m = PROMPT_RE.exec(line);
    if (m) return { kind: 'prompt', prompt: m[1], rest: m[2] ?? '' };
    if (/^\s*(ERROR|FATAL|PANIC|CRITICAL)[:\s]/.test(line) || /\bERROR\b|\bFATAL\b/.test(line.slice(0, 40))) return { kind: 'error', rest: line };
    if (/^\s*(WARNING|WARN)[:\s]/.test(line) || /\bWARN(ING)?\b/.test(line.slice(0, 40))) return { kind: 'warning', rest: line };
    if (/^\s*(NOTICE|INFO|HINT|DETAIL|LOG|CONTEXT|STATEMENT)[:\s]/.test(line) || /\bINFO\b|\bLOG:/.test(line.slice(0, 48))) return { kind: 'notice', rest: line };
    if (/^[-+=\s─┼│]+$/.test(line) && line.trim().length > 2) return { kind: 'rule', rest: line };
    if (/^\(\d+ rows?\)$/.test(line.trim()) || /^(INSERT|UPDATE|DELETE|SELECT|COPY) \d+/.test(line.trim())) return { kind: 'footer', rest: line };
    if (/^\s*--/.test(line)) return { kind: 'comment', rest: line };
    const next = lines[idx + 1];
    if (next && /^-+(\+-+)+-*$/.test(next.trim())) return { kind: 'header', rest: line };
    return { kind: 'plain', rest: line };
  });
}

const KIND_CLASS: Record<LineKind, string> = {
  prompt: 'text-slate-100',
  error: 'text-rose-400',
  warning: 'text-amber-300',
  notice: 'text-cyan-300',
  rule: 'text-slate-600',
  footer: 'text-slate-500 italic',
  header: 'text-sky-300 font-semibold',
  plain: 'text-slate-300',
  comment: 'text-slate-500 italic',
};

export function TerminalOutput({ output, title }: { output: string; title: string }) {
  const lines = useMemo(() => parse(output), [output]);
  return (
    <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#05080f] shadow-inner">
      <header className="flex items-center gap-2 border-b border-slate-800 bg-[#0b1120] px-3 py-2">
        <span className="flex gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
        </span>
        <p className="min-w-0 flex-1 truncate text-center font-mono text-[11px] text-slate-400">{title}</p>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">simulated</span>
      </header>
      <pre data-no-swipe className="max-h-[420px] max-w-full overflow-auto px-3 py-3 font-mono text-[11.5px] leading-[1.55] md:text-[12px]" aria-label="Simulated terminal output">
        {lines.map((l, i) => (
          <Fragment key={i}>
            {l.kind === 'prompt' ? (
              <span>
                <span className="text-emerald-400">{l.prompt}</span>
                <span className="text-slate-100">{l.rest}</span>
              </span>
            ) : (
              <span className={KIND_CLASS[l.kind]}>{l.rest || ' '}</span>
            )}
            {'\n'}
          </Fragment>
        ))}
      </pre>
    </section>
  );
}
