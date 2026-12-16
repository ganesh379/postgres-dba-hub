import { AnimatePresence, motion } from 'framer-motion';
import { MousePointerClick, Sparkles } from 'lucide-react';
import { memo, useEffect, useId, useMemo, useState } from 'react';
import type { AnimatedPacket, StepDiagram, SvgCallout, SvgNode } from '../../types/curriculum';
import {
  CALLOUT_COLORS,
  CELL_COLORS,
  EDGE_COLORS,
  PACKET_COLORS,
  STAGE_THEMES,
  STATE_COLORS,
  STATE_LABELS,
  wrapText,
} from '../../lib/palette';
import type { StageTheme, ThemeMode } from '../../lib/palette';

const VB_W = 800;
const VB_H = 450;

export interface AnimatedSvgStageProps {
  diagram: StepDiagram;
  /** Unique per module+step; restarts packet flights and closes tooltips. */
  stepKey: string;
  theme: ThemeMode;
  highlightPg19: boolean;
  onToggleHighlight: () => void;
  stepHasPg19: boolean;
}

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Point where the segment centre→target leaves the node's bounding box (plus padding). */
function clipToNode(n: SvgNode, tx: number, ty: number, pad = 5): { x: number; y: number } {
  const dx = tx - n.x;
  const dy = ty - n.y;
  if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
  const sx = dx === 0 ? Infinity : (n.w / 2 + pad) / Math.abs(dx);
  const sy = dy === 0 ? Infinity : (n.h / 2 + pad) / Math.abs(dy);
  const s = Math.min(sx, sy);
  return { x: n.x + dx * s, y: n.y + dy * s };
}

interface EdgeGeometry {
  d: string;
  labelX: number;
  labelY: number;
}

function edgeGeometry(a: SvgNode, b: SvgNode, curved: boolean): EdgeGeometry {
  const p1 = clipToNode(a, b.x, b.y);
  const p2 = clipToNode(b, a.x, a.y);
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  let cx = mx;
  let cy = my;
  if (curved) {
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
    const off = 26;
    cx = mx + (-(p2.y - p1.y) / len) * off;
    cy = my + ((p2.x - p1.x) / len) * off;
  }
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    d: `M ${r(p1.x)} ${r(p1.y)} Q ${r(cx)} ${r(cy)} ${r(p2.x)} ${r(p2.y)}`,
    labelX: 0.25 * p1.x + 0.5 * cx + 0.25 * p2.x,
    labelY: 0.25 * p1.y + 0.5 * cy + 0.25 * p2.y,
  };
}

function NodeShape({ node, fill, stroke, dashed, strokeWidth }: { node: SvgNode; fill: string; stroke: string; dashed: boolean; strokeWidth: number }) {
  const { w, h } = node;
  const common = {
    initial: false as const,
    animate: { fill, stroke },
    transition: { duration: 0.6 },
    strokeWidth,
    strokeDasharray: dashed ? '6 4' : undefined,
  };
  switch (node.kind) {
    case 'storage': {
      const e = 8;
      const d = `M ${-w / 2} ${-h / 2 + e} A ${w / 2} ${e} 0 0 0 ${w / 2} ${-h / 2 + e} V ${h / 2 - e} A ${w / 2} ${e} 0 0 1 ${-w / 2} ${h / 2 - e} Z`;
      return (
        <>
          <motion.path d={d} {...common} />
          <motion.ellipse cx={0} cy={-h / 2 + e} rx={w / 2} ry={e} {...common} />
        </>
      );
    }
    case 'page': {
      const f = 12;
      const d = `M ${-w / 2} ${-h / 2} H ${w / 2 - f} L ${w / 2} ${-h / 2 + f} V ${h / 2} H ${-w / 2} Z`;
      return <motion.path d={d} {...common} />;
    }
    case 'client':
      return <motion.rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} {...common} />;
    case 'external':
      return <motion.rect x={-w / 2} y={-h / 2} width={w} height={h} rx={14} {...common} strokeDasharray="3 3" />;
    case 'memory':
      return <motion.rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} {...common} />;
    case 'config':
      return <motion.rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} {...common} />;
    case 'process':
    default:
      return <motion.rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} {...common} />;
  }
}

interface NodeViewProps {
  node: SvgNode;
  theme: StageTheme;
  dimmed: boolean;
  glow: boolean;
  selected: boolean;
  glowFilter: string;
  onSelect: (id: string) => void;
}

const NodeView = memo(function NodeView({ node, theme, dimmed, glow, selected, glowFilter, onSelect }: NodeViewProps) {
  const color = STATE_COLORS[node.state];
  const { w, h } = node;
  const pulsing = node.state === 'active' || node.state === 'failed' || node.state === 'locked' || node.state === 'primary';
  const stateText = STATE_LABELS[node.state];
  const pillW = stateText.length * 5.6 + 12;
  const hasCells = Boolean(node.cells && node.cells.length);
  const labelY = hasCells ? -h / 2 + 18 : node.sublabel ? -3 : 4;

  const cellsLayout = useMemo(() => {
    const list = node.cells ?? [];
    if (!list.length) return [];
    const perRow = Math.min(list.length, 12);
    const rows = Math.ceil(list.length / perRow);
    const gap = 3;
    const size = Math.min(11, (w - 16 - (perRow - 1) * gap) / perRow);
    const rowW = perRow * size + (perRow - 1) * gap;
    const startY = h / 2 - 7 - rows * (size + gap) + gap;
    return list.map((c, i) => ({
      c,
      x: -rowW / 2 + (i % perRow) * (size + gap),
      y: startY + Math.floor(i / perRow) * (size + gap),
      size,
    }));
  }, [node.cells, w, h]);

  return (
    <motion.g
      initial={{ x: node.x, y: node.y, opacity: 0, scale: 0.7 }}
      animate={{ x: node.x, y: node.y, opacity: dimmed ? 0.22 : 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.7 }}
      transition={{ type: 'spring', stiffness: 140, damping: 20 }}
      style={{ cursor: 'pointer' }}
      role="button"
      tabIndex={0}
      aria-label={`${node.label}: ${stateText}. ${node.tooltip}`}
      onClick={(ev) => {
        ev.stopPropagation();
        onSelect(node.id);
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          ev.stopPropagation();
          onSelect(node.id);
        }
      }}
    >
      {pulsing && !dimmed && (
        <motion.rect
          x={-w / 2 - 3}
          y={-h / 2 - 3}
          width={w + 6}
          height={h + 6}
          rx={12}
          fill="none"
          stroke={color}
          strokeWidth={2}
          initial={{ opacity: 0.5, scale: 1 }}
          animate={{ opacity: [0.55, 0], scale: [1, 1.1] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
        />
      )}
      {/* opaque base so overlapping edges never show through */}
      <g filter={glow ? glowFilter : undefined}>
        <NodeShape node={node} fill={theme.node} stroke={theme.border} dashed={false} strokeWidth={1} />
      </g>
      <NodeShape
        node={node}
        fill={hexToRgba(color, node.state === 'idle' ? 0.08 : 0.16)}
        stroke={selected ? '#ffffff' : color}
        dashed={node.state === 'shadow'}
        strokeWidth={selected ? 2.6 : 1.8}
      />
      <text
        x={0}
        y={labelY}
        textAnchor="middle"
        style={{ fill: theme.text, fontSize: 12.5, fontWeight: 600, fontFamily: 'Inter, ui-sans-serif, system-ui' }}
      >
        {node.label}
      </text>
      {node.sublabel && (
        <text
          x={0}
          y={labelY + 14}
          textAnchor="middle"
          style={{ fill: theme.subtext, fontSize: 9.5, fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
        >
          {node.sublabel}
        </text>
      )}
      {cellsLayout.map((cell, i) => (
        <motion.rect
          key={i}
          x={cell.x}
          y={cell.y}
          width={cell.size}
          height={cell.size}
          rx={2}
          initial={false}
          animate={{ fill: cell.c === 'empty' ? hexToRgba('#64748b', 0.12) : CELL_COLORS[cell.c] }}
          transition={{ duration: 0.5, delay: i * 0.02 }}
          stroke={hexToRgba('#94a3b8', 0.35)}
          strokeWidth={0.6}
        />
      ))}
      {/* state pill */}
      <g transform={`translate(${w / 2 - pillW / 2 - 6}, ${-h / 2})`}>
        <motion.rect
          x={-pillW / 2}
          y={-7}
          width={pillW}
          height={14}
          rx={7}
          initial={false}
          animate={{ fill: color }}
          transition={{ duration: 0.5 }}
        />
        <text x={0} y={3.2} textAnchor="middle" style={{ fill: '#0B0F19', fontSize: 8, fontWeight: 800, letterSpacing: 0.6 }}>
          {stateText}
        </text>
      </g>
      {node.isPg19 && (
        <g transform={`translate(${-w / 2 + 22}, ${-h / 2})`}>
          <rect x={-18} y={-7} width={36} height={14} rx={7} fill="#10b981" stroke="#064e3b" strokeWidth={0.8} />
          <text x={0} y={3.2} textAnchor="middle" style={{ fill: '#022c22', fontSize: 8, fontWeight: 800 }}>
            PG 19
          </text>
        </g>
      )}
      {node.state === 'failed' && (
        <g transform={`translate(${-w / 2 + (node.isPg19 ? 50 : 12)}, ${-h / 2})`} stroke="#fecdd3" strokeWidth={2} strokeLinecap="round">
          <circle r={7} fill="#e11d48" stroke="none" />
          <line x1={-3} y1={-3} x2={3} y2={3} />
          <line x1={3} y1={-3} x2={-3} y2={3} />
        </g>
      )}
    </motion.g>
  );
});

function PacketView({ packet, dimmed, glowFilter }: { packet: AnimatedPacket; dimmed: boolean; glowFilter: string }) {
  const color = PACKET_COLORS[packet.kind];
  const labelW = packet.label.length * 5.3 + 12;
  const flight = { duration: packet.duration, delay: packet.delay, repeat: Infinity, repeatDelay: 0.7, ease: 'easeInOut' as const };
  return (
    <motion.g
      initial={{ x: packet.x1, y: packet.y1, opacity: 0 }}
      animate={{ x: [packet.x1, packet.x2], y: [packet.y1, packet.y2], opacity: dimmed ? [0, 0.18, 0.18, 0] : [0, 1, 1, 0] }}
      transition={{ x: flight, y: flight, opacity: { ...flight, ease: 'linear', times: [0, 0.12, 0.85, 1] } }}
      style={{ pointerEvents: 'none' }}
    >
      <circle r={12} fill={color} opacity={0.18} />
      <circle r={6.5} fill={color} filter={glowFilter} />
      <circle r={2.6} fill="#ffffff" opacity={0.9} />
      <g transform="translate(0,-17)">
        <rect x={-labelW / 2} y={-8} width={labelW} height={14} rx={7} fill="#0B0F19" stroke={color} strokeWidth={1} opacity={0.92} />
        <text x={0} y={2.6} textAnchor="middle" style={{ fill: color, fontSize: 8.6, fontWeight: 700, fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}>
          {packet.label}
        </text>
      </g>
    </motion.g>
  );
}

function CalloutView({ c, theme, dimmed }: { c: SvgCallout; theme: StageTheme; dimmed: boolean }) {
  const w = c.w ?? 210;
  const lines = wrapText(c.text, Math.floor((w - 18) / 5.5));
  const head = c.tone === 'pg19' ? 16 : 0;
  const h = lines.length * 13 + 12 + head;
  const color = CALLOUT_COLORS[c.tone];
  const x = Math.min(Math.max(c.x, 4), VB_W - w - 4);
  const y = Math.min(Math.max(c.y, 4), VB_H - h - 4);
  return (
    <motion.g
      initial={{ opacity: 0, y: y + 8 }}
      animate={{ opacity: dimmed ? 0.25 : 1, y }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, delay: 0.25 }}
      style={{ pointerEvents: 'none' }}
    >
      <rect x={x} y={0} width={w} height={h} rx={8} style={{ fill: theme.panel }} opacity={0.94} stroke={hexToRgba(color, 0.7)} strokeWidth={1} />
      <rect x={x} y={0} width={3.5} height={h} rx={1.5} fill={color} />
      {c.tone === 'pg19' && (
        <g>
          <rect x={x + 10} y={6} width={62} height={13} rx={6.5} fill="#10b981" />
          <text x={x + 41} y={15.6} textAnchor="middle" style={{ fill: '#022c22', fontSize: 8, fontWeight: 800 }}>
            PG 19 NEW
          </text>
        </g>
      )}
      {lines.map((line, i) => (
        <text key={i} x={x + 11} y={head + 17 + i * 13} style={{ fill: theme.text, fontSize: 10.2, fontFamily: 'Inter, ui-sans-serif, system-ui' }}>
          {line}
        </text>
      ))}
    </motion.g>
  );
}

function Tooltip({ node, theme, onClose }: { node: SvgNode; theme: StageTheme; onClose: () => void }) {
  const w = 260;
  const lines = wrapText(node.tooltip, 44);
  const h = 44 + lines.length * 13.5;
  const right = node.x < VB_W / 2;
  const x = Math.min(Math.max(right ? node.x + node.w / 2 + 10 : node.x - node.w / 2 - 10 - w, 6), VB_W - w - 6);
  const y = Math.min(Math.max(node.y - h / 2, 6), VB_H - h - 6);
  const color = STATE_COLORS[node.state];
  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ duration: 0.18 }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      style={{ cursor: 'pointer' }}
    >
      <rect x={x} y={y} width={w} height={h} rx={10} style={{ fill: theme.panel }} stroke={color} strokeWidth={1.4} opacity={0.98} />
      <circle cx={x + 14} cy={y + 17} r={4} fill={color} />
      <text x={x + 24} y={y + 21} style={{ fill: theme.text, fontSize: 12, fontWeight: 700 }}>
        {node.label}
      </text>
      <text x={x + w - 12} y={y + 21} textAnchor="end" style={{ fill: color, fontSize: 9, fontWeight: 800, letterSpacing: 0.6 }}>
        {STATE_LABELS[node.state]}
        {node.isPg19 ? ' · PG 19' : ''}
      </text>
      {lines.map((line, i) => (
        <text key={i} x={x + 12} y={y + 40 + i * 13.5} style={{ fill: theme.subtext, fontSize: 10.5 }}>
          {line}
        </text>
      ))}
    </motion.g>
  );
}

export function AnimatedSvgStage({ diagram, stepKey, theme: mode, highlightPg19, onToggleHighlight, stepHasPg19 }: AnimatedSvgStageProps) {
  const theme = STAGE_THEMES[mode];
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const glowId = `glow-${uid}`;
  const gridId = `grid-${uid}`;
  const [selected, setSelected] = useState<string | null>(null);
  const [prevKey, setPrevKey] = useState(stepKey);
  if (prevKey !== stepKey) {
    setPrevKey(stepKey);
    setSelected(null);
  }

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const nodeMap = useMemo(() => new Map(diagram.nodes.map((n) => [n.id, n] as const)), [diagram.nodes]);
  const pairSet = useMemo(() => new Set(diagram.edges.map((e) => `${e.from}|${e.to}`)), [diagram.edges]);
  const selectedNode = selected ? nodeMap.get(selected) ?? null : null;
  const tones = Object.keys(EDGE_COLORS) as (keyof typeof EDGE_COLORS)[];

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: theme.bg }}>
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="block h-full w-full select-none"
        role="img"
        aria-label="Animated PostgreSQL architecture diagram"
        onClick={() => setSelected(null)}
      >
        <defs>
          <pattern id={gridId} width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M 25 0 L 0 0 0 25" fill="none" stroke={theme.grid} strokeWidth="0.7" />
          </pattern>
          <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {tones.map((t) => (
            <marker key={t} id={`arrow-${t}-${uid}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={EDGE_COLORS[t]} />
            </marker>
          ))}
        </defs>
        <rect x={0} y={0} width={VB_W} height={VB_H} fill={`url(#${gridId})`} />

        {/* edges */}
        <g>
          <AnimatePresence>
            {diagram.edges.map((e) => {
              const a = nodeMap.get(e.from);
              const b = nodeMap.get(e.to);
              if (!a || !b) return null;
              const geo = edgeGeometry(a, b, pairSet.has(`${e.to}|${e.from}`));
              const tone = e.tone ?? 'neutral';
              const color = EDGE_COLORS[tone];
              const dim = highlightPg19 && !e.isPg19;
              const dash = e.animated ? '7 6' : e.dashed ? '4 5' : undefined;
              return (
                <motion.g key={e.id} initial={{ opacity: 0 }} animate={{ opacity: dim ? 0.12 : 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                  <motion.path
                    initial={false}
                    animate={{ d: geo.d, strokeDashoffset: e.animated ? [0, -26] : 0 }}
                    transition={{
                      d: { type: 'spring', stiffness: 140, damping: 20 },
                      strokeDashoffset: e.animated ? { duration: 1, repeat: Infinity, ease: 'linear' } : { duration: 0 },
                    }}
                    fill="none"
                    stroke={color}
                    strokeWidth={highlightPg19 && e.isPg19 ? 2.6 : 1.7}
                    strokeDasharray={dash}
                    markerEnd={`url(#arrow-${tone}-${uid})`}
                    filter={highlightPg19 && e.isPg19 ? `url(#${glowId})` : undefined}
                  />
                  {e.label && (
                    <motion.g initial={false} animate={{ x: geo.labelX, y: geo.labelY }} transition={{ type: 'spring', stiffness: 140, damping: 20 }}>
                      <rect x={-(e.label.length * 5.2 + 10) / 2} y={-8} width={e.label.length * 5.2 + 10} height={15} rx={4} style={{ fill: theme.bg }} opacity={0.9} stroke={hexToRgba(color, 0.5)} strokeWidth={0.8} />
                      <text x={0} y={3} textAnchor="middle" style={{ fill: color, fontSize: 9, fontWeight: 600, fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}>
                        {e.label}
                      </text>
                    </motion.g>
                  )}
                </motion.g>
              );
            })}
          </AnimatePresence>
        </g>

        {/* nodes */}
        <g>
          <AnimatePresence>
            {diagram.nodes.map((n) => (
              <NodeView
                key={n.id}
                node={n}
                theme={theme}
                dimmed={highlightPg19 && !n.isPg19}
                glow={highlightPg19 && Boolean(n.isPg19)}
                selected={selected === n.id}
                glowFilter={`url(#${glowId})`}
                onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
              />
            ))}
          </AnimatePresence>
        </g>

        {/* packets restart per step */}
        <g key={`packets-${stepKey}`}>
          {diagram.packets.map((p) => (
            <PacketView key={p.id} packet={p} dimmed={highlightPg19 && !p.isPg19} glowFilter={`url(#${glowId})`} />
          ))}
        </g>

        {/* callouts */}
        <g>
          <AnimatePresence mode="popLayout">
            {diagram.callouts.map((c) => (
              <CalloutView key={`${stepKey}-${c.id}`} c={c} theme={theme} dimmed={highlightPg19 && c.tone !== 'pg19'} />
            ))}
          </AnimatePresence>
        </g>

        <AnimatePresence>{selectedNode && <Tooltip key={selectedNode.id} node={selectedNode} theme={theme} onClose={() => setSelected(null)} />}</AnimatePresence>
      </svg>

      {/* overlay controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-1.5 md:p-3">
        <button
          type="button"
          onClick={onToggleHighlight}
          aria-pressed={highlightPg19}
          className={`pointer-events-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-1 text-[11px] font-semibold md:text-xs`}
        >
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 shadow-sm backdrop-blur transition-colors ${
              highlightPg19
                ? 'border-emerald-400 bg-emerald-500/90 text-emerald-950'
                : 'border-slate-300 bg-white/80 text-slate-700 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden min-[400px]:inline">Highlight</span> PG 19 Changes
            {!stepHasPg19 && highlightPg19 && <span className="opacity-70">(none here)</span>}
          </span>
        </button>
        <span className="hidden items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-[11px] text-slate-600 backdrop-blur sm:inline-flex dark:bg-slate-900/70 dark:text-slate-400">
          <MousePointerClick className="h-3.5 w-3.5" aria-hidden /> Tap a node for details
        </span>
      </div>
    </div>
  );
}
