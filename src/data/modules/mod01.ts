import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  psql: { label: 'psql client', sublabel: 'TCP :5432', x: 90, y: 70, kind: 'client', w: 124, tooltip: 'A libpq client. It opens a TCP (or Unix-socket) connection to the postmaster and sends a StartupMessage with user, database and application_name.' },
  app: { label: 'App (JDBC)', sublabel: 'pool of 20', x: 90, y: 165, kind: 'client', w: 124, tooltip: 'Application connections. Each one becomes a dedicated OS backend process: PostgreSQL uses a process-per-connection model, not threads.' },
  pm: { label: 'postmaster', sublabel: 'PID 4120 · :5432', x: 310, y: 70, tooltip: 'The supervisor process. It listens on the socket, authenticates nothing itself, and fork()s a new backend for every accepted connection. If any child crashes, it resets shared memory and restarts all children.' },
  be1: { label: 'backend 4121', sublabel: 'client backend', x: 310, y: 175, tooltip: 'A forked client backend. It runs the parser, planner and executor for exactly one session and holds private memory (work_mem, catalog caches).' },
  be2: { label: 'backend 4122', sublabel: 'client backend', x: 310, y: 265, tooltip: 'Another dedicated backend. Every backend attaches to the same shared memory segment (shared_buffers, WAL buffers, lock tables).' },
  sb: {
    label: 'shared_buffers',
    sublabel: '8 GB · 1,048,576 × 8KB',
    x: 590,
    y: 95,
    w: 210,
    h: 86,
    kind: 'memory',
    tooltip: 'The shared page cache. Every table/index page read by any backend is copied into an 8KB buffer slot here; dirty pages are later flushed by the background writer and checkpointer.',
    cells: cells('clean', 6, 'hot', 3, 'empty', 3),
  },
  bgw: { label: 'bgwriter', sublabel: 'auxiliary', x: 545, y: 225, w: 112, tooltip: 'Background writer: trickles dirty buffers to the OS so backends rarely have to write pages themselves when they need a free slot.' },
  ckpt: { label: 'checkpointer', sublabel: 'auxiliary', x: 680, y: 225, w: 112, tooltip: 'Checkpointer: periodically flushes all dirty buffers and writes a checkpoint record to WAL, bounding crash-recovery time.' },
  walw: { label: 'walwriter', sublabel: 'auxiliary', x: 545, y: 310, w: 112, tooltip: 'WAL writer: flushes wal_buffers to pg_wal periodically so asynchronous commits become durable.' },
  heap: { label: 'base/16384/', sublabel: 'heap & index files', x: 680, y: 370, w: 138, kind: 'storage', tooltip: 'On-disk relation files, split into 1GB segments of 8KB pages under $PGDATA/base/<db_oid>/<relfilenode>.' },
  clock: { label: 'clock-sweep hand', sublabel: 'nextVictimBuffer', x: 590, y: 225, w: 150, tooltip: 'The eviction pointer. It walks the buffer ring; each pass decrements usage_count. A buffer with usage_count 0 and no pins becomes the victim.' },
  wm: {
    label: 'work_mem',
    sublabel: 'Sort node · 4 MB',
    x: 310,
    y: 300,
    w: 170,
    h: 76,
    kind: 'memory',
    tooltip: 'Private per-operation memory. Each Sort / Hash / Materialize node in a plan may use up to work_mem (hash nodes: work_mem × hash_mem_multiplier).',
    cells: cells('live', 10),
  },
  tmp: { label: 'pgsql_tmp/', sublabel: 'temp spill files', x: 590, y: 330, w: 150, kind: 'storage', tooltip: 'When a sort or hash exceeds its memory budget, batches are spilled to temporary files under base/pgsql_tmp — orders of magnitude slower than memory.' },
  avl: { label: 'autovac launcher', sublabel: 'naptime 60s', x: 100, y: 300, w: 140, tooltip: 'The autovacuum launcher wakes every autovacuum_naptime, picks the database most in need, and asks the postmaster to start a worker.' },
  avw1: { label: 'autovac worker 1', sublabel: 'VACUUM orders', x: 310, y: 300, w: 150, tooltip: 'An autovacuum worker processes one table at a time, collecting dead TIDs into maintenance memory before cleaning indexes and heap.' },
  avw2: { label: 'autovac worker 2', sublabel: 'ANALYZE events', x: 310, y: 395, w: 150, tooltip: 'Workers run concurrently up to autovacuum_max_workers. They share autovacuum_vacuum_cost_limit, so more workers ≠ faster vacuum.' },
  mwm: {
    label: 'maintenance_work_mem',
    sublabel: 'dead-TID store (TidStore)',
    x: 580,
    y: 330,
    w: 210,
    h: 76,
    kind: 'memory',
    tooltip: 'Memory used by VACUUM to remember dead tuple IDs. Since PG 17 it is a compact radix-tree TidStore, so 1 GB holds far more TIDs than the old 6-byte array.',
    cells: cells('dead', 7, 'empty', 5),
  },
  orders: { label: 'orders', sublabel: '18% dead tuples', x: 590, y: 220, w: 130, kind: 'page', tooltip: 'A busy table crossing autovacuum_vacuum_threshold + scale_factor × reltuples, so it is queued for vacuum.' },
  aioq: { label: 'AIO submission queue', sublabel: 'depth 61', x: 330, y: 200, w: 176, kind: 'memory', tooltip: 'Backends no longer block on read(): they stage I/O handles in shared memory and continue. Workers (or io_uring) complete them.', isPg19: false, cells: cells('pinned', 9, 'empty', 3) },
  iow1: { label: 'io worker 1', sublabel: 'min pool', x: 590, y: 60, w: 120, tooltip: 'One of the io_min_workers always-on I/O workers performing preadv/pwritev on behalf of backends.', isPg19: true },
  iow2: { label: 'io worker 2', sublabel: 'min pool', x: 590, y: 130, w: 120, tooltip: 'Second baseline worker (io_min_workers = 2).', isPg19: true },
  iow3: { label: 'io worker 3', sublabel: 'scaled up', x: 590, y: 200, w: 120, tooltip: 'Launched automatically because the submission queue stayed deep. PG 19 grows the pool on demand up to io_max_workers.', isPg19: true },
  iow4: { label: 'io worker 4', sublabel: 'scaled up', x: 590, y: 270, w: 120, tooltip: 'Another on-demand worker. When the queue drains, idle workers above io_min_workers exit after io_worker_idle_timeout.', isPg19: true },
  iow5: { label: 'io worker 5…8', sublabel: 'headroom', x: 590, y: 340, w: 120, tooltip: 'Capacity reserved up to io_max_workers. Not running until queue pressure requires it.', isPg19: true },
  ctrl: { label: 'pool controller', sublabel: 'io_min → io_max', x: 330, y: 330, w: 160, kind: 'config', isPg19: true, tooltip: 'PG 19 logic in the postmaster that watches queue depth and launches/retires I/O workers between io_min_workers and io_max_workers.' },
  disk: { label: 'NVMe / EBS', sublabel: 'data files', x: 740, y: 200, w: 100, kind: 'storage', tooltip: 'The underlying block device. AIO keeps more requests in flight, which matters most on high-latency cloud volumes.' },
  vAios: { label: 'pg_aios', sublabel: 'in-flight AIO handles', x: 140, y: 80, w: 170, kind: 'config', tooltip: 'System view listing every AIO handle currently in use: owning pid, operation, target relation, block and state.' },
  vIo: { label: 'pg_stat_io', sublabel: 'reads/writes/hits', x: 140, y: 190, w: 170, kind: 'config', tooltip: 'Cumulative I/O counters by backend_type, object and context. Shows who performs reads, writes, extends and fsyncs.' },
  vBc: { label: 'pg_buffercache', sublabel: 'usage & dirtiness', x: 140, y: 300, w: 170, kind: 'config', tooltip: 'Extension exposing each shared buffer: relation, usagecount, isdirty, pinning_backends. Summary functions avoid scanning all buffers.' },
  vAct: { label: 'pg_stat_activity', sublabel: 'wait_event IO:*', x: 140, y: 400, w: 170, kind: 'config', tooltip: 'Live sessions with wait_event_type/wait_event. IO:AioIoCompletion or IO:DataFileRead waits point to storage pressure.' },
  dash: { label: 'DBA dashboard', sublabel: 'memory pressure', x: 600, y: 240, w: 170, h: 70, kind: 'external', tooltip: 'Correlate buffer hit ratio, temp bytes, AIO queue depth and I/O worker count to decide whether to add RAM, tune work_mem or raise io_max_workers.' },
};

export const mod01: DbaModule = {
  id: 'mod01',
  slug: 'server-architecture-memory-aio',
  part: 'core-pg19',
  number: 1,
  title: 'Server Architecture, Memory & PG 19 Auto-Scaling Async I/O',
  subtitle: 'How the postmaster forks backends, how shared and private memory are carved up, and how PostgreSQL 19 scales its asynchronous I/O worker pool on demand.',
  docsReference: 'Official Docs Ch. 18, 19, 51, 66',
  pg19Highlights: ['io_min_workers / io_max_workers auto-scaling', 'pg_aios + pg_stat_io AIO diagnostics'],
  steps: [
    {
      stepNumber: 1,
      title: 'Postmaster & Client Fork/Backend Model',
      summary:
        'The postmaster listens on port 5432. For every new connection it calls fork(), creating a dedicated backend process that inherits the shared-memory mapping. Auxiliary processes (checkpointer, background writer, WAL writer, autovacuum launcher) are also children of the postmaster. One crashed backend forces a cluster-wide shared-memory reset, which is why OOM-killer tuning matters.',
      diagram: diagram({
        nodes: pickNodes(N, { psql: 'active', app: 'active', pm: 'primary', be1: 'healthy', be2: 'active', sb: 'healthy', bgw: 'idle', ckpt: 'idle', walw: 'idle', heap: 'healthy' }),
        edges: [
          edge('psql', 'pm', { label: 'StartupMessage', animated: true, tone: 'cyan' }),
          edge('app', 'pm', { animated: true, tone: 'cyan' }),
          edge('pm', 'be1', { label: 'fork()', tone: 'emerald' }),
          edge('pm', 'be2', { label: 'fork()', tone: 'emerald', dashed: true }),
          edge('be1', 'sb', { tone: 'neutral' }),
          edge('be2', 'sb', { tone: 'neutral' }),
          edge('pm', 'bgw', { dashed: true }),
          edge('pm', 'ckpt', { dashed: true }),
          edge('pm', 'walw', { dashed: true }),
          edge('ckpt', 'heap', { tone: 'amber' }),
        ],
        packets: [
          packet('Query', 'psql', 'pm', 'connect', { duration: 1.6 }),
          packet('XID', 'pm', 'be2', 'fork pid 4122', { delay: 0.9, duration: 1.6 }),
          packet('Query', 'be1', 'sb', 'SELECT', { delay: 0.4, duration: 1.8 }),
        ],
        callouts: [callout(40, 395, 'Process-per-connection: ~5–10 MB private RSS per idle backend. Use a pooler beyond a few hundred clients.', 'info', 250)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'List every server process by type',
        code: `-- Who is running inside the cluster right now?
SELECT pid, backend_type, state, wait_event_type, wait_event,
       backend_start::time(0) AS started
FROM   pg_stat_activity
ORDER  BY backend_type, pid;`,
      },
      terminalOutput: `postgres=# SELECT pid, backend_type, state, wait_event_type, wait_event, backend_start::time(0) AS started FROM pg_stat_activity ORDER BY backend_type, pid;
 pid  |         backend_type         | state  | wait_event_type |     wait_event      | started
------+------------------------------+--------+-----------------+---------------------+----------
 4126 | autovacuum launcher          |        | Activity        | AutovacuumMain      | 09:14:02
 4123 | background writer            |        | Activity        | BgwriterHibernate   | 09:14:02
 4122 | checkpointer                 |        | Activity        | CheckpointerMain    | 09:14:02
 4121 | client backend               | active |                 |                     | 09:31:55
 4130 | client backend               | idle   | Client          | ClientRead          | 09:32:10
 4124 | io worker                    |        | Activity        | IoWorkerMain        | 09:14:02
 4125 | io worker                    |        | Activity        | IoWorkerMain        | 09:14:02
 4127 | logical replication launcher |        | Activity        | LogicalLauncherMain | 09:14:02
 4128 | walwriter                    |        | Activity        | WalWriterMain       | 09:14:02
(9 rows)

$ ps -o pid,ppid,rss,cmd --ppid 4120
  PID  PPID   RSS CMD
 4121  4120  9852 postgres: app orders 10.0.4.17(51234) SELECT
 4122  4120 12044 postgres: checkpointer
 4123  4120  6120 postgres: background writer`,
      dbaNotes: {
        productionTip:
          'Set the postmaster OOM score to -1000 (systemd OOMScoreAdjust=-1000) and let backends inherit 0 via PG_OOM_ADJUST_VALUE; if the kernel kills a backend instead, the postmaster survives and recovers automatically.',
        pitfallWarning:
          'Raising max_connections to 2000 "just in case" bloats lock tables and per-backend snapshots. Idle connections still cost memory and make GetSnapshotData slower; pool them instead.',
        keyParameters: [
          { name: 'max_connections', defaultVal: '100', recommendedVal: '200–500 (+ PgBouncer)', description: 'Hard cap on client backends. Requires restart. Sizing affects shared memory for locks and PGPROC slots.' },
          { name: 'superuser_reserved_connections', defaultVal: '3', recommendedVal: '3–5', description: 'Slots only superusers can use, so a DBA can still log in when the application exhausts connections.' },
          { name: 'reserved_connections', defaultVal: '0', recommendedVal: '2–5', description: 'Slots for roles with pg_use_reserved_connections (monitoring agents, ops tooling).' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'Shared Buffers & Clock-Sweep Eviction',
      summary:
        'A backend needing a page first hashes (relfilenode, fork, block) into the buffer mapping table. On a miss it must find a victim slot: the clock-sweep hand circles the buffer array decrementing usage_count (max 5) and evicts the first unpinned buffer at 0. If the victim is dirty, it must be written out first — the background writer tries to make sure that rarely happens on the critical path.',
      diagram: diagram({
        nodes: pickNodes(N, {
          be1: 'active',
          be2: 'healthy',
          sb: { state: 'active', cells: cells('hot', 3, 'clean', 2, 'pinned', 1, 'dirty', 2, 'clean', 2, 'empty', 2) },
          clock: 'active',
          bgw: { state: 'healthy', x: 420, y: 330 },
          heap: { state: 'healthy', x: 680, y: 360 },
          pm: 'idle',
        }),
        edges: [
          edge('be1', 'sb', { label: 'BufferAlloc()', tone: 'cyan', animated: true }),
          edge('clock', 'sb', { label: 'usage_count--', tone: 'amber', dashed: true }),
          edge('heap', 'sb', { label: 'read 8KB', tone: 'emerald' }),
          edge('bgw', 'heap', { label: 'write dirty', tone: 'amber' }),
          edge('be2', 'sb', { tone: 'neutral' }),
        ],
        packets: [
          packet('Row', 'heap', 'sb', 'blk 4711', { duration: 1.8 }),
          packet('Checkpoint', 'clock', 'sb', 'sweep', { delay: 0.5, duration: 1.4 }),
          packet('WAL', 'bgw', 'heap', 'dirty→clean', { delay: 1.2, duration: 1.8 }),
        ],
        callouts: [
          callout(30, 390, 'Hit ratio < 99% on OLTP usually means shared_buffers or RAM is too small for the hot set.', 'warn', 240),
          callout(500, 18, 'Hot pages climb to usage_count 5 and survive several sweeps.', 'info', 220),
        ],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Inspect usage_count distribution with pg_buffercache',
        code: `CREATE EXTENSION IF NOT EXISTS pg_buffercache;

SELECT usagecount,
       count(*)                          AS buffers,
       count(*) FILTER (WHERE isdirty)   AS dirty,
       pg_size_pretty(count(*) * 8192)   AS size
FROM   pg_buffercache
GROUP  BY usagecount
ORDER  BY usagecount NULLS FIRST;`,
      },
      terminalOutput: `postgres=# CREATE EXTENSION IF NOT EXISTS pg_buffercache;
CREATE EXTENSION
postgres=# SELECT usagecount, count(*) AS buffers, ... GROUP BY usagecount ORDER BY usagecount NULLS FIRST;
 usagecount | buffers | dirty  |  size
------------+---------+--------+---------
            |   41210 |      0 | 322 MB
          0 |   18877 |    912 | 147 MB
          1 |  201544 |  10230 | 1575 MB
          2 |  166021 |   7712 | 1297 MB
          3 |  120380 |   4410 | 940 MB
          4 |   97211 |   2205 | 759 MB
          5 |  403333 |  31877 | 3151 MB
(7 rows)

postgres=# SELECT round(100.0 * blks_hit / nullif(blks_hit + blks_read, 0), 2) AS hit_pct FROM pg_stat_database WHERE datname = 'orders';
 hit_pct
---------
   99.31
(1 row)`,
      dbaNotes: {
        productionTip:
          'Start shared_buffers at ~25% of RAM on a dedicated server and enable huge_pages = on (with vm.nr_hugepages sized from SHOW shared_memory_size_in_huge_pages) to cut page-table overhead and TLB misses.',
        pitfallWarning:
          'Going above ~40% of RAM often hurts: pages get double-cached in the OS page cache, and checkpoints must flush a much larger dirty set, causing I/O spikes.',
        keyParameters: [
          { name: 'shared_buffers', defaultVal: '128MB', recommendedVal: '25% of RAM', description: 'Size of the shared page cache. Restart required.' },
          { name: 'huge_pages', defaultVal: 'try', recommendedVal: 'on', description: 'Use 2MB pages for shared memory. "on" fails fast if the OS is not configured, avoiding silent fallback.' },
          { name: 'effective_cache_size', defaultVal: '4GB', recommendedVal: '50–75% of RAM', description: 'Planner hint for shared_buffers + OS cache. Allocates nothing; influences index-scan costing.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'work_mem Sorts/Hashes vs. Temp Disk Spill',
      summary:
        'work_mem is private to each backend and is granted per plan node, not per query. A query with three sorts and two hash joins can use 3×work_mem + 2×(work_mem × hash_mem_multiplier). When the input does not fit, the executor switches to an external merge sort or batched hash join and writes temp files to pgsql_tmp — easy to see with EXPLAIN (ANALYZE, BUFFERS).',
      diagram: diagram({
        nodes: pickNodes(N, {
          be1: 'active',
          wm: { state: 'dirty', cells: cells('live', 10) },
          tmp: 'dirty',
          sb: { state: 'healthy', y: 95 },
          heap: { state: 'healthy', x: 700, y: 210 },
          app: { state: 'active', y: 175 },
        }),
        edges: [
          edge('app', 'be1', { label: 'ORDER BY total', tone: 'cyan', animated: true }),
          edge('be1', 'wm', { label: 'Sort node', tone: 'amber' }),
          edge('wm', 'tmp', { label: 'spill 98 MB', tone: 'rose', animated: true }),
          edge('heap', 'sb', { tone: 'neutral' }),
          edge('sb', 'be1', { label: 'SeqScan', tone: 'neutral' }),
        ],
        packets: [
          packet('Row', 'sb', 'be1', '2.4M rows', { duration: 1.8 }),
          packet('Row', 'be1', 'wm', 'sort run', { delay: 0.6, duration: 1.4 }),
          packet('AIO', 'wm', 'tmp', 'tape write', { delay: 1.1, duration: 1.6 }),
        ],
        callouts: [callout(440, 400, 'external merge Disk: 100352kB → raise work_mem for this query only.', 'danger', 300)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Detect and fix a temp-file spill',
        code: `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, sum(total)
FROM   orders
GROUP  BY customer_id
ORDER  BY 2 DESC;

-- Scope the fix to this transaction only
BEGIN;
SET LOCAL work_mem = '256MB';
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) SELECT customer_id, sum(total)
FROM orders GROUP BY customer_id ORDER BY 2 DESC;
COMMIT;`,
      },
      terminalOutput: `                                   QUERY PLAN
--------------------------------------------------------------------------------
 Sort (actual time=3121.442..3398.017 rows=1250000.00 loops=1)
   Sort Key: (sum(total)) DESC
   Sort Method: external merge  Disk: 100352kB
   Buffers: shared hit=4110 read=88123, temp read=12544 written=12571
   ->  HashAggregate (actual time=1688.201..2522.907 rows=1250000.00 loops=1)
         Group Key: customer_id
         Batches: 21  Memory Usage: 8241kB  Disk Usage: 141272kB
         ->  Seq Scan on orders (actual time=0.019..402.118 rows=24000000.00 loops=1)
 Planning Time: 0.211 ms
 Execution Time: 3471.873 ms

SET
                                   QUERY PLAN
--------------------------------------------------------------------------------
 Sort (actual time=1201.877..1288.420 rows=1250000.00 loops=1)
   Sort Method: quicksort  Memory: 98113kB
   ->  HashAggregate (actual time=902.330..1064.551 rows=1250000.00 loops=1)
         Batches: 1  Memory Usage: 155665kB
 Execution Time: 1322.904 ms
COMMIT`,
      dbaNotes: {
        productionTip:
          'Set log_temp_files = 0 (or a threshold like 10MB) and watch pg_stat_database.temp_bytes. Raise work_mem per role (ALTER ROLE reporting SET work_mem = \'256MB\') for analytic users instead of globally.',
        pitfallWarning:
          'Global work_mem = 1GB with 300 connections and multi-node plans can request hundreds of GB under load, triggering the OOM killer. Budget: RAM × 0.25 / (max_connections × ~3).',
        keyParameters: [
          { name: 'work_mem', defaultVal: '4MB', recommendedVal: '16–64MB OLTP', description: 'Per sort/hash node memory before spilling to disk.' },
          { name: 'hash_mem_multiplier', defaultVal: '2.0', recommendedVal: '2.0–4.0', description: 'Multiplier applied to work_mem for hash-based nodes (Hash Join, HashAggregate).' },
          { name: 'log_temp_files', defaultVal: '-1', recommendedVal: '10MB', description: 'Logs every temp file larger than the threshold with the statement that created it.' },
          { name: 'temp_file_limit', defaultVal: '-1', recommendedVal: '20–50GB', description: 'Per-session cap on temp disk usage; protects the volume from runaway queries.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'maintenance_work_mem & Autovacuum Launcher',
      summary:
        'The autovacuum launcher wakes every autovacuum_naptime and asks the postmaster to fork workers for tables whose dead tuples exceed threshold + scale_factor × reltuples. Each worker scans the heap, stores dead TIDs in a TidStore bounded by autovacuum_work_mem (falls back to maintenance_work_mem), then sweeps every index once per memory fill. Too little memory means multiple index passes.',
      diagram: diagram({
        nodes: pickNodes(N, {
          pm: { state: 'healthy', x: 100, y: 80 },
          avl: { state: 'active', x: 100, y: 200 },
          avw1: { state: 'active', x: 330, y: 150 },
          avw2: { state: 'healthy', x: 330, y: 280 },
          orders: 'dirty',
          mwm: { state: 'dirty', cells: cells('dead', 9, 'empty', 3) },
          heap: { state: 'healthy', x: 680, y: 95 },
        }),
        edges: [
          edge('avl', 'pm', { label: 'start worker', tone: 'cyan', dashed: true }),
          edge('pm', 'avw1', { label: 'fork()', tone: 'emerald' }),
          edge('pm', 'avw2', { tone: 'emerald', dashed: true }),
          edge('avw1', 'orders', { label: 'heap scan', tone: 'amber', animated: true }),
          edge('orders', 'mwm', { label: 'dead TIDs', tone: 'rose' }),
          edge('heap', 'orders', { tone: 'neutral' }),
        ],
        packets: [
          packet('Heartbeat', 'avl', 'pm', 'naptime', { duration: 1.5 }),
          packet('XID', 'avw1', 'orders', 'scan blk', { delay: 0.6, duration: 1.6 }),
          packet('Row', 'orders', 'mwm', '(12,7) dead', { delay: 1.1, duration: 1.5 }),
        ],
        callouts: [callout(30, 370, 'index_vacuum_count > 1 in pg_stat_progress_vacuum ⇒ raise autovacuum_work_mem.', 'warn', 260)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Watch autovacuum workers and their memory passes',
        code: `SELECT p.pid, p.relid::regclass AS table_name, p.phase,
       p.heap_blks_scanned, p.heap_blks_total,
       p.index_vacuum_count,
       pg_size_pretty(p.dead_tuple_bytes)     AS dead_tid_mem,
       pg_size_pretty(p.max_dead_tuple_bytes) AS mem_limit
FROM   pg_stat_progress_vacuum p;

ALTER TABLE orders SET (autovacuum_vacuum_scale_factor = 0.02,
                        autovacuum_vacuum_cost_limit   = 2000);`,
      },
      terminalOutput: `postgres=# SELECT p.pid, p.relid::regclass AS table_name, p.phase, ... FROM pg_stat_progress_vacuum p;
  pid  | table_name |       phase       | heap_blks_scanned | heap_blks_total | index_vacuum_count | dead_tid_mem | mem_limit
-------+------------+-------------------+-------------------+-----------------+--------------------+--------------+-----------
 51877 | orders     | vacuuming indexes |            612004 |         1903114 |                  1 | 63 MB        | 64 MB
 51902 | events     | scanning heap     |             88120 |          410022 |                  0 | 3112 kB      | 64 MB
(2 rows)

postgres=# ALTER TABLE orders SET (autovacuum_vacuum_scale_factor = 0.02, autovacuum_vacuum_cost_limit = 2000);
ALTER TABLE
2026-12-16 09:41:07.118 UTC [51877] LOG:  automatic vacuum of table "orders.public.orders": index scans: 2
	pages: 0 removed, 1903114 remain, 1903114 scanned (100.00% of total)
	tuples: 8812301 removed, 41022871 remain, 0 are dead but not yet removable
	avg read rate: 92.114 MB/s, avg write rate: 41.207 MB/s`,
      dbaNotes: {
        productionTip:
          'For large OLTP tables use per-table scale factors (0.01–0.05) rather than lowering the global setting, and set autovacuum_work_mem = 1GB so each worker finishes in a single index pass.',
        pitfallWarning:
          'Raising autovacuum_max_workers without raising autovacuum_vacuum_cost_limit just splits the same I/O budget across more workers — each one gets slower.',
        keyParameters: [
          { name: 'maintenance_work_mem', defaultVal: '64MB', recommendedVal: '1–2GB', description: 'Memory for VACUUM, CREATE INDEX, ALTER TABLE ADD FOREIGN KEY.' },
          { name: 'autovacuum_work_mem', defaultVal: '-1', recommendedVal: '512MB–1GB', description: 'Per-autovacuum-worker cap for the dead-TID store (-1 = use maintenance_work_mem).' },
          { name: 'autovacuum_max_workers', defaultVal: '3', recommendedVal: '5–10', description: 'Concurrent workers; since PG 18 changeable at reload up to autovacuum_worker_slots.' },
          { name: 'autovacuum_vacuum_cost_limit', defaultVal: '-1 (=200)', recommendedVal: '1000–4000 on SSD', description: 'Shared I/O cost budget across all workers before they sleep autovacuum_vacuum_cost_delay.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'Auto-Scaling Asynchronous I/O (io_method = worker)',
      summary:
        'With io_method = worker, backends stage read/write requests as AIO handles in shared memory and keep executing (read streams prefetch ahead). A pool of I/O worker processes performs the actual syscalls. In PostgreSQL 19 the pool is elastic: it starts with io_min_workers, the postmaster launches more workers while the submission queue stays deep (up to io_max_workers), and idle extras retire after a timeout.',
      isPg19New: true,
      pg19DeltaNote:
        'PG 16–17 performed synchronous, one-block-at-a-time reads (posix_fadvise hints only). PG 18 introduced AIO with io_method = worker | io_uring | sync but a fixed-size pool set by io_workers (default 3) that required careful manual sizing. PG 19 replaces the fixed pool with io_min_workers / io_max_workers, so a burst of sequential scans or VACUUM no longer queues behind three workers, and quiet servers do not keep idle workers around.',
      diagram: diagram({
        nodes: pickNodes(N, {
          be1: { state: 'active', x: 110, y: 120 },
          be2: { state: 'active', x: 110, y: 260 },
          aioq: { state: 'active', isPg19: true },
          ctrl: 'active',
          iow1: 'healthy',
          iow2: 'healthy',
          iow3: 'active',
          iow4: 'active',
          iow5: 'shadow',
          disk: 'healthy',
        }),
        edges: [
          edge('be1', 'aioq', { label: 'stage readv', tone: 'cyan', animated: true }),
          edge('be2', 'aioq', { tone: 'cyan', animated: true }),
          edge('aioq', 'iow1', { tone: 'emerald', isPg19: true }),
          edge('aioq', 'iow2', { tone: 'emerald', isPg19: true }),
          edge('aioq', 'iow3', { tone: 'emerald', isPg19: true }),
          edge('aioq', 'iow4', { tone: 'emerald', isPg19: true }),
          edge('ctrl', 'iow5', { label: 'launch on demand', tone: 'violet', dashed: true, isPg19: true }),
          edge('ctrl', 'aioq', { label: 'depth?', tone: 'violet', dashed: true, isPg19: true }),
          edge('iow3', 'disk', { tone: 'neutral' }),
          edge('iow1', 'disk', { tone: 'neutral' }),
        ],
        packets: [
          packet('AIO', 'be1', 'aioq', '16 blks', { duration: 1.4 }),
          packet('AIO', 'be2', 'aioq', '32 blks', { delay: 0.4, duration: 1.4 }),
          packet('AIO', 'aioq', 'iow3', 'preadv', { delay: 0.9, duration: 1.3, isPg19: true }),
          packet('AIO', 'aioq', 'iow4', 'preadv', { delay: 1.2, duration: 1.3, isPg19: true }),
          packet('Heartbeat', 'ctrl', 'iow5', 'scale ↑', { delay: 0.3, duration: 1.8, isPg19: true }),
        ],
        callouts: [callout(220, 395, 'Pool grows 2 → 4 under a VACUUM + seq-scan burst; extras retire when idle.', 'pg19', 300)],
      }),
      cliCommand: {
        language: 'conf',
        label: 'postgresql.conf — elastic AIO worker pool',
        code: `# --- Asynchronous I/O (PostgreSQL 19) ---
io_method = worker                 # worker | io_uring | sync (restart)
io_min_workers = 2                 # always-on baseline
io_max_workers = 8                 # ceiling under queue pressure
io_worker_idle_timeout = 60s       # retire extra idle workers
io_worker_launch_interval = 100ms  # min gap between launches
effective_io_concurrency = 32      # read-stream look-ahead per scan
maintenance_io_concurrency = 64    # look-ahead for VACUUM/ANALYZE
io_combine_limit = 256kB           # merge adjacent blocks into one I/O`,
      },
      terminalOutput: `$ sudo -u postgres psql -c "SELECT pg_reload_conf();"
 pg_reload_conf
----------------
 t
(1 row)

$ watch -n1 "psql -Atc \\"SELECT count(*) FROM pg_stat_activity WHERE backend_type = 'io worker'\\""
Every 1.0s: psql -Atc "SELECT count(*) ..."        pg19-node-1: Wed Dec 16 09:52:01 2026
2
Every 1.0s: ...                                     pg19-node-1: Wed Dec 16 09:52:07 2026
4        <- VACUUM (PARALLEL 4) + 3 seq scans saturate the queue
Every 1.0s: ...                                     pg19-node-1: Wed Dec 16 09:52:15 2026
6
Every 1.0s: ...                                     pg19-node-1: Wed Dec 16 09:54:30 2026
2        <- burst over, extra workers retired after io_worker_idle_timeout

2026-12-16 09:52:07.412 UTC [4120] LOG:  starting I/O worker 3 (submission queue depth 61)
2026-12-16 09:53:31.088 UTC [4120] LOG:  I/O worker 6 exiting after idle timeout`,
      dbaNotes: {
        productionTip:
          'On cloud block storage (EBS, Persistent Disk) with 1–3 ms latency, set io_max_workers to 8–16 and effective_io_concurrency to 32–64: AIO converts per-block latency into parallel in-flight requests. On Linux 5.1+ with local NVMe, benchmark io_method = io_uring as well.',
        pitfallWarning:
          'io_method requires a restart; io_min_workers / io_max_workers can be reloaded. Do not set io_max_workers above the device’s useful queue depth — more workers past saturation only add context switches.',
        keyParameters: [
          { name: 'io_method', defaultVal: 'worker', recommendedVal: 'worker (io_uring on tuned NVMe)', description: 'Implementation of asynchronous I/O. sync reproduces pre-PG 18 behaviour.' },
          { name: 'io_min_workers', defaultVal: '1', recommendedVal: '2–4', description: 'PG 19: minimum number of I/O worker processes kept running.' },
          { name: 'io_max_workers', defaultVal: '8', recommendedVal: '8–16', description: 'PG 19: upper bound the pool may scale to when the submission queue backs up.' },
          { name: 'effective_io_concurrency', defaultVal: '16', recommendedVal: '32–200 (SSD)', description: 'How many blocks a read stream may keep in flight ahead of the executor.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'Monitoring AIO & Memory Pressure (pg_aios, pg_buffercache)',
      summary:
        'Three views answer "is memory or I/O the bottleneck?": pg_aios shows each in-flight AIO handle, pg_stat_io breaks down reads, hits, writes and evictions by backend type, and pg_buffercache_summary() / pg_buffercache_usage_counts() show how hot and dirty the cache is without scanning every buffer. Pair them with IO:* wait events in pg_stat_activity.',
      isPg19New: true,
      pg19DeltaNote:
        'pg_aios and AIO wait events arrived with PG 18’s AIO subsystem. PG 19 adds worker-pool visibility (io worker process count that now varies over time, launch/exit log lines) so dashboards must graph the worker count instead of assuming a constant io_workers value.',
      diagram: diagram({
        nodes: pickNodes(N, {
          vAios: { state: 'active', isPg19: true },
          vIo: 'active',
          vBc: 'healthy',
          vAct: 'dirty',
          aioq: { state: 'active', x: 390, y: 110, isPg19: true },
          sb: { state: 'healthy', x: 400, y: 330, cells: cells('hot', 4, 'clean', 4, 'dirty', 2, 'pinned', 2) },
          dash: 'active',
        }),
        edges: [
          edge('aioq', 'vAios', { tone: 'emerald', isPg19: true }),
          edge('sb', 'vBc', { tone: 'cyan' }),
          edge('aioq', 'vIo', { tone: 'cyan', dashed: true }),
          edge('vAios', 'dash', { tone: 'emerald', animated: true, isPg19: true }),
          edge('vIo', 'dash', { tone: 'cyan', animated: true }),
          edge('vBc', 'dash', { tone: 'cyan', animated: true }),
          edge('vAct', 'dash', { tone: 'amber', animated: true }),
        ],
        packets: [
          packet('Metric', 'vAios', 'dash', 'inflight=61', { duration: 2, isPg19: true }),
          packet('Metric', 'vIo', 'dash', 'evictions', { delay: 0.5, duration: 2 }),
          packet('Metric', 'vBc', 'dash', 'dirty 7%', { delay: 1, duration: 2 }),
          packet('Metric', 'vAct', 'dash', 'IO waits', { delay: 1.5, duration: 2 }),
        ],
        callouts: [callout(560, 330, 'High evictions + low hit ratio ⇒ RAM. Deep AIO queue + IO waits ⇒ storage or io_max_workers.', 'info', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'AIO + buffer pressure triage queries',
        code: `-- 1. What is in flight right now?
SELECT pid, io_id, operation, state, target_desc, length, f_sync
FROM   pg_aios
ORDER  BY pid LIMIT 5;

-- 2. Who reads and evicts the most?
SELECT backend_type, object, context, reads, hits, evictions,
       round(read_time::numeric, 1) AS read_ms
FROM   pg_stat_io
WHERE  reads > 0
ORDER  BY reads DESC LIMIT 5;

-- 3. Cache shape without a full scan
SELECT * FROM pg_buffercache_summary();`,
      },
      terminalOutput: `postgres=# SELECT pid, io_id, operation, state, target_desc, length, f_sync FROM pg_aios ORDER BY pid LIMIT 5;
  pid  | io_id | operation |    state     |           target_desc            | length | f_sync
-------+-------+-----------+--------------+----------------------------------+--------+--------
 51877 |  1022 | readv     | SUBMITTED    | blocks 610016..610047 in "orders"|  32768 | f
 51877 |  1023 | readv     | SUBMITTED    | blocks 610048..610079 in "orders"|  32768 | f
 52011 |  1401 | readv     | COMPLETED_IO | blocks 88120..88135 in "events"  |  16384 | f
 52011 |  1402 | readv     | DEFINED      | blocks 88136..88151 in "events"  |  16384 | f
 52230 |  1730 | writev    | SUBMITTED    | blocks 4410..4417 in "line_items"|   8192 | f
(5 rows)

postgres=# SELECT backend_type, object, context, reads, hits, evictions, ... FROM pg_stat_io ...;
   backend_type    |    object     |  context  |  reads   |    hits    | evictions | read_ms
-------------------+---------------+-----------+----------+------------+-----------+----------
 client backend    | relation      | normal    | 18812301 | 2210012231 |   1720034 | 401220.7
 autovacuum worker | relation      | vacuum    |  4011288 |   80122011 |         0 | 122010.4
 client backend    | relation      | bulkread  |  2299100 |    1102201 |         0 |  61122.0
 io worker         | relation      | normal    |        0 |          0 |         0 |      0.0
 checkpointer      | wal           | normal    |       12 |          0 |           |      0.3
(5 rows)

postgres=# SELECT * FROM pg_buffercache_summary();
 buffers_used | buffers_unused | buffers_dirty | buffers_pinned | usagecount_avg
--------------+----------------+---------------+----------------+-------------------
      1007366 |          41210 |         57346 |             19 | 3.0122181901225
(1 row)`,
      dbaNotes: {
        productionTip:
          'Scrape pg_stat_io every 30–60 s and alert on the rate of client-backend evictions and writes: backends writing their own dirty buffers means bgwriter_lru_maxpages / shared_buffers are undersized.',
        pitfallWarning:
          'SELECT * FROM pg_buffercache on a 64 GB cache scans 8 million buffers and takes buffer-header spinlocks; prefer pg_buffercache_summary() and pg_buffercache_usage_counts() for frequent monitoring.',
        keyParameters: [
          { name: 'track_io_timing', defaultVal: 'off', recommendedVal: 'on', description: 'Collects read/write timings for pg_stat_io, EXPLAIN BUFFERS and pg_stat_statements. Cheap on modern clocks (check with pg_test_timing).' },
          { name: 'bgwriter_lru_maxpages', defaultVal: '100', recommendedVal: '400–1000', description: 'Max buffers the background writer cleans per round; raise if client backends show writes in pg_stat_io.' },
          { name: 'track_wal_io_timing', defaultVal: 'off', recommendedVal: 'on', description: 'Times WAL writes/fsyncs, exposed in pg_stat_io for object = wal.' },
        ],
      },
    },
  ],
};
