import type { DbaModule, StepDiagram, SvgNode } from '../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from './builders';
import type { NodeCatalog } from './builders';

export interface ExtraFlow {
  id: string;
  title: string;
  subtitle: string;
  isPg19?: boolean;
  diagram: StepDiagram;
}

/**
 * Generates an animated 6-step end-to-end overview diagram for any topic
 * so beginners can see how all 6 steps connect in plain order.
 */
export function buildModuleLifecycleDiagram(mod: DbaModule): StepDiagram {
  const coords = [
    { x: 145, y: 120 },
    { x: 400, y: 120 },
    { x: 655, y: 120 },
    { x: 655, y: 315 },
    { x: 400, y: 315 },
    { x: 145, y: 315 },
  ];

  const nodes: SvgNode[] = mod.steps.map((s, i) => {
    const pos = coords[i]!;
    const shortTitle = s.title.length > 22 ? `${s.title.slice(0, 20)}…` : s.title;
    return {
      id: `step-${i + 1}`,
      label: `Step ${s.stepNumber}: ${shortTitle}`,
      sublabel: s.cliCommand.label.length > 26 ? `${s.cliCommand.label.slice(0, 24)}…` : s.cliCommand.label,
      x: pos.x,
      y: pos.y,
      w: 204,
      h: 62,
      kind: s.isPg19New ? 'config' : 'process',
      state: s.isPg19New ? 'healthy' : i === 0 ? 'primary' : 'active',
      tooltip: `${s.title} — ${s.summary}`,
      isPg19: s.isPg19New,
    };
  });

  const edges = [
    edge('step-1', 'step-2', { label: 'Step 2', tone: 'cyan', animated: true }),
    edge('step-2', 'step-3', { label: 'Step 3', tone: 'cyan', animated: true }),
    edge('step-3', 'step-4', { label: 'Step 4', tone: 'amber', animated: true }),
    edge('step-4', 'step-5', { label: mod.steps[4]?.isPg19New ? 'PG 19 New' : 'Step 5', tone: mod.steps[4]?.isPg19New ? 'emerald' : 'cyan', animated: true, isPg19: mod.steps[4]?.isPg19New }),
    edge('step-5', 'step-6', { label: 'Check & Verify', tone: 'emerald', animated: true, isPg19: mod.steps[5]?.isPg19New }),
  ];

  const packets = [
    packet('Query', 'step-1', 'step-2', '1 → 2', { delay: 0, duration: 1.5 }),
    packet('LSN', 'step-2', 'step-3', '2 → 3', { delay: 0.4, duration: 1.5 }),
    packet('XID', 'step-3', 'step-4', '3 → 4', { delay: 0.8, duration: 1.5 }),
    packet('AIO', 'step-4', 'step-5', '4 → 5', { delay: 1.2, duration: 1.5, isPg19: mod.steps[4]?.isPg19New }),
    packet('Metric', 'step-5', 'step-6', '5 → 6', { delay: 1.6, duration: 1.5, isPg19: mod.steps[5]?.isPg19New }),
  ];

  return diagram({
    nodes,
    edges,
    packets,
    callouts: [
      callout(200, 392, `All 6 steps of Topic ${String(mod.number).padStart(2, '0')}: hover or click any box to read what that step does.`, 'info', 400),
    ],
  });
}

// Plain-English extra animated flow diagrams for each topic
const M01_NODES: NodeCatalog = {
  sync_be: { label: 'Old Slow Read', sublabel: 'reads 1 page, waits', x: 135, y: 115, w: 165, tooltip: 'In older PostgreSQL versions, a query asks for 1 page from disk and pauses until it arrives.' },
  sync_disk: { label: 'SSD Disk (1 at a time)', sublabel: 'mostly sitting idle', x: 560, y: 115, w: 190, kind: 'storage', tooltip: 'Modern SSDs can handle dozens of reads at once, so reading 1 page at a time wastes speed.' },
  aio_be: { label: 'PG 19 Query Process', sublabel: 'requests batch ahead', x: 135, y: 295, w: 165, isPg19: true, tooltip: 'PG 19 queues up many page reads at once and keeps doing CPU work without waiting.' },
  aio_pool: { label: 'Auto-Scaling I/O Team', sublabel: '2 to 8 helper workers', x: 375, y: 295, w: 176, kind: 'config', isPg19: true, tooltip: 'PostgreSQL 19 automatically starts extra helper workers when busy and stops them when quiet.' },
  aio_disk: { label: 'SSD Disk (Parallel)', sublabel: 'fast bulk reads', x: 635, y: 295, w: 190, kind: 'storage', isPg19: true, tooltip: 'Multiple workers read pages in parallel, making large table scans and cleanup much faster.' },
};

const M02_NODES: NodeCatalog = {
  vf_lock: { label: 'Old VACUUM FULL', sublabel: 'locks entire table', x: 145, y: 115, w: 170, tooltip: 'Legacy VACUUM FULL locks the table so nobody can read or write until the whole copy finishes.' },
  vf_app: { label: 'Waiting App Users', sublabel: 'app freezes / times out', x: 430, y: 115, w: 175, kind: 'client', tooltip: 'Queries pile up waiting behind the table lock and cause app downtime.' },
  rp_live: { label: 'Live Table (orders)', sublabel: 'app keeps reading & writing', x: 145, y: 295, w: 185, kind: 'storage', isPg19: true, tooltip: 'With PG 19 REPACK (CONCURRENTLY), users keep reading and updating rows normally.' },
  rp_log: { label: 'Live Change Tracker', sublabel: 'saves edits during copy', x: 410, y: 295, w: 185, kind: 'memory', isPg19: true, tooltip: 'Any new inserts or updates made while copying are safely recorded and replayed.' },
  rp_shadow: { label: 'Clean Compact Copy', sublabel: '41 GB → 16 GB quick swap', x: 660, y: 295, w: 180, kind: 'storage', isPg19: true, tooltip: 'Once caught up, PostgreSQL swaps to the clean smaller file in ~200 ms instead of 20+ minutes.' },
};

const M03_NODES: NodeCatalog = {
  client: { label: 'App Saves Data', sublabel: 'BEGIN … COMMIT', x: 115, y: 205, w: 135, kind: 'client', tooltip: 'When your app runs INSERT or UPDATE, changes go to RAM and the safety log.' },
  walbuf: { label: 'Log Buffer in RAM', sublabel: 'temporary log memory', x: 325, y: 120, w: 165, kind: 'memory', cells: cells('dirty', 6, 'empty', 4), tooltip: 'Holds recent change records briefly before writing them safely to disk.' },
  pgwal: { label: 'Safety Log (pg_wal)', sublabel: 'saved fast to disk', x: 585, y: 120, w: 190, kind: 'storage', tooltip: 'Sequential disk write guarantees zero data loss if power fails right after COMMIT.' },
  sb: { label: 'Table Cache in RAM', sublabel: 'changed 8KB pages', x: 325, y: 295, w: 165, kind: 'memory', cells: cells('dirty', 5, 'clean', 5), tooltip: 'Updated data pages stay in fast RAM first and are saved to table files lazily later.' },
  ckpt: { label: 'Background Saver', sublabel: 'smooth disk writes', x: 585, y: 295, w: 190, kind: 'process', tooltip: 'Checkpointer spreads table file saves evenly over time so the disk never slows down.' },
};

const M04_NODES: NodeCatalog = {
  sql: { label: '1. Your SQL Query', sublabel: 'SELECT … WHERE …', x: 110, y: 195, w: 130, kind: 'client', tooltip: 'The SQL query sent by your application or psql.' },
  parse: { label: '2. Syntax & View Check', sublabel: 'Parser & Rewriter', x: 290, y: 120, w: 155, tooltip: 'Checks SQL spelling, permissions, and expands any database views.' },
  plan: { label: '3. Route Chooser', sublabel: 'Planner + PG 19 Advice', x: 505, y: 120, w: 175, isPg19: true, tooltip: 'Checks table size & stats to pick the fastest path (Index vs Full Scan), guided by PG 19 pg_plan_advice.' },
  exec: { label: '4. Data Fetcher', sublabel: 'runs plan & returns rows', x: 690, y: 205, w: 165, isPg19: true, tooltip: 'Fetches matching rows; EXPLAIN (BUFFERS, IO) shows how fast memory and disk reads were.' },
  idx: { label: 'Index Fast Path', sublabel: 'skips full table scan', x: 420, y: 300, w: 185, kind: 'page', tooltip: 'When pages are marked clean by VACUUM, Index-Only Scans read solely from the small index.' },
};

const M05_NODES: NodeCatalog = {
  sel: { label: '1. Slow Report Query', sublabel: 'reading table', x: 135, y: 120, w: 160, kind: 'client', tooltip: 'A long-running SELECT holds a light read lock on the table.' },
  ddl: { label: '2. ALTER TABLE Waiting', sublabel: 'needs exclusive lock', x: 400, y: 120, w: 185, tooltip: 'The schema change waits for the slow report to finish—and blocks everyone behind it.' },
  new_sel: { label: '3. App Users Stuck!', sublabel: 'waiting behind ALTER', x: 660, y: 120, w: 165, kind: 'client', tooltip: 'Even simple SELECTs queue up behind the waiting ALTER TABLE, causing an app freeze.' },
  safe_ddl: { label: "Fix: SET lock_timeout='3s'", sublabel: 'cancel safely in 3s', x: 245, y: 305, w: 185, kind: 'config', tooltip: 'Setting lock_timeout makes ALTER TABLE fail fast in 3 seconds instead of freezing the app.' },
  log_lock: { label: 'PG 19 Auto Lock Logging', sublabel: 'log_lock_waits = on', x: 565, y: 305, w: 210, isPg19: true, tooltip: 'PG 19 automatically logs who is blocking whom and tracks lock stats in pg_stat_lock.' },
};

const M06_NODES: NodeCatalog = {
  app: { label: 'App User', sublabel: 'saves then reloads page', x: 125, y: 200, w: 165, kind: 'client', tooltip: 'User saves data on Primary and immediately reads from a Read Replica.' },
  pri: { label: 'Primary Server (10.10.1.11)', sublabel: 'saves write + gives LSN', x: 375, y: 115, w: 195, tooltip: 'Saves the change and returns a Log Position (LSN) bookmark.' },
  rep: { label: 'Read Replica (10.10.1.12)', sublabel: 'PG 19 WAIT FOR LSN', x: 635, y: 200, w: 175, isPg19: true, tooltip: 'Replica pauses just milliseconds until that bookmark arrives, so the user never sees stale data.' },
  pub: { label: 'Live Data Stream', sublabel: 'PG 19 zero-restart logical', x: 375, y: 305, w: 210, isPg19: true, tooltip: 'PG 19 turns on logical streaming automatically when you create a publication—no server restart needed.' },
};

const M07_NODES: NodeCatalog = {
  q: { label: 'Query: Month = Dec', sublabel: 'filters by date key', x: 145, y: 205, w: 180, kind: 'client', tooltip: 'Filtering on the partition date lets PostgreSQL skip old monthly tables.' },
  parent: { label: 'Main Table (events)', sublabel: 'routes to right month', x: 390, y: 205, w: 170, tooltip: 'Parent table knows which child partition holds which date range.' },
  p1: { label: 'Oct 2026 Table', sublabel: 'SKIPPED (0ms)', x: 645, y: 90, w: 165, kind: 'storage', tooltip: 'Never touched or read from disk.' },
  p2: { label: 'Nov 2026 Table', sublabel: 'SKIPPED (0ms)', x: 645, y: 205, w: 165, kind: 'storage', tooltip: 'Never touched or read from disk.' },
  p3: { label: 'Dec 2026 Table', sublabel: 'READ + fast lz4 storage', x: 645, y: 320, w: 165, kind: 'storage', isPg19: true, tooltip: 'Only December is scanned; PG 19 compresses large JSON/text fields with fast lz4.' },
};

const M08_NODES: NodeCatalog = {
  cli: { label: '1. App Connects (TLS)', sublabel: 'sends server hostname', x: 130, y: 200, w: 165, kind: 'client', isPg19: true, tooltip: 'Encrypted TLS connection starts and tells PG 19 which hostname it wants.' },
  hosts: { label: '2. Host Cert Picker', sublabel: 'pg_hosts.conf (PG 19)', x: 380, y: 115, w: 185, kind: 'config', isPg19: true, tooltip: 'PG 19 picks the matching SSL certificate for that hostname.' },
  hba: { label: '3. Access Rule Check', sublabel: 'pg_hba.conf (top-down)', x: 380, y: 285, w: 185, kind: 'config', tooltip: 'Checks IP address, database, and user top-to-bottom—first matching rule wins.' },
  auth: { label: '4. Password / Token OK', sublabel: 'SCRAM-SHA-256 / OAuth', x: 645, y: 200, w: 185, isPg19: true, tooltip: 'Verifies login safely using SCRAM-SHA-256 or OAuth 2.0 (MD5 is deprecated).' },
};

const M09_NODES: NodeCatalog = {
  apps: { label: '1,500 App Connections', sublabel: 'mostly idle between clicks', x: 135, y: 205, w: 175, kind: 'client', tooltip: '1,500 app connections waiting between requests.' },
  pgb: { label: 'PgBouncer Pooler (:6432)', sublabel: 'shares 40 DB slots', x: 400, y: 205, w: 180, kind: 'config', tooltip: 'Gives a real DB slot only during an active transaction, then returns it immediately.' },
  pg: { label: '40 PostgreSQL Backends', sublabel: 'fast & low RAM (~400 MB)', x: 660, y: 205, w: 180, kind: 'storage', tooltip: 'Instead of 1,500 heavy processes wasting ~14 GB RAM, PostgreSQL runs only 40 fast workers.' },
};

const M10_NODES: NodeCatalog = {
  haproxy: { label: 'HAProxy Entry (10.10.1.5)', sublabel: 'sends writes to :5000', x: 135, y: 205, w: 170, kind: 'config', tooltip: 'Apps connect to HAProxy; HAProxy checks every 2s who the current leader is.' },
  etcd: { label: 'Leader Lock (3 etcd nodes)', sublabel: 'prevents 2 primaries', x: 400, y: 105, w: 180, kind: 'memory', tooltip: 'Only the server holding the etcd /leader lock is allowed to accept writes.' },
  p1: { label: 'Old Primary (10.10.1.11)', sublabel: 'crashed -> auto-heals', x: 400, y: 310, w: 180, tooltip: 'When it comes back online, pg_rewind syncs it cleanly as a standby.' },
  p2: { label: 'New Leader (10.10.1.12)', sublabel: 'promoted automatically', x: 660, y: 205, w: 180, tooltip: 'Takes over the /leader lock and starts accepting writes in seconds.' },
};

const M11_NODES: NodeCatalog = {
  full: { label: 'Sunday Full Backup', sublabel: 'complete DB copy', x: 135, y: 120, w: 175, kind: 'storage', tooltip: 'Full baseline copy saved to Backup Server 10.10.1.50.' },
  diff: { label: 'Daily Diff Backup', sublabel: 'only changed blocks', x: 395, y: 120, w: 175, kind: 'storage', tooltip: 'Small fast backup containing only changes since Sunday.' },
  wal: { label: 'Continuous WAL Logs', sublabel: 'every transaction saved', x: 655, y: 120, w: 180, kind: 'memory', tooltip: 'Every change is archived to 10.10.1.50 continuously so no second is lost.' },
  pitr: { label: 'Point-in-Time Restore', sublabel: 'rewind to 14:22:09 UTC', x: 400, y: 305, w: 230, kind: 'config', tooltip: 'Combines Full + Diff + WAL logs to restore the DB to 1 second before an accidental DROP.' },
};

const M12_NODES: NodeCatalog = {
  views: { label: 'Built-in Stats Views', sublabel: 'pg_stat_activity / io / lock', x: 145, y: 125, w: 195, isPg19: true, tooltip: 'Live health tables inside PostgreSQL 19 showing slow queries, locks, and disk waits.' },
  exp: { label: 'Metrics Collector', sublabel: 'postgres_exporter :9187', x: 405, y: 125, w: 190, tooltip: 'Reads stats every 15s from 10.10.1.11 and sends them to Prometheus.' },
  dash: { label: 'Grafana Dashboard', sublabel: 'Cache %, Lag, Locks, Alerts', x: 660, y: 125, w: 185, kind: 'config', tooltip: 'Visualizes the 4 Golden Signals and alerts your team before users notice.' },
  cdc: { label: 'Live Change Stream', sublabel: 'Debezium -> Kafka', x: 265, y: 305, w: 215, isPg19: true, tooltip: 'Streams row changes in real time without polling the database.' },
  vec: { label: 'AI Vector Index', sublabel: 'pgvector HNSW search', x: 565, y: 305, w: 200, kind: 'page', tooltip: 'Finds similar text/AI embeddings in milliseconds inside PostgreSQL.' },
};

export const EXTRA_FLOWS: Record<string, ExtraFlow[]> = {
  mod01: [
    {
      id: 'aio-compare',
      title: 'Slow vs. PG 19 Fast Parallel Reads',
      subtitle: 'How PG 19 auto-scaling I/O workers read from SSDs in parallel instead of waiting one page at a time.',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M01_NODES, { sync_be: 'dirty', sync_disk: 'idle', aio_be: 'active', aio_pool: 'healthy', aio_disk: 'healthy' }),
        edges: [
          edge('sync_be', 'sync_disk', { label: '1 page at a time', tone: 'amber', dashed: true }),
          edge('aio_be', 'aio_pool', { label: 'queue batch', tone: 'cyan', animated: true, isPg19: true }),
          edge('aio_pool', 'aio_disk', { label: 'read in parallel', tone: 'emerald', animated: true, isPg19: true }),
        ],
        packets: [
          packet('Row', 'sync_be', 'sync_disk', '1 page', { duration: 2.2 }),
          packet('AIO', 'aio_be', 'aio_pool', '32 pages', { duration: 1.3, isPg19: true }),
          packet('AIO', 'aio_pool', 'aio_disk', 'fast read', { delay: 0.6, duration: 1.2, isPg19: true }),
        ],
        callouts: [callout(200, 385, 'PG 19 grows the helper team automatically when busy and shrinks it when idle.', 'pg19', 410)],
      }),
    },
  ],
  mod02: [
    {
      id: 'vacuum-vs-repack',
      title: 'Old Lock Freeze vs. PG 19 Online Shrink',
      subtitle: 'Compare old VACUUM FULL (blocks everyone) with PG 19 REPACK (keeps your app online).',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M02_NODES, { vf_lock: 'locked', vf_app: 'failed', rp_live: 'healthy', rp_log: 'active', rp_shadow: 'primary' }),
        edges: [
          edge('vf_lock', 'vf_app', { label: 'blocks all queries', tone: 'rose', dashed: true }),
          edge('rp_live', 'rp_log', { label: 'saves live edits', tone: 'cyan', animated: true, isPg19: true }),
          edge('rp_log', 'rp_shadow', { label: 'apply & quick swap', tone: 'emerald', animated: true, isPg19: true }),
        ],
        packets: [
          packet('Lock', 'vf_lock', 'vf_app', 'frozen', { duration: 1.8 }),
          packet('WAL', 'rp_live', 'rp_log', 'new edits', { duration: 1.4, isPg19: true }),
          packet('Row', 'rp_log', 'rp_shadow', 'copy over', { delay: 0.7, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(210, 385, 'PG 19 REPACK (CONCURRENTLY) shrinks bloated tables with almost zero downtime.', 'pg19', 390)],
      }),
    },
  ],
  mod03: [
    {
      id: 'wal-group-commit',
      title: 'How Saves Stay Safe (WAL & Checkpoints)',
      subtitle: 'PostgreSQL writes quickly to the safety log on COMMIT, then saves table pages calmly in the background.',
      diagram: diagram({
        nodes: pickNodes(M03_NODES, { client: 'active', walbuf: 'active', pgwal: 'healthy', sb: 'dirty', ckpt: 'healthy' }),
        edges: [
          edge('client', 'walbuf', { label: 'write log', tone: 'amber', animated: true }),
          edge('walbuf', 'pgwal', { label: 'save safely', tone: 'emerald', animated: true }),
          edge('client', 'sb', { label: 'update RAM page', tone: 'cyan' }),
          edge('sb', 'ckpt', { label: 'save to disk later', tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('WAL', 'client', 'walbuf', 'change log', { duration: 1.3 }),
          packet('LSN', 'walbuf', 'pgwal', 'saved OK', { delay: 0.6, duration: 1.3 }),
          packet('Checkpoint', 'sb', 'ckpt', 'disk flush', { delay: 0.4, duration: 1.9 }),
        ],
        callouts: [callout(210, 385, 'Once the Safety Log is saved on disk, your COMMIT is 100% crash-safe.', 'info', 400)],
      }),
    },
  ],
  mod04: [
    {
      id: 'query-pipeline',
      title: '4 Steps Every SQL Query Takes',
      subtitle: 'How PostgreSQL turns SQL text into the fastest execution plan.',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M04_NODES, { sql: 'active', parse: 'healthy', plan: 'active', exec: 'primary', idx: 'healthy' }),
        edges: [
          edge('sql', 'parse', { label: '1. check SQL', tone: 'cyan', animated: true }),
          edge('parse', 'plan', { label: '2. pick fastest route', tone: 'cyan', animated: true }),
          edge('plan', 'exec', { label: '3. run plan', tone: 'emerald', animated: true, isPg19: true }),
          edge('idx', 'exec', { label: 'fast index lookup', tone: 'emerald', dashed: true }),
        ],
        packets: [
          packet('Query', 'sql', 'parse', 'SQL text', { duration: 1.2 }),
          packet('Query', 'parse', 'plan', 'check stats', { delay: 0.5, duration: 1.2 }),
          packet('AIO', 'plan', 'exec', 'fetch rows', { delay: 1.0, duration: 1.3, isPg19: true }),
        ],
        callouts: [callout(200, 385, 'Use EXPLAIN (ANALYZE, BUFFERS, IO) to see why a query is slow and fix missing indexes.', 'pg19', 410)],
      }),
    },
  ],
  mod05: [
    {
      id: 'lock-queue-trap',
      title: 'Why Table Changes Can Freeze Your App',
      subtitle: 'How a waiting ALTER TABLE blocks new reads—and how SET lock_timeout prevents the outage.',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M05_NODES, { sel: 'dirty', ddl: 'locked', new_sel: 'failed', safe_ddl: 'healthy', log_lock: 'primary' }),
        edges: [
          edge('sel', 'ddl', { label: 'waits for report', tone: 'amber', animated: true }),
          edge('ddl', 'new_sel', { label: 'blocks app users!', tone: 'rose', animated: true }),
          edge('safe_ddl', 'log_lock', { label: 'safe guard + alert', tone: 'emerald', isPg19: true }),
        ],
        packets: [
          packet('Lock', 'sel', 'ddl', 'read lock', { duration: 1.5 }),
          packet('Lock', 'ddl', 'new_sel', 'stuck!', { delay: 0.7, duration: 1.5 }),
          packet('Metric', 'safe_ddl', 'log_lock', 'PG 19 log', { delay: 0.4, duration: 1.7, isPg19: true }),
        ],
        callouts: [callout(195, 385, 'Always run SET lock_timeout before ALTER TABLE so migrations never freeze live users.', 'pg19', 420)],
      }),
    },
  ],
  mod06: [
    {
      id: 'read-your-writes-lsn',
      title: 'Fresh Reads on Replicas & Live Streaming',
      subtitle: 'How PG 19 WAIT FOR LSN stops stale replica reads and starts logical streaming without restarts.',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M06_NODES, { app: 'active', pri: 'primary', rep: 'standby', pub: 'healthy' }),
        edges: [
          edge('app', 'pri', { label: '1. Save write', tone: 'cyan', animated: true }),
          edge('pri', 'rep', { label: '2. Copy change', tone: 'emerald', animated: true }),
          edge('app', 'rep', { label: '3. Wait for bookmark', tone: 'violet', animated: true, isPg19: true }),
          edge('pri', 'pub', { label: 'live stream', tone: 'emerald', dashed: true, isPg19: true }),
        ],
        packets: [
          packet('Query', 'app', 'pri', 'INSERT', { duration: 1.3 }),
          packet('WAL', 'pri', 'rep', 'replicate', { delay: 0.5, duration: 1.4 }),
          packet('LSN', 'app', 'rep', 'fresh read', { delay: 1.0, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(205, 385, 'WAIT FOR LSN guarantees replicas show your latest write; PG 19 enables logical CDC online.', 'pg19', 410)],
      }),
    },
  ],
  mod07: [
    {
      id: 'partition-pruning-flow',
      title: 'How Partitioning Skips Old Months',
      subtitle: 'PostgreSQL opens only the matching month table and ignores the rest for speed.',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M07_NODES, { q: 'active', parent: 'active', p1: 'idle', p2: 'idle', p3: 'healthy' }),
        edges: [
          edge('q', 'parent', { label: 'check date', tone: 'cyan', animated: true }),
          edge('parent', 'p1', { label: 'skip', tone: 'neutral', dashed: true }),
          edge('parent', 'p2', { label: 'skip', tone: 'neutral', dashed: true }),
          edge('parent', 'p3', { label: 'read only Dec', tone: 'emerald', animated: true, isPg19: true }),
        ],
        packets: [
          packet('Query', 'q', 'parent', 'month=Dec', { duration: 1.3 }),
          packet('Row', 'parent', 'p3', 'fast read', { delay: 0.7, duration: 1.3, isPg19: true }),
        ],
        callouts: [callout(205, 385, 'Always filter by the partition column in WHERE so PostgreSQL skips old months.', 'info', 400)],
      }),
    },
  ],
  mod08: [
    {
      id: 'sni-scram-flow',
      title: 'How PostgreSQL Checks Security & Logins',
      subtitle: 'Step-by-step login path: TLS encryption -> Host Certificate -> pg_hba.conf -> SCRAM / OAuth.',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M08_NODES, { cli: 'active', hosts: 'healthy', hba: 'active', auth: 'primary' }),
        edges: [
          edge('cli', 'hosts', { label: '1. TLS handshake', tone: 'emerald', animated: true, isPg19: true }),
          edge('hosts', 'hba', { label: '2. check IP rule', tone: 'cyan', animated: true }),
          edge('hba', 'auth', { label: '3. verify login', tone: 'emerald', animated: true, isPg19: true }),
        ],
        packets: [
          packet('Query', 'cli', 'hosts', 'TLS host', { duration: 1.3, isPg19: true }),
          packet('XID', 'hosts', 'hba', 'match IP', { delay: 0.6, duration: 1.3 }),
          packet('Heartbeat', 'hba', 'auth', 'login OK', { delay: 1.2, duration: 1.3, isPg19: true }),
        ],
        callouts: [callout(205, 385, 'Always put stricter hostssl rules at the top of pg_hba.conf (first match wins).', 'pg19', 400)],
      }),
    },
  ],
  mod09: [
    {
      id: 'pgbouncer-multiplex',
      title: 'How PgBouncer Shares 40 DB Slots',
      subtitle: '1,500 app connections share 40 real PostgreSQL processes cleanly without wasting RAM.',
      diagram: diagram({
        nodes: pickNodes(M09_NODES, { apps: 'active', pgb: 'primary', pg: 'healthy' }),
        edges: [
          edge('apps', 'pgb', { label: '1,500 client sockets', tone: 'cyan', animated: true }),
          edge('pgb', 'pg', { label: '40 active DB slots', tone: 'emerald', animated: true }),
        ],
        packets: [
          packet('Query', 'apps', 'pgb', 'run query', { duration: 1.4 }),
          packet('Query', 'pgb', 'pg', 'borrow slot', { delay: 0.7, duration: 1.3 }),
        ],
        callouts: [callout(195, 385, 'Set pool_mode = transaction + max_prepared_statements = 200 in pgbouncer.ini.', 'info', 415)],
      }),
    },
  ],
  mod10: [
    {
      id: 'patroni-failover-cycle',
      title: 'Automatic Failover When Primary Crashes',
      subtitle: 'Patroni + etcd elect a new leader safely and HAProxy moves app traffic automatically.',
      diagram: diagram({
        nodes: pickNodes(M10_NODES, { haproxy: 'active', etcd: 'healthy', p1: 'dirty', p2: 'primary' }),
        edges: [
          edge('p2', 'etcd', { label: '1. claim leader lock', tone: 'emerald', animated: true }),
          edge('haproxy', 'p2', { label: '2. move app traffic', tone: 'cyan', animated: true }),
          edge('p1', 'p2', { label: '3. heal & rejoin', tone: 'amber', dashed: true, animated: true }),
        ],
        packets: [
          packet('Heartbeat', 'p2', 'etcd', 'win leader', { duration: 1.4 }),
          packet('Query', 'haproxy', 'p2', 'traffic OK', { delay: 0.6, duration: 1.3 }),
          packet('WAL', 'p1', 'p2', 'pg_rewind', { delay: 1.0, duration: 1.6 }),
        ],
        callouts: [callout(195, 385, 'Only the server holding the etcd /leader lock accepts writes—zero split-brain.', 'info', 420)],
      }),
    },
  ],
  mod11: [
    {
      id: 'pitr-chain',
      title: 'How Backups + WAL Rewind Time (PITR)',
      subtitle: 'Combine Full + Diff backups with continuous WAL logs to restore to any exact second.',
      diagram: diagram({
        nodes: pickNodes(M11_NODES, { full: 'healthy', diff: 'active', wal: 'active', pitr: 'primary' }),
        edges: [
          edge('full', 'pitr', { label: '1. restore Full', tone: 'emerald', animated: true }),
          edge('diff', 'pitr', { label: '2. apply Diff', tone: 'cyan', animated: true }),
          edge('wal', 'pitr', { label: '3. replay to exact sec', tone: 'amber', animated: true }),
        ],
        packets: [
          packet('Backup', 'full', 'pitr', 'Sun Full', { duration: 1.5 }),
          packet('Backup', 'diff', 'pitr', 'Wed Diff', { delay: 0.5, duration: 1.5 }),
          packet('WAL', 'wal', 'pitr', 'stop 14:22:09', { delay: 1.0, duration: 1.5 }),
        ],
        callouts: [callout(200, 385, 'Always test restoring to a drill server (10.10.1.51) regularly.', 'warn', 410)],
      }),
    },
  ],
  mod12: [
    {
      id: 'observability-cdc-rag',
      title: 'Monitoring Health, Live Streams & AI Search',
      subtitle: 'Collect live DB stats into Grafana, stream changes with Debezium, and search vectors with pgvector.',
      isPg19: true,
      diagram: diagram({
        nodes: pickNodes(M12_NODES, { views: 'active', exp: 'active', dash: 'healthy', cdc: 'primary', vec: 'healthy' }),
        edges: [
          edge('views', 'exp', { label: 'read metrics', tone: 'cyan', animated: true }),
          edge('exp', 'dash', { label: 'graphs & alerts', tone: 'emerald', animated: true }),
          edge('views', 'cdc', { label: 'stream changes', tone: 'emerald', animated: true, isPg19: true }),
          edge('cdc', 'vec', { label: 'update AI index', tone: 'violet', animated: true }),
        ],
        packets: [
          packet('Metric', 'views', 'exp', 'wait stats', { duration: 1.3 }),
          packet('Metric', 'exp', 'dash', 'alert check', { delay: 0.6, duration: 1.3 }),
          packet('Row', 'cdc', 'vec', 'AI vector', { delay: 0.9, duration: 1.5 }),
        ],
        callouts: [callout(195, 385, 'Check wait_event_type in pg_stat_activity first whenever the database feels slow.', 'pg19', 415)],
      }),
    },
  ],
};
