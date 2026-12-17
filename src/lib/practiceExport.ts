import type { DbaModule, VisualizerStep } from '../types/curriculum';
import { MODULE_GUIDES } from '../data/moduleGuides';
import { TOPIC_RUNBOOKS } from '../data/topicRunbooks';
import { PACKET_PLAIN_NAMES } from './palette';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Derives a plain-English chronological process flow from the step's diagram edges, packets, and nodes. */
export function buildStepFlowLines(step: VisualizerStep): string[] {
  const nodeLabel = new Map(step.diagram.nodes.map((n) => [n.id, n.label] as const));
  const lines: string[] = [];
  const packetsSorted = [...step.diagram.packets].sort((a, b) => a.delay - b.delay);

  for (const p of packetsSorted) {
    const src = p.from ? nodeLabel.get(p.from) : undefined;
    const dst = p.to ? nodeLabel.get(p.to) : undefined;
    if (src && dst) {
      const kindName = PACKET_PLAIN_NAMES[p.kind] ?? p.kind;
      lines.push(`${src} sends ${kindName} (${p.label}) → to ${dst}`);
    }
  }

  if (lines.length === 0) {
    for (const e of step.diagram.edges) {
      const src = nodeLabel.get(e.from) ?? e.from;
      const dst = nodeLabel.get(e.to) ?? e.to;
      lines.push(`${src} connects → to ${dst}${e.label ? ` (${e.label})` : ''}`);
    }
  }

  return lines;
}

function renderModuleMarkdown(mod: DbaModule): string {
  const guide = MODULE_GUIDES[mod.id];
  const runbook = TOPIC_RUNBOOKS[mod.id];
  const lines: string[] = [];
  lines.push(`# Module ${String(mod.number).padStart(2, '0')}: ${mod.title}`);
  lines.push('');
  lines.push(`> ${mod.subtitle}`);
  lines.push(`> **Reference:** ${mod.docsReference}`);
  if (mod.pg19Highlights.length) {
    lines.push(`> **PostgreSQL 19 Highlights:** ${mod.pg19Highlights.join(' · ')}`);
  }
  lines.push('');

  if (guide) {
    lines.push('## 1. Plain-English Mental Model (Start Here)');
    lines.push(guide.juniorSummary);
    lines.push('');
    lines.push(`**Real-World Analogy:** ${guide.realWorldAnalogy}`);
    lines.push('');
    lines.push('### Key Concepts to Know First');
    for (const pre of guide.prerequisites) {
      lines.push(`- ${pre}`);
    }
    lines.push('');
    lines.push('### Junior → Advanced Learning Path');
    lines.push(`- **Junior:** ${guide.learningPath.junior}`);
    lines.push(`- **Intermediate:** ${guide.learningPath.intermediate}`);
    lines.push(`- **Advanced:** ${guide.learningPath.advanced}`);
    lines.push('');
    lines.push('## 2. Practice Sandbox Setup');
    lines.push('```bash');
    lines.push(guide.practiceSetup);
    lines.push('```');
    lines.push('');
  }

  if (runbook) {
    lines.push(`## ${runbook.kind === 'howto' ? 'Step-by-Step Setup Runbook (Ready to Paste)' : 'What to Enable in Production (Speed & Optimization)'}`);
    lines.push(runbook.summary);
    lines.push('');
    if (runbook.topology.length) {
      lines.push('### Server Topology (Dummy IPs)');
      for (const t of runbook.topology) {
        lines.push(`- **${t.role}** (\`${t.ip}\`): ${t.detail}`);
      }
      lines.push('');
    }
    lines.push(`### ${runbook.prodConfigLabel}`);
    lines.push('```sql');
    lines.push(runbook.prodConfigBlock);
    lines.push('```');
    lines.push('');
    for (const s of runbook.steps) {
      lines.push(`### Runbook Step ${s.step} [${s.where}]: ${s.title}`);
      lines.push(s.why);
      lines.push('```sql');
      lines.push(s.command);
      lines.push('```');
      lines.push('');
    }
  }

  lines.push('## 3. Step-by-Step Process & Commands');
  lines.push('');

  for (const s of mod.steps) {
    lines.push(`### Step ${s.stepNumber}: ${s.title}${s.isPg19New ? ' [PG 19 NEW]' : ''}`);
    lines.push('');
    lines.push(s.summary);
    lines.push('');
    if (s.pg19DeltaNote) {
      lines.push(`**What changed vs. PG 16–18:** ${s.pg19DeltaNote}`);
      lines.push('');
    }
    const flow = buildStepFlowLines(s);
    if (flow.length) {
      lines.push('**Process Flow:**');
      flow.forEach((f, idx) => lines.push(`${idx + 1}. ${f}`));
      lines.push('');
    }
    lines.push('**Components Involved:**');
    for (const n of s.diagram.nodes) {
      lines.push(`- **${n.label}**${n.sublabel ? ` (${n.sublabel})` : ''}: ${n.tooltip}`);
    }
    lines.push('');
    lines.push(`**Command (${s.cliCommand.label}):**`);
    lines.push(`\`\`\`${s.cliCommand.language === 'conf' ? 'ini' : s.cliCommand.language}`);
    lines.push(s.cliCommand.code);
    lines.push('```');
    lines.push('');
    lines.push('**Expected Output:**');
    lines.push('```text');
    lines.push(s.terminalOutput);
    lines.push('```');
    lines.push('');
    lines.push(`- **Production Tip:** ${s.dbaNotes.productionTip}`);
    lines.push(`- **Pitfall Warning:** ${s.dbaNotes.pitfallWarning}`);
    lines.push('');
    if (s.dbaNotes.keyParameters.length) {
      lines.push('| Parameter | Default | Recommended | Description |');
      lines.push('| --- | --- | --- | --- |');
      for (const p of s.dbaNotes.keyParameters) {
        lines.push(`| \`${p.name}\` | \`${p.defaultVal}\` | \`${p.recommendedVal}\` | ${p.description.replace(/\|/g, '\\|')} |`);
      }
      lines.push('');
    }
  }

  if (guide?.commonDoubts.length) {
    lines.push('## 4. Common Doubts Answered (FAQ)');
    lines.push('');
    for (const d of guide.commonDoubts) {
      lines.push(`**Q: ${d.q}**`);
      lines.push('');
      lines.push(d.a);
      if (d.cmd) {
        lines.push('');
        lines.push('```sql');
        lines.push(d.cmd);
        lines.push('```');
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function downloadModuleMarkdown(mod: DbaModule) {
  const md = renderModuleMarkdown(mod);
  triggerDownload(`${mod.slug}-practice-lab.md`, md, 'text/markdown');
}

export function downloadModuleCommands(mod: DbaModule) {
  const guide = MODULE_GUIDES[mod.id];
  const runbook = TOPIC_RUNBOOKS[mod.id];
  const chunks: string[] = [
    `-- ============================================================================`,
    `-- PostgreSQL 19 DBA Visual Academy — Practice Commands`,
    `-- Module ${String(mod.number).padStart(2, '0')}: ${mod.title}`,
    `-- Note: Review each section before running; shell/config snippets are commented.`,
    `-- ============================================================================`,
    '',
  ];
  if (runbook) {
    chunks.push(`-- === ${runbook.headline} ===`);
    chunks.push(`-- [${runbook.prodConfigLabel}]`);
    chunks.push(runbook.prodConfigBlock);
    chunks.push('');
    for (const rs of runbook.steps) {
      chunks.push(`-- Step ${rs.step} [${rs.where}]: ${rs.title}`);
      chunks.push(`-- ${rs.why}`);
      chunks.push(rs.command);
      chunks.push('');
    }
  }
  if (guide?.practiceSetup) {
    chunks.push('-- [Sandbox Setup Reference]');
    for (const line of guide.practiceSetup.split('\n')) chunks.push(`-- ${line}`);
    chunks.push('');
  }
  for (const s of mod.steps) {
    chunks.push(`-- ----------------------------------------------------------------------------`);
    chunks.push(`-- Step ${s.stepNumber}: ${s.title} (${s.cliCommand.language.toUpperCase()})`);
    chunks.push(`-- ${s.cliCommand.label}`);
    chunks.push(`-- ----------------------------------------------------------------------------`);
    if (s.cliCommand.language === 'sql') {
      chunks.push(s.cliCommand.code);
    } else {
      for (const line of s.cliCommand.code.split('\n')) {
        chunks.push(`-- ${line}`);
      }
    }
    chunks.push('');
  }
  triggerDownload(`${mod.slug}-practice-commands.sql`, chunks.join('\n'), 'text/plain');
}

export function downloadFullWorkbook(modules: DbaModule[]) {
  const header = [
    '# PostgreSQL 19 DBA Visual Academy — Complete 12-Module Practice Workbook',
    '',
    'Generated from https://postgrespilot.tech/ — 12 modules, 72 step-by-step DBA labs, internals, and PG 19 reference.',
    '',
    '## Table of Contents',
    ...modules.map((m) => `- Module ${String(m.number).padStart(2, '0')}: ${m.title}`),
    '',
    '---',
    '',
  ].join('\n');
  const body = modules.map(renderModuleMarkdown).join('\n---\n\n');
  triggerDownload('pg19-dba-complete-practice-workbook.md', `${header}${body}`, 'text/markdown');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function downloadPrintableHtml(mod: DbaModule) {
  const guide = MODULE_GUIDES[mod.id];
  const stepsHtml = mod.steps
    .map((s) => {
      const flow = buildStepFlowLines(s);
      return `
      <section class="card">
        <div class="badge-row">
          <span class="step-pill">Step ${s.stepNumber} / ${mod.steps.length}</span>
          ${s.isPg19New ? '<span class="pg19-pill">PG 19 NEW</span>' : ''}
        </div>
        <h3>${escapeHtml(s.title)}</h3>
        <p>${escapeHtml(s.summary)}</p>
        ${s.pg19DeltaNote ? `<div class="delta"><strong>What changed vs. PG 16–18:</strong> ${escapeHtml(s.pg19DeltaNote)}</div>` : ''}
        ${flow.length ? `<div class="flow"><strong>Process Flow:</strong><ol>${flow.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ol></div>` : ''}
        <div class="code-title">${escapeHtml(s.cliCommand.label)} (${escapeHtml(s.cliCommand.language)})</div>
        <pre><code>${escapeHtml(s.cliCommand.code)}</code></pre>
        <div class="code-title">Simulated Output</div>
        <pre class="term"><code>${escapeHtml(s.terminalOutput)}</code></pre>
        <div class="notes">
          <div><strong>Production Tip:</strong> ${escapeHtml(s.dbaNotes.productionTip)}</div>
          <div><strong>Pitfall:</strong> ${escapeHtml(s.dbaNotes.pitfallWarning)}</div>
        </div>
      </section>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Module ${String(mod.number).padStart(2, '0')} Practice Guide — ${escapeHtml(mod.title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; max-width: 900px; margin: 32px auto; padding: 0 20px; line-height: 1.55; }
    h1 { margin-bottom: 4px; font-size: 24px; }
    .sub { color: #475569; margin-top: 0; }
    .print-bar { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: #ecfeff; border: 1px solid #a5f3fc; border-radius: 10px; margin-bottom: 20px; }
    .print-btn { background: #0891b2; color: #fff; border: 0; padding: 8px 14px; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin-bottom: 18px; page-break-inside: avoid; }
    .step-pill { font-size: 11px; font-weight: 700; color: #0e7490; text-transform: uppercase; letter-spacing: .06em; }
    .pg19-pill { font-size: 11px; font-weight: 700; background: #10b981; color: #022c22; padding: 2px 8px; border-radius: 99px; margin-left: 8px; }
    .delta { background: #ecfdf5; border-left: 3px solid #10b981; padding: 8px 12px; margin: 10px 0; font-size: 13px; }
    .flow { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 12px; margin: 10px 0; font-size: 13px; }
    .code-title { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #475569; margin-top: 10px; }
    pre { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; white-space: pre-wrap; }
    pre.term { background: #05080f; }
    .notes { display: grid; gap: 8px; font-size: 13px; background: #f8fafc; padding: 10px; border-radius: 8px; margin-top: 10px; }
    @media print { .print-bar { display: none; } body { margin: 0; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <span>Offline Practice Sheet — print or save as PDF anytime.</span>
    <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <h1>Module ${String(mod.number).padStart(2, '0')}: ${escapeHtml(mod.title)}</h1>
  <p class="sub">${escapeHtml(mod.subtitle)} (${escapeHtml(mod.docsReference)})</p>
  ${
    guide
      ? `<section class="card">
          <h3>Plain-English Mental Model</h3>
          <p>${escapeHtml(guide.juniorSummary)}</p>
          <p><strong>Analogy:</strong> ${escapeHtml(guide.realWorldAnalogy)}</p>
          <div class="code-title">Practice Sandbox Setup</div>
          <pre><code>${escapeHtml(guide.practiceSetup)}</code></pre>
        </section>`
      : ''
  }
  ${stepsHtml}
</body>
</html>`;

  triggerDownload(`${mod.slug}-study-guide.html`, html, 'text/html');
}
