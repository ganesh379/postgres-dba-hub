import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  parent: { label: 'measurements', sublabel: 'PARTITION BY RANGE (ts)', x: 400, y: 60, w: 220, kind: 'config', tooltip: 'Partitioned (parent) table. It holds no rows itself; it routes inserts and plans queries across partitions.' },
  p10: { label: 'm_2026_10', sublabel: "FROM ('2026-10-01')", x: 130, y: 200, w: 150, h: 62, kind: 'storage', tooltip: 'Range partition for October 2026. Bounds are [inclusive, exclusive).', cells: cells('live', 8) },
  p11: { label: 'm_2026_11', sublabel: "FROM ('2026-11-01')", x: 310, y: 200, w: 150, h: 62, kind: 'storage', tooltip: 'Range partition for November 2026.', cells: cells('live', 8) },
  p12: { label: 'm_2026_12', sublabel: "FROM ('2026-12-01')", x: 490, y: 200, w: 150, h: 62, kind: 'storage', tooltip: 'Current month: hot partition receiving inserts.', cells: cells('live', 5, 'new', 3) },
  pdef: { label: 'm_default', sublabel: 'DEFAULT', x: 670, y: 200, w: 140, h: 62, kind: 'storage', tooltip: 'Catches rows matching no partition. Keep it empty: a non-empty default must be scanned when attaching new partitions.' },
  list: { label: 'customers', sublabel: 'BY LIST (region)', x: 220, y: 360, w: 180, kind: 'config', tooltip: 'List partitioning: explicit value sets per partition (EU, US, APAC).' },
  hash: { label: 'sessions', sublabel: 'BY HASH (user_id) MOD 16', x: 560, y: 360, w: 200, kind: 'config', tooltip: 'Hash partitioning spreads rows evenly across N partitions; useful for parallelism and smaller per-partition vacuum, not for pruning by range.' },
  q: { label: "WHERE ts >= '2026-12-10'", sublabel: 'static pruning', x: 130, y: 60, w: 200, kind: 'client', tooltip: 'Constant predicate: partitions are excluded at plan time.' },
  q2: { label: 'WHERE ts >= $1', sublabel: 'run-time pruning', x: 670, y: 60, w: 170, kind: 'client', tooltip: 'Parameterized query (prepared statement / nested loop parameter): pruning happens at executor startup or per rescan.' },
  stage: { label: 'm_2027_01 (staging)', sublabel: 'loaded + CHECK constraint', x: 160, y: 340, w: 200, h: 62, kind: 'storage', tooltip: 'Standalone table loaded ahead of time with a matching CHECK constraint, so ATTACH can skip the validation scan.', cells: cells('new', 8) },
  old: { label: 'm_2025_12', sublabel: 'DETACH CONCURRENTLY', x: 640, y: 340, w: 180, h: 62, kind: 'storage', tooltip: 'Old partition detached without blocking queries on the parent, then archived or dropped.', cells: cells('clean', 8) },
  row: { label: 'row 18 KB', sublabel: 'payload jsonb', x: 120, y: 120, w: 150, kind: 'page', tooltip: 'A wide row exceeding TOAST_TUPLE_THRESHOLD (~2 KB) triggers compression and possibly out-of-line storage.' },
  comp: { label: 'compression', sublabel: 'lz4 (PG 19 default)', x: 360, y: 120, w: 170, isPg19: true, tooltip: 'PG 19 defaults default_toast_compression to lz4 (when built with lz4): much faster compression/decompression than pglz with similar ratios.' },
  toast: { label: 'pg_toast_24601', sublabel: '2 KB chunks', x: 620, y: 120, w: 170, h: 62, kind: 'storage', tooltip: 'TOAST table storing out-of-line chunks (chunk_id, chunk_seq, chunk_data), indexed for fast retrieval.', cells: cells('live', 6, 'empty', 2) },
  heapt: { label: 'heap tuple', sublabel: '18-byte TOAST pointer', x: 360, y: 300, w: 170, kind: 'page', tooltip: 'Main tuple keeps a small varatt_external pointer instead of the value.' },
  reader: { label: 'SELECT payload', sublabel: 'detoast on access', x: 620, y: 300, w: 170, kind: 'client', tooltip: 'Detoasting reads the chunks and decompresses; lz4 makes this markedly cheaper.' },
  local: { label: 'local planner', sublabel: 'cost foreign scan', x: 130, y: 120, w: 160, tooltip: 'Plans joins involving foreign tables; needs good row estimates to choose join order and pushdown.' },
  fdw: { label: 'postgres_fdw', sublabel: 'server shard2', x: 400, y: 120, w: 160, tooltip: 'Foreign data wrapper translating local plan fragments into remote SQL.' },
  remote: { label: 'remote PG', sublabel: 'shard2:5432', x: 660, y: 120, w: 150, h: 60, tooltip: 'Remote server owning the data.' },
  rstats: { label: 'remote pg_statistic', sublabel: 'MCV · histogram', x: 660, y: 300, w: 180, kind: 'memory', isPg19: true, tooltip: 'PG 19: ANALYZE on a foreign table can import the remote server’s statistics instead of sampling rows over the network.', cells: cells('hot', 3, 'live', 5) },
  lstats: { label: 'local stats', sublabel: 'imported', x: 400, y: 300, w: 160, kind: 'memory', isPg19: true, tooltip: 'Imported statistics stored locally for the foreign table, giving the planner accurate estimates.', cells: cells('hot', 3, 'live', 5) },
  arr: { label: 'id = ANY($1::int[])', sublabel: 'pushed down', x: 130, y: 300, w: 180, kind: 'client', isPg19: true, tooltip: 'PG 19 pushes down array parameters in ScalarArrayOp conditions, so the remote server filters instead of shipping the whole table.' },
  fn: { label: 'pg_get_database_ddl()', sublabel: 'CREATE DATABASE …', x: 160, y: 110, w: 210, kind: 'config', isPg19: true, tooltip: 'PG 19 function returning the CREATE DATABASE statement (encoding, locale provider, template, owner, connection limit…) for a database.' },
  fnr: { label: 'pg_get_role_ddl()', sublabel: 'CREATE ROLE … ', x: 160, y: 240, w: 210, kind: 'config', isPg19: true, tooltip: 'Returns the DDL to recreate a role with its attributes (and optionally its memberships).' },
  fnt: { label: 'pg_get_tablespace_ddl()', sublabel: 'CREATE TABLESPACE …', x: 160, y: 370, w: 210, kind: 'config', isPg19: true, tooltip: 'Returns the CREATE TABLESPACE statement including location and options.' },
  cat: { label: 'system catalogs', sublabel: 'pg_database · pg_authid', x: 450, y: 240, w: 190, h: 66, kind: 'memory', tooltip: 'Source of truth the functions read from — no pg_dump binary or version matching required.', cells: cells('clean', 8) },
  git: { label: 'GitOps / drift check', sublabel: 'diff vs repo', x: 680, y: 240, w: 170, kind: 'external', tooltip: 'Compare generated DDL against declared infrastructure to detect drift.' },
};

export const mod07: DbaModule = {
  id: 'mod07',
  slug: 'partitioning-fdw-ddl',
  part: 'core-pg19',
  number: 7,
  title: 'Declarative Partitioning, postgres_fdw & DDL Internals',
  subtitle: 'Partition hierarchies and pruning, online attach/detach, TOAST with lz4, federated queries with imported statistics, and PostgreSQL 19 DDL extraction.',
  docsReference: 'Official Docs Ch. 5.11, 58, App. F',
  pg19Highlights: ['default_toast_compression = lz4', 'postgres_fdw remote stats import + array pushdown', 'pg_get_*_ddl() extraction functions'],
  steps: [
    {
      stepNumber: 1,
      title: 'Range, List & Hash Partitioning Hierarchy',
      summary:
        'Declarative partitioning splits one logical table into child tables by RANGE (time series), LIST (discrete values such as region) or HASH (even spread). Inserts are routed by the partition key; indexes, constraints and triggers created on the parent cascade to partitions. Partitions can themselves be sub-partitioned, and each has its own heap, so VACUUM, retention and bulk loads work per partition.',
      diagram: diagram({
        nodes: pickNodes(N, { parent: 'active', p10: 'healthy', p11: 'healthy', p12: 'active', pdef: 'idle', list: 'healthy', hash: 'healthy' }),
        edges: [
          edge('parent', 'p10', { tone: 'neutral' }),
          edge('parent', 'p11', { tone: 'neutral' }),
          edge('parent', 'p12', { label: 'route insert', tone: 'emerald', animated: true }),
          edge('parent', 'pdef', { tone: 'neutral', dashed: true }),
        ],
        packets: [packet('Row', 'parent', 'p12', "ts='2026-12-16'", { duration: 1.6 })],
        callouts: [callout(20, 410, 'Rule of thumb: partitions of 10–100 GB; hundreds, not tens of thousands.', 'info', 260)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Build a range-partitioned table',
        code: `CREATE TABLE measurements (
  device_id bigint      NOT NULL,
  ts        timestamptz NOT NULL,
  reading   double precision,
  PRIMARY KEY (device_id, ts)
) PARTITION BY RANGE (ts);

CREATE TABLE m_2026_12 PARTITION OF measurements
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE m_default PARTITION OF measurements DEFAULT;

CREATE INDEX ON measurements (ts);          -- cascades to every partition

SELECT relid, parentrelid, isleaf, level FROM pg_partition_tree('measurements');`,
      },
      terminalOutput: `CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE INDEX
postgres=# SELECT relid, parentrelid, isleaf, level FROM pg_partition_tree('measurements');
    relid     | parentrelid  | isleaf | level
--------------+--------------+--------+-------
 measurements |              | f      |     0
 m_2026_10    | measurements | t      |     1
 m_2026_11    | measurements | t      |     1
 m_2026_12    | measurements | t      |     1
 m_default    | measurements | t      |     1
(5 rows)`,
      dbaNotes: {
        productionTip:
          'Automate partition creation ahead of time (pg_partman or a cron job) — at least 2–3 future partitions — and alert if the DEFAULT partition ever receives rows.',
        pitfallWarning:
          'Primary keys and unique constraints must include the partition key. Thousands of partitions increase planning time and lock usage (each touched partition takes a lock).',
        keyParameters: [
          { name: 'enable_partitionwise_join', defaultVal: 'off', recommendedVal: 'on for equi-partitioned joins', description: 'Join matching partitions pairwise.' },
          { name: 'enable_partitionwise_aggregate', defaultVal: 'off', recommendedVal: 'on for analytics', description: 'Aggregate per partition before combining.' },
          { name: 'max_locks_per_transaction', defaultVal: '128 (PG 19)', recommendedVal: '≥ partitions touched', description: 'Each partition accessed takes a lock slot.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'Static & Run-Time Partition Pruning (enable_partition_pruning)',
      summary:
        'With a constant predicate on the partition key, the planner excludes non-matching partitions at plan time (static pruning). For parameters only known at execution — prepared statements with generic plans, nested-loop inner sides, subqueries — the executor prunes at startup or on each rescan (run-time pruning), visible in EXPLAIN as "Subplans Removed".',
      diagram: diagram({
        nodes: pickNodes(N, {
          q: 'active',
          q2: 'active',
          parent: 'healthy',
          p10: 'idle',
          p11: 'idle',
          p12: 'active',
          pdef: 'idle',
        }),
        edges: [
          edge('q', 'parent', { tone: 'cyan' }),
          edge('q2', 'parent', { tone: 'cyan', dashed: true }),
          edge('parent', 'p12', { label: 'scanned', tone: 'emerald', animated: true }),
          edge('parent', 'p10', { label: 'pruned', tone: 'neutral', dashed: true }),
          edge('parent', 'p11', { label: 'pruned', tone: 'neutral', dashed: true }),
        ],
        packets: [packet('Query', 'q', 'parent', 'plan', { duration: 1.2 }), packet('Row', 'parent', 'p12', 'scan', { delay: 0.6, duration: 1.4 })],
        callouts: [callout(220, 330, 'Pruning only works if WHERE references the partition key without wrapping it in a function.', 'warn', 330)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'See static and run-time pruning in EXPLAIN',
        code: `EXPLAIN (COSTS OFF)
SELECT count(*) FROM measurements WHERE ts >= '2026-12-10';

PREPARE recent(timestamptz) AS
  SELECT count(*) FROM measurements WHERE ts >= $1;
SET plan_cache_mode = force_generic_plan;
EXPLAIN (ANALYZE, COSTS OFF) EXECUTE recent('2026-12-10');`,
      },
      terminalOutput: `                            QUERY PLAN
-------------------------------------------------------------------
 Aggregate
   ->  Append
         ->  Index Only Scan using m_2026_12_ts_idx on m_2026_12 measurements_1
               Index Cond: (ts >= '2026-12-10 00:00:00+00'::timestamp with time zone)
         ->  Seq Scan on m_default measurements_2
               Filter: (ts >= '2026-12-10 00:00:00+00'::timestamp with time zone)
(6 rows)

                            QUERY PLAN
-------------------------------------------------------------------
 Aggregate (actual time=118.402..118.403 rows=1.00 loops=1)
   ->  Append (actual time=0.021..101.877 rows=5184000.00 loops=1)
         Subplans Removed: 2
         ->  Index Only Scan using m_2026_12_ts_idx on m_2026_12 measurements_1 (actual ...)
               Index Cond: (ts >= $1)
         ->  Seq Scan on m_default measurements_2 (actual time=0.004..0.004 rows=0.00 loops=1)
               Filter: (ts >= $1)
 Execution Time: 118.511 ms`,
      dbaNotes: {
        productionTip:
          'Write predicates as ts >= $start AND ts < $end on the raw column. Avoid date_trunc(ts) = … or casts on the key — they defeat pruning and scan every partition.',
        pitfallWarning:
          'The DEFAULT partition can never be pruned for open-ended ranges, as the plan above shows. Keep it empty or drop it once partition maintenance is automated.',
        keyParameters: [
          { name: 'enable_partition_pruning', defaultVal: 'on', recommendedVal: 'on', description: 'Master switch for plan-time and run-time pruning.' },
          { name: 'plan_cache_mode', defaultVal: 'auto', recommendedVal: 'auto', description: 'Generic plans rely on run-time pruning; custom plans prune statically.' },
          { name: 'constraint_exclusion', defaultVal: 'partition', recommendedVal: 'partition', description: 'Legacy CHECK-based exclusion for inheritance; not used by declarative pruning.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Zero-Downtime ATTACH / DETACH PARTITION CONCURRENTLY',
      summary:
        'Load next month’s data into a standalone table, add a CHECK constraint matching the partition bound, then ATTACH PARTITION: it takes only SHARE UPDATE EXCLUSIVE on the parent and skips the validation scan because the constraint proves the bound. To retire old data, DETACH PARTITION … CONCURRENTLY runs in two transactions without blocking queries on the parent.',
      diagram: diagram({
        nodes: pickNodes(N, {
          parent: 'active',
          p11: { state: 'healthy', x: 220, y: 200 },
          p12: { state: 'healthy', x: 400, y: 200 },
          stage: 'shadow',
          old: 'dirty',
          pdef: { state: 'idle', x: 640, y: 200 },
        }),
        edges: [
          edge('stage', 'parent', { label: 'ATTACH (ShareUpdateExcl)', tone: 'emerald', animated: true }),
          edge('parent', 'old', { label: 'DETACH CONCURRENTLY', tone: 'amber', dashed: true }),
          edge('parent', 'p11', { tone: 'neutral' }),
          edge('parent', 'p12', { tone: 'neutral' }),
          edge('parent', 'pdef', { tone: 'neutral', dashed: true }),
        ],
        packets: [packet('Lock', 'stage', 'parent', 'attach', { duration: 1.5 }), packet('Lock', 'parent', 'old', 'detach', { delay: 0.8, duration: 1.5 })],
        callouts: [callout(300, 395, 'No ACCESS EXCLUSIVE on the parent: inserts and queries keep flowing.', 'success', 240)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Online partition rotation',
        code: `CREATE TABLE m_2027_01 (LIKE measurements INCLUDING DEFAULTS);
-- bulk load …
ALTER TABLE m_2027_01 ADD CONSTRAINT m_2027_01_bound
  CHECK (ts >= '2027-01-01' AND ts < '2027-02-01');

SET lock_timeout = '3s';
ALTER TABLE measurements ATTACH PARTITION m_2027_01
  FOR VALUES FROM ('2027-01-01') TO ('2027-02-01');
ALTER TABLE m_2027_01 DROP CONSTRAINT m_2027_01_bound;   -- now redundant

ALTER TABLE measurements DETACH PARTITION m_2025_12 CONCURRENTLY;`,
      },
      terminalOutput: `CREATE TABLE
COPY 2678400
ALTER TABLE
SET
postgres=# ALTER TABLE measurements ATTACH PARTITION m_2027_01 FOR VALUES FROM ('2027-01-01') TO ('2027-02-01');
ALTER TABLE
Time: 41.207 ms
postgres=# ALTER TABLE m_2027_01 DROP CONSTRAINT m_2027_01_bound;
ALTER TABLE
postgres=# ALTER TABLE measurements DETACH PARTITION m_2025_12 CONCURRENTLY;
ALTER TABLE
Time: 1204.880 ms`,
      dbaNotes: {
        productionTip:
          'Create indexes on the staging table before ATTACH that match the parent’s partitioned indexes — they are adopted automatically, so ATTACH does not build them under lock.',
        pitfallWarning:
          'DETACH … CONCURRENTLY cannot run inside a transaction block and is not allowed when a DEFAULT partition exists. If interrupted, finish it with ALTER TABLE … DETACH PARTITION … FINALIZE.',
        keyParameters: [
          { name: 'lock_timeout', defaultVal: '0', recommendedVal: '3s', description: 'Prevents ATTACH from queueing behind long transactions.' },
          { name: 'maintenance_work_mem', defaultVal: '64MB', recommendedVal: '1GB', description: 'Speeds index builds on the staging table.' },
          { name: 'pg_partman retention', defaultVal: 'n/a', recommendedVal: 'detach + archive', description: 'Typical automation for create/detach cycles.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'TOAST Storage & lz4 Default TOAST Compression',
      summary:
        'Rows must fit in an 8KB page, so values larger than about 2 KB are first compressed and, if still too large, sliced into ~2 KB chunks in the table’s TOAST relation; the heap tuple keeps an 18-byte pointer. Queries that do not reference the column never touch TOAST. PostgreSQL 19 makes lz4 the default compression method, cutting compression and detoast CPU substantially.',
      isPg19New: true,
      pg19DeltaNote:
        'PG 14 added lz4 as an option but default_toast_compression stayed pglz through PG 18, so most clusters never benefited unless a DBA changed it. PG 19 switches the default to lz4 (on builds with lz4 support). Existing values are not rewritten — only newly stored values use lz4 — and mixed methods coexist safely.',
      diagram: diagram({
        nodes: pickNodes(N, { row: 'active', comp: 'active', toast: 'healthy', heapt: 'healthy', reader: 'active' }),
        edges: [
          edge('row', 'comp', { label: '> 2 KB', tone: 'amber' }),
          edge('comp', 'toast', { label: 'chunks', tone: 'emerald', animated: true, isPg19: true }),
          edge('comp', 'heapt', { label: 'pointer', tone: 'cyan' }),
          edge('reader', 'toast', { label: 'detoast', tone: 'cyan', dashed: true }),
          edge('heapt', 'reader', { tone: 'neutral' }),
        ],
        packets: [
          packet('Row', 'row', 'comp', '18 KB', { duration: 1.3 }),
          packet('Row', 'comp', 'toast', 'lz4 6 KB', { delay: 0.6, duration: 1.4, isPg19: true }),
          packet('Row', 'toast', 'reader', 'decompress', { delay: 1.3, duration: 1.4 }),
        ],
        callouts: [callout(20, 380, 'lz4: ~5–10× faster than pglz to compress, ~3× faster to decompress.', 'pg19', 280)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Inspect TOAST usage and compression method',
        code: `SHOW default_toast_compression;

SELECT c.relname, t.relname AS toast_table,
       pg_size_pretty(pg_relation_size(c.oid))           AS heap,
       pg_size_pretty(pg_relation_size(c.reltoastrelid)) AS toast
FROM   pg_class c JOIN pg_class t ON t.oid = c.reltoastrelid
WHERE  c.relname = 'events';

SELECT pg_column_compression(payload) AS method, count(*)
FROM   events GROUP BY 1;

ALTER TABLE events ALTER COLUMN payload SET COMPRESSION lz4;   -- explicit per column`,
      },
      terminalOutput: `postgres=# SHOW default_toast_compression;
 default_toast_compression
---------------------------
 lz4
(1 row)

postgres=# SELECT c.relname, t.relname AS toast_table, ... WHERE c.relname = 'events';
 relname |   toast_table   |  heap  | toast
---------+-----------------+--------+-------
 events  | pg_toast_24601  | 212 GB | 640 GB
(1 row)

postgres=# SELECT pg_column_compression(payload) AS method, count(*) FROM events GROUP BY 1;
 method |   count
--------+-----------
 pglz   | 811220877
 lz4    |  41002210
        | 120334001
(3 rows)`,
      dbaNotes: {
        productionTip:
          'After upgrading, only new writes use lz4. To convert hot historical data, rewrite it gradually (e.g. per partition with REPACK or INSERT … SELECT into a new partition) rather than one massive UPDATE.',
        pitfallWarning:
          'Logical replicas or pg_dump restores into a server built without lz4 cannot store lz4 values; verify all targets (including older major versions used for rollback) support lz4.',
        keyParameters: [
          { name: 'default_toast_compression', defaultVal: 'lz4 (PG 19; pglz before)', recommendedVal: 'lz4', description: 'Compression method for newly TOASTed values.' },
          { name: 'toast_tuple_target', defaultVal: '2032', recommendedVal: 'default', description: 'Per-table threshold at which compression/out-of-line storage starts.' },
          { name: 'column STORAGE', defaultVal: 'EXTENDED', recommendedVal: 'EXTERNAL for pre-compressed blobs', description: 'EXTERNAL skips compression; MAIN prefers inline.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'postgres_fdw Remote Statistics Import & Array Pushdown',
      summary:
        'postgres_fdw lets one cluster query tables on another. Good plans need good estimates: in PostgreSQL 19, ANALYZE on a foreign table can import the remote server’s pg_statistic data directly (server/table option) instead of pulling a row sample over the network. PG 19 also pushes down conditions with array parameters such as id = ANY($1), so batched lookups are filtered remotely.',
      isPg19New: true,
      pg19DeltaNote:
        'In PG 16–18, ANALYZE on a foreign table sampled rows across the network (slow, approximate), or you set use_remote_estimate and paid an extra EXPLAIN round-trip per planning. Array-parameter conditions were often evaluated locally, shipping whole tables. PG 19 imports remote statistics and pushes ScalarArrayOp with parameters to the remote side.',
      diagram: diagram({
        nodes: pickNodes(N, { local: 'active', fdw: 'active', remote: 'healthy', rstats: 'active', lstats: 'active', arr: 'active' }),
        edges: [
          edge('local', 'fdw', { tone: 'cyan' }),
          edge('fdw', 'remote', { label: 'WHERE id = ANY($1)', tone: 'emerald', animated: true, isPg19: true }),
          edge('rstats', 'lstats', { label: 'import_stats', tone: 'violet', animated: true, isPg19: true }),
          edge('lstats', 'local', { label: 'estimates', tone: 'violet', isPg19: true }),
          edge('arr', 'fdw', { tone: 'emerald', isPg19: true }),
          edge('remote', 'rstats', { tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('Query', 'fdw', 'remote', 'remote SQL', { duration: 1.4, isPg19: true }),
          packet('Metric', 'rstats', 'lstats', 'MCV+hist', { delay: 0.6, duration: 1.5, isPg19: true }),
          packet('Row', 'remote', 'fdw', '312 rows', { delay: 1.2, duration: 1.4 }),
        ],
        callouts: [callout(20, 400, 'ANALYZE of a 2 TB foreign table: seconds instead of a network-wide sample.', 'pg19', 300)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Federated table with imported statistics',
        code: `CREATE EXTENSION IF NOT EXISTS postgres_fdw;
CREATE SERVER shard2 FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (host 'shard2', dbname 'shop', import_stats 'true');
CREATE USER MAPPING FOR app SERVER shard2 OPTIONS (user 'fdw_ro', password_required 'true');
IMPORT FOREIGN SCHEMA public LIMIT TO (orders) FROM SERVER shard2 INTO remote;

ANALYZE remote.orders;                -- imports remote statistics

EXPLAIN (VERBOSE, COSTS OFF)
SELECT * FROM remote.orders WHERE id = ANY($1::bigint[]);`,
      },
      terminalOutput: `CREATE SERVER
CREATE USER MAPPING
IMPORT FOREIGN SCHEMA
postgres=# ANALYZE VERBOSE remote.orders;
INFO:  importing statistics for foreign table "remote.orders" from server "shard2"
INFO:  imported statistics for 9 columns (reltuples 41022871)
ANALYZE
Time: 112.402 ms

                                  QUERY PLAN
------------------------------------------------------------------------------
 Foreign Scan on remote.orders
   Output: id, customer_id, status, total, created_at
   Remote SQL: SELECT id, customer_id, status, total, created_at FROM public.orders WHERE ((id = ANY ($1::bigint[])))
(3 rows)`,
      dbaNotes: {
        productionTip:
          'Use a dedicated read-only role on the remote side, set fetch_size (e.g. 10000) for large scans, and enable async_capable for foreign partitions so Append nodes query shards in parallel.',
        pitfallWarning:
          'Imported statistics are only as fresh as the remote ANALYZE. Schedule remote ANALYZE (autovacuum does it) before importing, and re-run local ANALYZE after large remote changes.',
        keyParameters: [
          { name: 'import_stats (server/table)', defaultVal: 'false', recommendedVal: 'true', description: 'PG 19: ANALYZE imports remote pg_statistic instead of sampling rows.' },
          { name: 'fetch_size', defaultVal: '100', recommendedVal: '1000–10000', description: 'Rows fetched per remote round-trip.' },
          { name: 'async_capable', defaultVal: 'false', recommendedVal: 'true for sharded Append', description: 'Allows concurrent execution of foreign scans under Append.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'Native DDL Extraction Functions (pg_get_database_ddl / Schema Introspection)',
      summary:
        'Reconstructing the exact CREATE statements for global objects used to mean running pg_dumpall --globals-only with a version-matched binary and parsing its output. PostgreSQL 19 adds SQL functions — pg_get_database_ddl(), pg_get_role_ddl(), pg_get_tablespace_ddl() — that return the DDL from the catalogs, complementing existing pg_get_viewdef / pg_get_indexdef / pg_get_constraintdef for drift detection and GitOps.',
      isPg19New: true,
      pg19DeltaNote:
        'PG 16–18 provided pg_get_*def functions only for schema-level objects (views, indexes, functions, triggers, constraints). Databases, roles and tablespaces required pg_dumpall/pg_dump from the matching version, run outside SQL. PG 19 exposes their DDL through SQL functions, so introspection works over any client connection and in monitoring queries.',
      diagram: diagram({
        nodes: pickNodes(N, { fn: 'active', fnr: 'active', fnt: 'active', cat: 'healthy', git: 'active' }),
        edges: [
          edge('cat', 'fn', { tone: 'emerald', isPg19: true }),
          edge('cat', 'fnr', { tone: 'emerald', isPg19: true }),
          edge('cat', 'fnt', { tone: 'emerald', isPg19: true }),
          edge('cat', 'git', { label: 'DDL text', tone: 'cyan', animated: true }),
        ],
        packets: [
          packet('Row', 'cat', 'fn', 'pg_database', { duration: 1.3, isPg19: true }),
          packet('Row', 'cat', 'fnr', 'pg_authid', { delay: 0.5, duration: 1.3, isPg19: true }),
          packet('Metric', 'cat', 'git', 'diff', { delay: 1, duration: 1.5 }),
        ],
        callouts: [callout(560, 340, 'Detect manual drift in roles/databases from any SQL client.', 'pg19', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Extract DDL for global objects',
        code: `SELECT pg_get_database_ddl('shop'::regdatabase);

SELECT pg_get_role_ddl('app_rw'::regrole);

SELECT pg_get_tablespace_ddl('fast_nvme');

-- Schema objects (long-standing functions)
SELECT pg_get_indexdef('orders_cust_total_idx'::regclass);`,
      },
      terminalOutput: `postgres=# SELECT pg_get_database_ddl('shop'::regdatabase);
                                         pg_get_database_ddl
-----------------------------------------------------------------------------------------------------
 CREATE DATABASE shop WITH TEMPLATE = template0 ENCODING = 'UTF8' LOCALE_PROVIDER = builtin
   BUILTIN_LOCALE = 'C.UTF-8' OWNER = shop_owner CONNECTION LIMIT = 400;
(1 row)

postgres=# SELECT pg_get_role_ddl('app_rw'::regrole);
                                    pg_get_role_ddl
----------------------------------------------------------------------------------------
 CREATE ROLE app_rw WITH LOGIN NOSUPERUSER INHERIT NOCREATEDB NOCREATEROLE CONNECTION LIMIT 200
   VALID UNTIL '2027-06-30 00:00:00+00';
(1 row)

postgres=# SELECT pg_get_tablespace_ddl('fast_nvme');
                     pg_get_tablespace_ddl
---------------------------------------------------------------
 CREATE TABLESPACE fast_nvme OWNER postgres LOCATION '/nvme/pg';
(1 row)

postgres=# SELECT pg_get_indexdef('orders_cust_total_idx'::regclass);
                                   pg_get_indexdef
---------------------------------------------------------------------------------------
 CREATE INDEX orders_cust_total_idx ON public.orders USING btree (customer_id) INCLUDE (total)
(1 row)`,
      dbaNotes: {
        productionTip:
          'Run a nightly job that renders DDL for all roles and databases and diffs it against your infrastructure-as-code repository; alert on any manual change made outside change management.',
        pitfallWarning:
          'Role DDL never includes passwords (hashes stay in pg_authid). Store secrets in your vault, not in generated DDL files, and keep the output out of world-readable locations.',
        keyParameters: [
          { name: 'pg_get_role_ddl(role, …)', defaultVal: 'n/a', recommendedVal: 'nightly drift job', description: 'PG 19: DDL for a role and its attributes.' },
          { name: 'pg_get_database_ddl(db)', defaultVal: 'n/a', recommendedVal: 'nightly drift job', description: 'PG 19: DDL for a database including locale provider settings.' },
          { name: 'pg_read_all_settings / pg_monitor', defaultVal: 'n/a', recommendedVal: 'grant to drift job role', description: 'Least-privilege roles for introspection jobs.' },
        ],
      },
    },
  ],
};
