import type {
  AnimatedPacket,
  CalloutTone,
  CellState,
  NodeKind,
  NodeState,
  PacketKind,
  StepDiagram,
  SvgCallout,
  SvgEdge,
  SvgNode,
} from '../types/curriculum';

/** Catalog entry: everything about a node except its id (state defaults to 'idle'). */
export interface NodeSpec {
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  kind?: NodeKind;
  state?: NodeState;
  tooltip: string;
  isPg19?: boolean;
  cells?: CellState[];
}

export type NodeCatalog = Record<string, NodeSpec>;
export type NodeOverride = NodeState | Partial<Omit<SvgNode, 'id'>>;

/** Pick nodes from a module catalog, applying per-step state / field overrides (order preserved). */
export function pickNodes(catalog: NodeCatalog, selection: Record<string, NodeOverride>): SvgNode[] {
  return Object.entries(selection).map(([id, override]) => {
    const spec = catalog[id];
    if (!spec) throw new Error(`Unknown node id "${id}" in catalog`);
    const base: SvgNode = {
      id,
      label: spec.label,
      sublabel: spec.sublabel,
      x: spec.x,
      y: spec.y,
      w: spec.w ?? 132,
      h: spec.h ?? 54,
      kind: spec.kind ?? 'process',
      state: spec.state ?? 'idle',
      tooltip: spec.tooltip,
      isPg19: spec.isPg19,
      cells: spec.cells,
    };
    return typeof override === 'string' ? { ...base, state: override } : { ...base, ...override };
  });
}

export interface EdgeOptions {
  label?: string;
  dashed?: boolean;
  animated?: boolean;
  tone?: SvgEdge['tone'];
  isPg19?: boolean;
}

export function edge(from: string, to: string, opts: EdgeOptions = {}): SvgEdge {
  return { id: `${from}->${to}${opts.label ? `:${opts.label}` : ''}`, from, to, ...opts };
}

export interface PacketSpec {
  kind: PacketKind;
  from: string;
  to: string;
  label: string;
  delay: number;
  duration: number;
  isPg19?: boolean;
}

export function packet(
  kind: PacketKind,
  from: string,
  to: string,
  label: string,
  opts: { delay?: number; duration?: number; isPg19?: boolean } = {},
): PacketSpec {
  return { kind, from, to, label, delay: opts.delay ?? 0, duration: opts.duration ?? 2.2, isPg19: opts.isPg19 };
}

let calloutSeq = 0;
export function callout(x: number, y: number, text: string, tone: CalloutTone = 'info', w?: number): SvgCallout {
  calloutSeq += 1;
  return { id: `c${calloutSeq}`, x, y, text, tone, w };
}

/** Utility for cell rows: cells('clean', 3, 'dirty', 2) => [clean,clean,clean,dirty,dirty] */
export function cells(...pairs: (CellState | number)[]): CellState[] {
  const out: CellState[] = [];
  for (let i = 0; i < pairs.length; i += 2) {
    const state = pairs[i] as CellState;
    const count = pairs[i + 1] as number;
    for (let k = 0; k < count; k += 1) out.push(state);
  }
  return out;
}

/** Resolve packet endpoints from node centres and assemble a full StepDiagram. */
export function diagram(input: {
  nodes: SvgNode[];
  edges?: SvgEdge[];
  packets?: PacketSpec[];
  callouts?: SvgCallout[];
}): StepDiagram {
  const byId = new Map(input.nodes.map((n) => [n.id, n] as const));
  const resolved: AnimatedPacket[] = (input.packets ?? []).map((p, i) => {
    const a = byId.get(p.from);
    const b = byId.get(p.to);
    if (!a || !b) throw new Error(`Packet ${p.label} references missing node ${!a ? p.from : p.to}`);
    return {
      id: `p${i}-${p.from}-${p.to}`,
      kind: p.kind,
      label: p.label,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      from: p.from,
      to: p.to,
      delay: p.delay,
      duration: p.duration,
      isPg19: p.isPg19,
    };
  });
  for (const e of input.edges ?? []) {
    if (!byId.has(e.from) || !byId.has(e.to)) {
      throw new Error(`Edge ${e.id} references a node not present in this step`);
    }
  }
  return { nodes: input.nodes, edges: input.edges ?? [], packets: resolved, callouts: input.callouts ?? [] };
}
