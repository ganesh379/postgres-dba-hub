import { Check, Copy, Cpu, Download, HardDrive, MemoryStick, Sliders, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calculatePg19Sizing, renderSizingConfig } from '../../lib/pgSizing';
import type { SizingInput, StorageKind, WorkloadKind } from '../../lib/pgSizing';

const RAM_PRESETS = [8, 16, 32, 64, 128, 256];
const CPU_PRESETS = [4, 8, 16, 32, 64];

export function PgSizingCalculator() {
  const [input, setInput] = useState<SizingInput>({
    ramGb: 32,
    vcpu: 8,
    storage: 'nvme',
    workload: 'oltp',
    appConnections: 500,
  });
  const [format, setFormat] = useState<'conf' | 'alter'>('conf');
  const [copied, setCopied] = useState(false);

  const result = useMemo(() => calculatePg19Sizing(input), [input]);
  const configText = useMemo(() => renderSizingConfig(result, input, format), [result, input, format]);

  const sbPct = Math.round((result.ramBreakdown.sharedBuffersGb / input.ramGb) * 100);
  const workPct = Math.min(40, Math.round((result.ramBreakdown.workAndMaintenanceGb / input.ramGb) * 100));
  const osPct = Math.max(10, 100 - sbPct - workPct);

  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(configText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = configText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const downloadConfig = () => {
    const blob = new Blob([configText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = format === 'conf' ? `pg19-${input.ramGb}gb-tuning.conf` : `pg19-${input.ramGb}gb-tuning.sql`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const pill = (active: boolean) =>
    `rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
      active
        ? 'bg-cyan-500 text-cyan-950'
        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="space-y-3">
      <article className="rounded-xl border border-cyan-500/40 bg-gradient-to-br from-cyan-500/10 to-emerald-500/5 p-4">
        <div className="mb-1 flex items-center gap-2">
          <Sliders className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden />
          <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            Interactive PostgreSQL 19 Sizing Tool
          </span>
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">RAM, CPU & Connection Config Calculator</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300">
          Pick your server specs below to get ready-to-paste PostgreSQL 19 settings—including <code className="font-mono font-semibold">shared_buffers</code>,{' '}
          <code className="font-mono font-semibold">work_mem</code>, PG 19 <code className="font-mono font-semibold">io_max_workers</code>, and PgBouncer pool size.
        </p>
      </article>

      {/* Inputs Card */}
      <article className="space-y-3.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
        {/* RAM */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="calc-ram" className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
              <MemoryStick className="h-3.5 w-3.5 text-emerald-500" aria-hidden /> Total Server RAM
            </label>
            <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">{input.ramGb} GB</span>
          </div>
          <input
            id="calc-ram"
            type="range"
            min={4}
            max={512}
            step={4}
            value={input.ramGb}
            onChange={(e) => setInput((p) => ({ ...p, ramGb: Number(e.target.value) }))}
            className="w-full accent-cyan-500"
          />
          <div className="mt-1.5 flex flex-wrap gap-1">
            {RAM_PRESETS.map((gb) => (
              <button key={gb} type="button" onClick={() => setInput((p) => ({ ...p, ramGb: gb }))} className={pill(input.ramGb === gb)}>
                {gb} GB
              </button>
            ))}
          </div>
        </div>

        {/* vCPU */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="calc-cpu" className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
              <Cpu className="h-3.5 w-3.5 text-cyan-500" aria-hidden /> CPU Cores (vCPU)
            </label>
            <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">{input.vcpu} cores</span>
          </div>
          <input
            id="calc-cpu"
            type="range"
            min={2}
            max={128}
            step={2}
            value={input.vcpu}
            onChange={(e) => setInput((p) => ({ ...p, vcpu: Number(e.target.value) }))}
            className="w-full accent-cyan-500"
          />
          <div className="mt-1.5 flex flex-wrap gap-1">
            {CPU_PRESETS.map((c) => (
              <button key={c} type="button" onClick={() => setInput((p) => ({ ...p, vcpu: c }))} className={pill(input.vcpu === c)}>
                {c} vCPU
              </button>
            ))}
          </div>
        </div>

        {/* App Connections */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="calc-conn" className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
              <Users className="h-3.5 w-3.5 text-violet-500" aria-hidden /> Expected App Connections
            </label>
            <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">{input.appConnections} clients</span>
          </div>
          <input
            id="calc-conn"
            type="range"
            min={50}
            max={5000}
            step={50}
            value={input.appConnections}
            onChange={(e) => setInput((p) => ({ ...p, appConnections: Number(e.target.value) }))}
            className="w-full accent-cyan-500"
          />
        </div>

        {/* Storage & Workload */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
              <HardDrive className="h-3.5 w-3.5 text-amber-500" aria-hidden /> Disk Type
            </p>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['nvme', 'NVMe / SSD'],
                  ['ebs', 'Cloud EBS'],
                  ['hdd', 'HDD'],
                ] as [StorageKind, string][]
              ).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setInput((p) => ({ ...p, storage: id }))} className={pill(input.storage === id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">Workload Type</p>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['oltp', 'OLTP (Web/API)'],
                  ['mixed', 'Mixed'],
                  ['analytics', 'Analytics / DW'],
                ] as [WorkloadKind, string][]
              ).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setInput((p) => ({ ...p, workload: id }))} className={pill(input.workload === id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </article>

      {/* Live RAM Split Visualizer */}
      <article className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-900 dark:text-white">How Your {input.ramGb} GB RAM Is Used</span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Never give 80%+ to shared_buffers</span>
        </div>
        <div className="flex h-3.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="bg-emerald-500 transition-[width] duration-300" style={{ width: `${sbPct}%` }} title={`shared_buffers: ${result.sharedBuffers}`} />
          <div className="bg-cyan-500 transition-[width] duration-300" style={{ width: `${workPct}%` }} title={`work_mem + maintenance: ~${result.ramBreakdown.workAndMaintenanceGb} GB`} />
          <div className="bg-sky-400/70 transition-[width] duration-300" style={{ width: `${osPct}%` }} title={`OS Page Cache + Linux: ~${result.ramBreakdown.osCacheEstGb} GB`} />
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <strong>shared_buffers:</strong> {result.sharedBuffers} ({sbPct}%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
            <strong>Query &amp; Sort RAM:</strong> ~{result.ramBreakdown.workAndMaintenanceGb} GB
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400/70" />
            <strong>OS File Cache:</strong> ~{result.ramBreakdown.osCacheEstGb} GB
          </span>
        </div>
      </article>

      {/* Key Recommendations Grid */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">PG 19 Async I/O</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
            {result.ioMethod} ({result.ioMinWorkers} → {result.ioMaxWorkers} workers)
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
            effective_io_concurrency = {result.effectiveIoConcurrency} · random_page_cost = {result.randomPageCost}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Connection Pooling</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
            PgBouncer: {result.pgBouncerPoolSize} slots
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
            Serves {input.appConnections} app clients safely (max_connections = {result.pgMaxConnections})
          </p>
        </div>
      </div>

      {/* Ready-to-Paste Generated Config */}
      <article className="overflow-hidden rounded-xl border border-slate-800 bg-[#05080f]">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0b1120] px-3 py-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFormat('conf')}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold ${format === 'conf' ? 'bg-cyan-500 text-cyan-950' : 'text-slate-400 hover:text-white'}`}
            >
              postgresql.conf
            </button>
            <button
              type="button"
              onClick={() => setFormat('alter')}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold ${format === 'alter' ? 'bg-cyan-500 text-cyan-950' : 'text-slate-400 hover:text-white'}`}
            >
              ALTER SYSTEM SQL
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={downloadConfig}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden /> Save
            </button>
            <button
              type="button"
              onClick={copyConfig}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-emerald-950 hover:bg-emerald-400"
            >
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              {copied ? 'Copied!' : 'Copy Config'}
            </button>
          </div>
        </header>
        <pre data-no-swipe className="max-h-[340px] overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-emerald-300">
          <code>{configText}</code>
        </pre>
      </article>
    </div>
  );
}
