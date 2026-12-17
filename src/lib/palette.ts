import type { CalloutTone, NodeState, PacketKind, SvgEdge } from '../types/curriculum';

export type ThemeMode = 'dark' | 'light';

export const STATE_COLORS: Record<NodeState, string> = {
  idle: '#64748b',
  healthy: '#10b981',
  active: '#22d3ee',
  dirty: '#f59e0b',
  locked: '#f43f5e',
  primary: '#34d399',
  standby: '#38bdf8',
  failed: '#e11d48',
  shadow: '#a78bfa',
};

export const STATE_LABELS: Record<NodeState, string> = {
  idle: 'IDLE',
  healthy: 'HEALTHY',
  active: 'ACTIVE',
  dirty: 'DIRTY',
  locked: 'LOCKED',
  primary: 'PRIMARY',
  standby: 'STANDBY',
  failed: 'FAILED',
  shadow: 'SHADOW',
};

export const PACKET_COLORS: Record<PacketKind, string> = {
  WAL: '#f59e0b',
  XID: '#a78bfa',
  LSN: '#22d3ee',
  AIO: '#10b981',
  Heartbeat: '#fb7185',
  Checkpoint: '#facc15',
  Query: '#60a5fa',
  Row: '#34d399',
  Lock: '#f43f5e',
  Metric: '#c084fc',
  Backup: '#2dd4bf',
};

export const PACKET_PLAIN_NAMES: Record<PacketKind, string> = {
  WAL: 'Change Log (WAL)',
  XID: 'Transaction ID',
  LSN: 'Log Position (LSN)',
  AIO: 'Parallel Disk Read (AIO)',
  Heartbeat: 'Health Check',
  Checkpoint: 'Save to Disk (Checkpoint)',
  Query: 'SQL Query',
  Row: 'Table Row',
  Lock: 'Table / Row Lock',
  Metric: 'Health Metric',
  Backup: 'Backup Data',
};

export const EDGE_COLORS: Record<NonNullable<SvgEdge['tone']>, string> = {
  neutral: '#64748b',
  emerald: '#10b981',
  cyan: '#22d3ee',
  amber: '#f59e0b',
  rose: '#f43f5e',
  violet: '#a78bfa',
};

export const EDGE_TEXT_COLORS_LIGHT: Record<NonNullable<SvgEdge['tone']>, string> = {
  neutral: '#475569',
  emerald: '#047857',
  cyan: '#0e7490',
  amber: '#b45309',
  rose: '#be123c',
  violet: '#6d28d9',
};

export const CALLOUT_COLORS: Record<CalloutTone, string> = {
  info: '#22d3ee',
  warn: '#f59e0b',
  danger: '#f43f5e',
  success: '#10b981',
  pg19: '#10b981',
};

export const CELL_COLORS = {
  empty: 'transparent',
  clean: '#334155',
  dirty: '#f59e0b',
  pinned: '#22d3ee',
  hot: '#f43f5e',
  dead: '#7f1d1d',
  live: '#10b981',
  new: '#a78bfa',
} as const;

export interface StageTheme {
  bg: string;
  grid: string;
  node: string;
  text: string;
  subtext: string;
  panel: string;
  border: string;
}

export const STAGE_THEMES: Record<ThemeMode, StageTheme> = {
  dark: {
    bg: '#0B0F19',
    grid: '#1a2233',
    node: '#111827',
    text: '#e5e7eb',
    subtext: '#94a3b8',
    panel: '#0f172a',
    border: '#1f2937',
  },
  light: {
    bg: '#f8fafc',
    grid: '#e2e8f0',
    node: '#ffffff',
    text: '#0f172a',
    subtext: '#475569',
    panel: '#ffffff',
    border: '#cbd5e1',
  },
};

/** Greedy word wrap for SVG text (approximate glyph width in canvas units). */
export function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line.length) {
      line = word;
    } else if ((line + ' ' + word).length <= maxChars) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}
