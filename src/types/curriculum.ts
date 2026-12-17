/**
 * Strict curriculum contracts for the PostgreSQL 19 DBA Visual Academy.
 * Every module ships exactly six VisualizerSteps rendered on an 800×450 SVG stage.
 */

export type ModulePart = 'core-pg19' | 'ecosystem';

/** Visual state of a node; drives colour, glow and motion on the stage. */
export type NodeState =
  | 'idle'
  | 'healthy'
  | 'active'
  | 'dirty'
  | 'locked'
  | 'primary'
  | 'standby'
  | 'failed'
  | 'shadow';

/** Shape family used to draw a node. */
export type NodeKind = 'process' | 'memory' | 'storage' | 'client' | 'external' | 'page' | 'config';

/** Small cells drawn inside a node (buffer slots, heap line pointers, partitions …). */
export type CellState = 'empty' | 'clean' | 'dirty' | 'pinned' | 'hot' | 'dead' | 'live' | 'new';

export type PacketKind =
  | 'WAL'
  | 'XID'
  | 'LSN'
  | 'AIO'
  | 'Heartbeat'
  | 'Checkpoint'
  | 'Query'
  | 'Row'
  | 'Lock'
  | 'Metric'
  | 'Backup';

export type CalloutTone = 'info' | 'warn' | 'danger' | 'success' | 'pg19';

export interface SvgNode {
  id: string;
  label: string;
  sublabel?: string;
  /** Centre x on the 800×450 canvas. */
  x: number;
  /** Centre y on the 800×450 canvas. */
  y: number;
  w: number;
  h: number;
  kind: NodeKind;
  state: NodeState;
  /** Text shown when the node is tapped / clicked. */
  tooltip: string;
  isPg19?: boolean;
  cells?: CellState[];
}

export interface SvgEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  /** Animated marching-ants flow. */
  animated?: boolean;
  tone?: 'neutral' | 'emerald' | 'cyan' | 'amber' | 'rose' | 'violet';
  isPg19?: boolean;
}

export interface AnimatedPacket {
  id: string;
  kind: PacketKind;
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Optional source/target node IDs for border-clipped curved paths and neighbor highlighting. */
  from?: string;
  to?: string;
  /** Seconds before the first flight. */
  delay: number;
  /** Seconds per flight. */
  duration: number;
  isPg19?: boolean;
}

export interface SvgCallout {
  id: string;
  x: number;
  y: number;
  text: string;
  tone: CalloutTone;
  /** Box width in canvas units. */
  w?: number;
}

export interface StepDiagram {
  nodes: SvgNode[];
  edges: SvgEdge[];
  packets: AnimatedPacket[];
  callouts: SvgCallout[];
}

export interface CliCommand {
  language: 'sql' | 'bash' | 'conf' | 'yaml';
  label: string;
  code: string;
}

export interface KeyParameter {
  name: string;
  defaultVal: string;
  recommendedVal: string;
  description: string;
}

export interface DbaNotes {
  productionTip: string;
  pitfallWarning: string;
  keyParameters: KeyParameter[];
}

export interface VisualizerStep {
  stepNumber: number;
  title: string;
  summary: string;
  isPg19New?: boolean;
  pg19DeltaNote?: string;
  diagram: StepDiagram;
  cliCommand: CliCommand;
  terminalOutput: string;
  dbaNotes: DbaNotes;
}

export interface DbaModule {
  id: string;
  slug: string;
  part: ModulePart;
  number: number;
  title: string;
  subtitle: string;
  docsReference: string;
  pg19Highlights: string[];
  steps: VisualizerStep[];
}
