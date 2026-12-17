import { AnimatePresence, motion } from 'framer-motion';
import { MousePointerClick, Sparkles, X } from 'lucide-react';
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
  /** Notifies parent when a node inspection tooltip opens/closes (e.g. to pause auto-play). */
  onInspectChange?: (inspecting: boolean) => void;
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
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  cx: number;
  cy: number;
  labelX: number;
  labelY: number;
}

function edgeGeometry(a: SvgNode, b: SvgNode, curved: boolean, pad = 5): EdgeGeometry {
  const p1 = clipToNode(a, b.x, b.y, pad);
  const p2 = clipToNode(b, a.x, a.y, pad);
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
    p1,
    p2,
    cx,
    cy,
    labelX: 0.25 * p1.x + 0.5 * cx + 0.25 * p2.x,
    labelY: 0.25 * p1.y + 0.5 * cy + 0.25 * p2.y,
  };
}

function sampleQuadCurve(p1: { x: number; y: number }, cx: number, cy: number, p2: { x: number; y: number }, steps = 6) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const omt = 1 - t;
    xs.push(Math.round((omt * omt * p1.x + 2 * omt * t * cx + t * t * p2.x) * 10) / 10);
    ys.push(Math.round((omt * omt * p1.y + 2 * omt * t * cy + t * t * p2.y) * 10) / 10);
  }
  return { xs, ys };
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

function NodeOutline({
  kind,
  w,
  h,
  pad,
  stroke,
  strokeWidth,
  className,
}: {
  kind: SvgNode['kind'];
  w: number;
  h: number;
  pad: number;
  stroke: string;
  strokeWidth: number;
  className?: string;
}) {
  const pw = w + pad * 2;
  const ph = h + pad * 2;
  switch (kind) {
    case 'storage': {
      const e = 8;
      const d = `M ${-pw / 2} ${-ph / 2 + e} A ${pw / 2} ${e} 0 0 1 ${pw / 2} ${-ph / 2 + e} V ${ph / 2 - e} A ${pw / 2} ${e} 0 0 1 ${-pw / 2} ${ph / 2 - e} Z`;
      return <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} className={className} />;
    }
    case 'page': {
      const f = 12;
      const d = `M ${-pw / 2} ${-ph / 2} H ${pw / 2 - f} L ${pw / 2} ${-ph / 2 + f} V ${ph / 2} H ${-pw / 2} Z`;
      return <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} className={className} />;
    }
    case 'client':
      return <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} rx={ph / 2} fill="none" stroke={stroke} strokeWidth={strokeWidth} className={className} />;
    case 'external':
      return <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} rx={14 + pad} fill="none" stroke={stroke} strokeWidth={strokeWidth} className={className} />;
    case 'memory':
      return <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} rx={4 + pad} fill="none" stroke={stroke} strokeWidth={strokeWidth} className={className} />;
    case 'config':
      return <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} rx={3 + pad} fill="none" stroke={stroke} strokeWidth={strokeWidth} className={className} />;
    case 'process':
    default:
      return <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} rx={10 + pad} fill="none" stroke={stroke} strokeWidth={strokeWidth} className={className} />;
  }
}

interface NodeViewProps {
  node: SvgNode;
  theme: StageTheme;
  mode: ThemeMode;
  dimmed: boolean;
  glow: boolean;
  selected: boolean;
  glowFilter: string;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

const NodeView = memo(function NodeView({ node, theme, mode, dimmed, glow, selected, glowFilter, onSelect, onHover }: NodeViewProps) {
  const color = STATE_COLORS[node.state];
  const { w, h } = node;
  const pulsing = node.state === 'active' || node.state === 'failed' || node.state === 'locked' || node.state === 'primary';
  const stateText = STATE_LABELS[node.state];
  const pillW = stateText.length * 5.6 + 12;
  const hasCells = Boolean(node.cells && node.cells.length);
  const labelY = hasCells ? -h / 2 + 18 : node.sublabel ? -3 : 4;
  const dimOpacity = mode === 'light' ? 0.36 : 0.22;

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
      animate={{ x: node.x, y: node.y, opacity: dimmed ? dimOpacity : 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.7 }}
      transition={{ type: 'spring', stiffness: 140, damping: 20 }}
      style={{ cursor: 'pointer' }}
      role="button"
      tabIndex={0}
      aria-label={`${node.label}: ${stateText}. ${node.tooltip}`}
      aria-pressed={selected}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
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
      {/* high-contrast keyboard focus halo */}
      <g className="node-focus-ring pointer-events-none opacity-0 transition-opacity">
        <NodeOutline kind={node.kind} w={w} h={h} pad={5} stroke={mode === 'dark' ? '#ffffff' : '#0f172a'} strokeWidth={2.5} />
      </g>
      {pulsing && !dimmed && (
        <motion.g
          initial={{ opacity: 0.5, scale: 1 }}
          animate={{ opacity: [0.55, 0], scale: [1, 1.09] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
          style={{ pointerEvents: 'none' }}
        >
          <NodeOutline kind={node.kind} w={w} h={h} pad={3} stroke={color} strokeWidth={2} />
        </motion.g>
      )}
      {/* opaque base so overlapping edges never show through */}
      <g filter={glow ? glowFilter : undefined}>
        <NodeShape node={node} fill={theme.node} stroke={theme.border} dashed={false} strokeWidth={1} />
      </g>
      <NodeShape
        node={node}
        fill={hexToRgba(color, node.state === 'idle' ? 0.08 : 0.16)}
        stroke={selected ? (mode === 'dark' ? '#ffffff' : '#0f172a') : color}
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

function PacketView({
  packet,
  nodeMap,
  pairSet,
  dimmed,
  glowFilter,
}: {
  packet: AnimatedPacket;
  nodeMap: Map<string, SvgNode>;
  pairSet: Set<string>;
  dimmed: boolean;
  glowFilter: string;
}) {
  const color = PACKET_COLORS[packet.kind];
  const labelW = packet.label.length * 5.2 + 12;
  const { xs, ys } = useMemo(() => {
    const a = packet.from ? nodeMap.get(packet.from) : undefined;
    const b = packet.to ? nodeMap.get(packet.to) : undefined;
    if (!a || !b) return { xs: [packet.x1, packet.x2], ys: [packet.y1, packet.y2] };
    const curved = Boolean(packet.from && packet.to && pairSet.has(`${packet.to}|${packet.from}`));
    const geo = edgeGeometry(a, b, curved, 10);
    if (Math.hypot(geo.p2.x - geo.p1.x, geo.p2.y - geo.p1.y) < 12) {
      return { xs: [a.x, b.x], ys: [a.y, b.y] };
    }
    return sampleQuadCurve(geo.p1, geo.cx, geo.cy, geo.p2, 6);
  }, [packet, nodeMap, pairSet]);

  const flight = { duration: packet.duration, delay: packet.delay, repeat: Infinity, repeatDelay: 0.7, ease: 'easeInOut' as const };
  return (
    <motion.g
      initial={{ x: xs[0], y: ys[0], opacity: 0 }}
      animate={{ x: xs, y: ys, opacity: dimmed ? [0, 0.16, 0.16, 0] : [0, 1, 1, 0] }}
      transition={{ x: flight, y: flight, opacity: { ...flight, ease: 'linear', times: [0, 0.16, 0.84, 1] } }}
      style={{ pointerEvents: 'none' }}
    >
      <circle r={11} fill={color} opacity={0.18} />
      <circle r={6} fill={color} filter={glowFilter} />
      <circle r={2.4} fill="#ffffff" opacity={0.92} />
      <g transform="translate(0,-15)">
        <rect x={-labelW / 2} y={-7.5} width={labelW} height={13} rx={6.5} fill="#0B0F19" stroke={color} strokeWidth={1} opacity={0.94} />
        <text x={0} y={2.3} textAnchor="middle" style={{ fill: color, fontSize: 8.2, fontWeight: 700, fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}>
          {packet.label}
        </text>
      </g>
    </motion.g>
  );
}

function CalloutView({ c, theme, mode, dimmed }: { c: SvgCallout; theme: StageTheme; mode: ThemeMode; dimmed: boolean }) {
  const w = c.w ?? 210;
  const lines = wrapText(c.text, Math.floor((w - 18) / 5.5));
  const head = c.tone === 'pg19' ? 16 : 0;
  const h = lines.length * 13 + 12 + head;
  const color = CALLOUT_COLORS[c.tone];
  const x = Math.min(Math.max(c.x, 4), VB_W - w - 4);
  const y = Math.min(Math.max(c.y, 4), VB_H - h - 4);
  return (
    <motion.g
      initial={{ opacity: 0, y: y + 6 }}
      animate={{ opacity: dimmed ? (mode === 'light' ? 0.35 : 0.25) : 1, y }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28, delay: 0.1 }}
      style={{ pointerEvents: 'none' }}
    >
      <rect x={x} y={0} width={w} height={h} rx={8} style={{ fill: theme.panel }} opacity={0.98} stroke={hexToRgba(color, 0.7)} strokeWidth={1} />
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

function Tooltip({
  node,
  theme,
  shadowFilter,
  onClose,
}: {
  node: SvgNode;
  theme: StageTheme;
  shadowFilter: string;
  onClose: () => void;
}) {
  const w = 272;
  const lines = wrapText(node.tooltip, 44);
  const h = 48 + lines.length * 13.5;
  const right = node.x < VB_W / 2;
  const x = Math.min(Math.max(right ? node.x + node.w / 2 + 12 : node.x - node.w / 2 - 12 - w, 8), VB_W - w - 8);
  const y = Math.min(Math.max(node.y - h / 2, 8), VB_H - h - 8);
  const color = STATE_COLORS[node.state];
  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ duration: 0.18 }}
      onClick={(e) => e.stopPropagation()}
      filter={shadowFilter}
    >
      <rect x={x} y={y} width={w} height={h} rx={10} style={{ fill: theme.panel }} stroke={color} strokeWidth={1.6} opacity={1} />
      <circle cx={x + 14} cy={y + 18} r={4} fill={color} />
      <text x={x + 24} y={y + 22} style={{ fill: theme.text, fontSize: 12, fontWeight: 700 }}>
        {node.label}
      </text>
      <text x={x + w - 30} y={y + 22} textAnchor="end" style={{ fill: color, fontSize: 9, fontWeight: 800, letterSpacing: 0.6 }}>
        {STATE_LABELS[node.state]}
        {node.isPg19 ? ' · PG 19' : ''}
      </text>
      <g
        transform={`translate(${x + w - 16}, ${y + 18})`}
        role="button"
        tabIndex={0}
        aria-label="Close node details"
        style={{ cursor: 'pointer' }}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <circle r={9} fill={hexToRgba(theme.subtext, 0.18)} />
        <path d="M -3 -3 L 3 3 M 3 -3 L -3 3" stroke={theme.text} strokeWidth={1.6} strokeLinecap="round" />
      </g>
      {lines.map((line, i) => (
        <text key={i} x={x + 12} y={y + 42 + i * 13.5} style={{ fill: theme.subtext, fontSize: 10.5 }}>
          {line}
        </text>
      ))}
    </motion.g>
  );
}

export function AnimatedSvgStage({
  diagram,
  stepKey,
  theme: mode,
  highlightPg19,
  onToggleHighlight,
  stepHasPg19,
  onInspectChange,
}: AnimatedSvgStageProps) {
  const theme = STAGE_THEMES[mode];
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const glowId = `glow-${uid}`;
  const shadowId = `shadow-${uid}`;
  const gridId = `grid-${uid}`;
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [prevKey, setPrevKey] = useState(stepKey);
  if (prevKey !== stepKey) {
    setPrevKey(stepKey);
    setSelected(null);
    setHovered(null);
  }

  useEffect(() => {
    onInspectChange?.(Boolean(selected));
  }, [selected, onInspectChange]);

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
  const focusId = selected ?? hovered;
  const connectedIds = useMemo(() => {
    if (!focusId) return null;
    const ids = new Set<string>([focusId]);
    for (const e of diagram.edges) {
      if (e.from === focusId) ids.add(e.to);
      if (e.to === focusId) ids.add(e.from);
    }
    for (const p of diagram.packets) {
      if (p.from === focusId && p.to) ids.add(p.to);
      if (p.to === focusId && p.from) ids.add(p.from);
    }
    return ids;
  }, [focusId, diagram.edges, diagram.packets]);

  const tones = Object.keys(EDGE_COLORS) as (keyof typeof EDGE_COLORS)[];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden" style={{ background: theme.bg }}>
      {/* Slim dedicated utility bar so stage controls never collide with diagram callouts */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/75 px-2.5 backdrop-blur dark:border-slate-800/80 dark:bg-[#0d1322]/80">
        <button
          type="button"
          onClick={onToggleHighlight}
          aria-pressed={highlightPg19}
          className={`relative inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] md:text-xs ${
            highlightPg19
              ? 'border-emerald-400 bg-emerald-500/90 text-emerald-950'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="whitespace-nowrap">
            <span className="hidden min-[400px]:inline">Highlight </span>PG 19 Changes
          </span>
          {!stepHasPg19 && highlightPg19 && <span className="opacity-70">(none here)</span>}
        </button>

        {selectedNode ? (
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="relative inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-800 hover:bg-cyan-500/20 before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] dark:text-cyan-300"
          >
            <span className="max-w-[160px] truncate">Focused: {selectedNode.label}</span>
            <X className="h-3 w-3 shrink-0" aria-hidden />
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="hidden sm:inline">Tap a node to inspect & trace flows</span>
            <span className="sm:hidden">Tap node</span>
          </span>
        )}
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          preserveAspectRatio="xMidYMid meet"
          className="block h-full w-full select-none"
          role="group"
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
            <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#000000" floodOpacity={mode === 'dark' ? 0.55 : 0.18} />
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
                const pgDim = highlightPg19 && !e.isPg19;
                const focusDim = focusId ? !(e.from === focusId || e.to === focusId) : false;
                const dim = pgDim || focusDim;
                const highlighted = Boolean(focusId && (e.from === focusId || e.to === focusId)) || (highlightPg19 && Boolean(e.isPg19));
                const dash = e.animated ? '7 6' : e.dashed ? '4 5' : undefined;
                return (
                  <motion.g key={e.id} initial={{ opacity: 0 }} animate={{ opacity: dim ? (mode === 'light' ? 0.2 : 0.12) : 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
                    <motion.path
                      initial={false}
                      animate={{ d: geo.d, strokeDashoffset: e.animated ? [0, -26] : 0 }}
                      transition={{
                        d: { type: 'spring', stiffness: 140, damping: 20 },
                        strokeDashoffset: e.animated ? { duration: 1, repeat: Infinity, ease: 'linear' } : { duration: 0 },
                      }}
                      fill="none"
                      stroke={color}
                      strokeWidth={highlighted ? 2.6 : 1.7}
                      strokeDasharray={dash}
                      markerEnd={`url(#arrow-${tone}-${uid})`}
                      filter={highlighted ? `url(#${glowId})` : undefined}
                    />
                    {e.label && (
                      <motion.g initial={false} animate={{ x: geo.labelX, y: geo.labelY }} transition={{ type: 'spring', stiffness: 140, damping: 20 }}>
                        <rect x={-(e.label.length * 5.2 + 10) / 2} y={-8} width={e.label.length * 5.2 + 10} height={15} rx={4} style={{ fill: theme.bg }} opacity={0.94} stroke={hexToRgba(color, 0.5)} strokeWidth={0.8} />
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
              {diagram.nodes.map((n) => {
                const pgDim = highlightPg19 && !n.isPg19;
                const focusDim = connectedIds ? !connectedIds.has(n.id) : false;
                return (
                  <NodeView
                    key={n.id}
                    node={n}
                    theme={theme}
                    mode={mode}
                    dimmed={pgDim || focusDim}
                    glow={(highlightPg19 && Boolean(n.isPg19)) || selected === n.id || hovered === n.id}
                    selected={selected === n.id}
                    glowFilter={`url(#${glowId})`}
                    onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
                    onHover={setHovered}
                  />
                );
              })}
            </AnimatePresence>
          </g>

          {/* packets restart per step */}
          <g key={`packets-${stepKey}`}>
            {diagram.packets.map((p) => {
              const pgDim = highlightPg19 && !p.isPg19;
              const focusDim = focusId ? !(p.from === focusId || p.to === focusId) : false;
              return (
                <PacketView
                  key={p.id}
                  packet={p}
                  nodeMap={nodeMap}
                  pairSet={pairSet}
                  dimmed={pgDim || focusDim}
                  glowFilter={`url(#${glowId})`}
                />
              );
            })}
          </g>

          {/* callouts */}
          <g>
            <AnimatePresence>
              {diagram.callouts.map((c) => (
                <CalloutView
                  key={`${stepKey}-${c.id}`}
                  c={c}
                  theme={theme}
                  mode={mode}
                  dimmed={(highlightPg19 && c.tone !== 'pg19') || Boolean(selectedNode)}
                />
              ))}
            </AnimatePresence>
          </g>

          <AnimatePresence>
            {selectedNode && <Tooltip key={selectedNode.id} node={selectedNode} theme={theme} shadowFilter={`url(#${shadowId})`} onClose={() => setSelected(null)} />}
          </AnimatePresence>
        </svg>
      </div>
    </div>
  );
}
