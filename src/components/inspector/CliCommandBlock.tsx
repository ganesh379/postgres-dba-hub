import { Check, Copy, SquareTerminal, WrapText } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CliCommand } from '../../types/curriculum';
import { TOKEN_CLASSES, highlight } from '../../lib/highlight';

const LANG_LABEL: Record<CliCommand['language'], string> = {
  sql: 'SQL · psql',
  bash: 'Shell',
  conf: 'Config',
  yaml: 'YAML',
};

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CliCommandBlock({ command }: { command: CliCommand }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [wrap, setWrap] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const tokens = useMemo(() => highlight(command.code, command.language), [command.code, command.language]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onCopy = useCallback(async () => {
    const ok = await copyText(command.code);
    setStatus(ok ? 'copied' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 1600);
  }, [command.code]);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0d1322]">
      <header className="flex items-center gap-1.5 border-b border-slate-200 px-3 py-1.5 dark:border-slate-800">
        <SquareTerminal className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{command.label}</p>
          <p className="text-[10px] uppercase tracking-wider text-slate-500">{LANG_LABEL[command.language]}</p>
        </div>
        <button
          type="button"
          onClick={() => setWrap((w) => !w)}
          aria-pressed={wrap}
          className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
            wrap
              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
              : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
          }`}
          aria-label={wrap ? 'Disable line wrap' : 'Wrap long lines'}
          title={wrap ? 'Disable line wrap' : 'Wrap long lines'}
        >
          <WrapText className="h-3.5 w-3.5" aria-hidden />
          <span className="hidden sm:inline">Wrap</span>
        </button>
        <button
          type="button"
          onClick={onCopy}
          className={`inline-flex min-h-[40px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
            status === 'copied'
              ? 'text-emerald-600 dark:text-emerald-400'
              : status === 'failed'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
          aria-label="Copy command to clipboard"
        >
          {status === 'copied' ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          <span aria-live="polite">{status === 'copied' ? 'Copied!' : status === 'failed' ? 'Copy failed' : 'Copy'}</span>
        </button>
      </header>
      <pre
        data-no-swipe
        className={`max-w-full px-3 py-3 font-mono text-[12px] leading-relaxed md:text-[12.5px] ${
          wrap ? 'whitespace-pre-wrap break-words overflow-x-hidden' : 'overflow-x-auto'
        }`}
      >
        <code>
          {tokens.map((t, i) => (
            <span key={i} className={TOKEN_CLASSES[t.type]}>
              {t.text}
            </span>
          ))}
        </code>
      </pre>
    </section>
  );
}
