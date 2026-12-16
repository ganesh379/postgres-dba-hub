import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  sql: { label: 'SQL text', sublabel: 'WHERE status = $1', x: 90, y: 70, w: 140, kind: 'client', tooltip: 'Query string received via the simple or extended protocol.' },
  parser: { label: 'parser + analyzer', sublabel: 'raw tree → Query', x: 290, y: 70, w: 160, tooltip: 'Lexes and parses SQL into a raw parse tree, then resolves names, types and functions against the catalogs (parse analysis).' },
  rewriter: { label: 'rewriter', sublabel: 'views · rules · RLS', x: 500, y: 70, w: 150, tooltip: 'Expands views into subqueries, applies rules and row-level-security policies.' },
  planner: { label: 'cost-based planner', sublabel: 'paths → cheapest plan', x: 500, y: 210, w: 180, tooltip: 'Generates access paths (seq scan, index scan, bitmap…) and join orders, estimates rows with statistics, costs each path with seq_page_cost/random_page_cost/cpu_* and keeps the cheapest.' },
  stats: { label: 'pg_statistic', sublabel: 'MCV · histogram · ndistinct', x: 220, y: 230, w: 200, h: 70, kind: 'memory', tooltip: 'Per-column statistics gathered by ANALYZE: null fraction, most-common values + frequencies, equi-depth histogram bounds, correlation. Extended statistics add multi-column dependencies.', cells: cells('hot', 3, 'live', 7) },
  exec: { label: 'executor', sublabel: 'Index Scan · 41 rows', x: 500, y: 350, w: 170, tooltip: 'Runs the plan tree demand-pull (Volcano model): each node returns one tuple per call to its parent.' },
  root: { label: 'root (level 2)', sublabel: 'blk 3', x: 400, y: 60, w: 150, kind: 'page', tooltip: 'Top of the B-tree. With 8KB pages and fan-out ~300, three levels address ~27 million leaf tuples.' },
  in1: { label: 'internal', sublabel: '< 50000', x: 230, y: 170, w: 130, kind: 'page', tooltip: 'Internal pages hold separator keys and downlinks.' },
  in2: { label: 'internal', sublabel: '≥ 50000', x: 570, y: 170, w: 130, kind: 'page', tooltip: 'Right half of the key space.' },
  lf1: { label: 'leaf blk 7', sublabel: 'keys 1…180', x: 120, y: 300, w: 120, h: 64, kind: 'page', tooltip: 'Leaf pages hold (key, TID) pairs and sibling links for range scans.', cells: cells('live', 8) },
  lf2: { label: 'leaf blk 12', sublabel: 'FULL', x: 310, y: 300, w: 120, h: 64, kind: 'page', tooltip: 'A full leaf. Inserting key 41207 here forces a page split.', cells: cells('live', 8) },
  lf3: { label: 'leaf blk 88', sublabel: 'new right sibling', x: 490, y: 300, w: 130, h: 64, kind: 'page', tooltip: 'Right half after the split. The parent gets a new downlink; with deduplication (PG 13+) splits are rarer for duplicate-heavy columns.', cells: cells('live', 4, 'empty', 4) },
  lf4: { label: 'leaf blk 40', sublabel: 'keys ≥ 50000', x: 670, y: 300, w: 120, h: 64, kind: 'page', tooltip: 'Another leaf under the right internal page.', cells: cells('live', 6, 'empty', 2) },
  ins: { label: 'INSERT key 41207', sublabel: 'descend', x: 110, y: 60, w: 150, kind: 'client', tooltip: 'Insert descends from the root using separator keys, locks the target leaf and inserts or splits.' },
  ios: { label: 'Index Only Scan', sublabel: 'idx (customer_id, total)', x: 120, y: 90, w: 190, tooltip: 'Returns columns straight from the index, but must confirm visibility: if the heap page is all-visible it skips the heap fetch.' },
  idxl: { label: 'index leaf', sublabel: '(cust 7, 99.90) → (812,4)', x: 400, y: 90, w: 210, kind: 'page', tooltip: 'Leaf entry carries the covering columns and heap TID.' },
  vmap: { label: 'visibility map', sublabel: 'blk 812 → all-visible?', x: 400, y: 240, w: 210, h: 66, kind: 'memory', tooltip: 'One bit lookup per heap page. Cheap and usually cached.', cells: cells('live', 6, 'empty', 2, 'live', 2) },
  heap4: { label: 'heap page 913', sublabel: 'fetch needed', x: 660, y: 370, w: 160, kind: 'storage', tooltip: 'If the VM bit is clear, the executor must read the heap page to check xmin/xmax — that is a "Heap Fetch".' },
  gin: { label: 'GIN', sublabel: 'jsonb_path_ops', x: 150, y: 110, w: 150, h: 70, kind: 'memory', tooltip: 'Inverted index: each key (JSON path/value hash, array element, lexeme) → posting list/tree of TIDs. Fast containment (@>), slower updates (fastupdate pending list).', cells: cells('live', 5, 'new', 3) },
  gist: { label: 'GiST', sublabel: 'PostGIS geometry', x: 400, y: 110, w: 150, h: 70, kind: 'memory', tooltip: 'Balanced tree of bounding boxes (R-tree like). Supports overlap, containment and KNN (ORDER BY geom <-> point).', cells: cells('pinned', 4, 'clean', 4) },
  brin: { label: 'BRIN', sublabel: 'pages_per_range 128', x: 650, y: 110, w: 150, h: 70, kind: 'memory', tooltip: 'Block Range INdex: min/max per range of 128 heap pages. Tiny (KBs for TBs) and perfect for naturally ordered time-series.', cells: cells('clean', 8) },
  qj: { label: "doc @> '{\"sku\":\"A1\"}'", sublabel: 'containment', x: 150, y: 300, w: 170, kind: 'client', tooltip: 'Containment query served by the GIN index via a Bitmap Index Scan.' },
  qg: { label: 'ST_DWithin(geom, pt, 500)', sublabel: 'radius search', x: 400, y: 300, w: 180, kind: 'client', tooltip: 'Spatial predicate using the GiST bounding-box tree, rechecked exactly on the heap.' },
  qb: { label: "ts >= now() - '1 day'", sublabel: 'range scan', x: 650, y: 300, w: 170, kind: 'client', tooltip: 'BRIN returns candidate block ranges; non-matching ranges are skipped, matching ones are scanned with recheck.' },
  ex: { label: 'EXPLAIN (… IO)', sublabel: 'ANALYZE BUFFERS WAL IO', x: 120, y: 80, w: 180, kind: 'client', isPg19: true, tooltip: 'PG 19 adds the IO option to EXPLAIN ANALYZE, reporting per-node asynchronous I/O activity: read-stream prefetch distance, I/Os issued, average I/O size and stalls waiting for completion.' },
  scan: { label: 'Seq Scan events', sublabel: 'read stream', x: 120, y: 240, w: 170, tooltip: 'Scan node consuming a read stream that keeps up to effective_io_concurrency blocks in flight.' },
  rs: { label: 'read stream', sublabel: 'distance 64 · combine 256kB', x: 380, y: 240, w: 200, h: 66, kind: 'memory', isPg19: true, tooltip: 'Look-ahead buffer of pending block reads, merged into large vectored I/Os (io_combine_limit).', cells: cells('pinned', 6, 'empty', 2) },
  aio: { label: 'AIO workers', sublabel: 'preadv 256kB', x: 640, y: 240, w: 150, isPg19: true, tooltip: 'I/O workers (or io_uring) completing the reads.' },
  out: { label: 'per-node I/O stats', sublabel: 'ios · waits · avg size', x: 380, y: 390, w: 220, kind: 'config', isPg19: true, tooltip: 'The extra lines EXPLAIN (IO) prints under each scan node.' },
  q1: { label: 'report query', sublabel: 'queryid 7712…', x: 110, y: 80, w: 150, kind: 'client', tooltip: 'A critical query whose plan flips between a nested loop and a hash join depending on stats.' },
  adv: { label: 'pg_plan_advice', sublabel: 'advice string', x: 360, y: 80, w: 180, isPg19: true, tooltip: 'PG 19 contrib module: EXPLAIN (PLAN_ADVICE) emits a compact advice string describing the chosen join order, join methods and scan types; setting that advice constrains future planning to the same shape.' },
  stash: { label: 'pg_stash_advice', sublabel: 'queryid → advice', x: 620, y: 80, w: 180, kind: 'memory', isPg19: true, tooltip: 'Companion module that stores advice per query identifier, so the advice is applied automatically to matching queries without changing application SQL.' },
  plan1: { label: 'plan A (stable)', sublabel: 'Nested Loop + Index', x: 360, y: 260, w: 180, tooltip: 'The known-good plan captured as advice.' },
  plan2: { label: 'plan B (regression)', sublabel: 'Hash Join + Seq Scan', x: 620, y: 260, w: 180, tooltip: 'The plan the optimizer would otherwise pick after statistics drift — 40× slower.' },
  stats2: { label: 'stale statistics', sublabel: 'n_distinct drift', x: 110, y: 260, w: 160, kind: 'memory', tooltip: 'A post-load ANALYZE changes row estimates, which used to flip plans without warning.' },
};

export const mod04: DbaModule = {
  id: 'mod04',
  slug: 'planner-indexing-explain-plan-advice',
  part: 'core-pg19',
  number: 4,
  title: 'Query Planner, Indexing, EXPLAIN (IO) & pg_plan_advice',
  subtitle: 'From parse tree to cost-based plan, the physical behaviour of B-tree/GIN/GiST/BRIN, async-I/O-aware EXPLAIN and PostgreSQL 19 plan stability tools.',
  docsReference: 'Official Docs Ch. 11, 14, 15, 27, 65',
  pg19Highlights: ['EXPLAIN (ANALYZE, BUFFERS, WAL, IO)', 'pg_plan_advice & pg_stash_advice plan stability'],
  steps: [
    {
      stepNumber: 1,
      title: 'Parser → Rewriter → Cost-Based Planner (pg_statistic Histograms & MCVs)',
      summary:
        'A query travels through the parser (syntax), analyzer (names/types), rewriter (views, rules, RLS) and the planner. The planner enumerates access paths and join orders, estimating selectivity from pg_statistic: equality predicates use the most-common-values list, ranges use histogram buckets, and ndistinct drives join estimates. Bad estimates — not bad cost constants — cause most bad plans.',
      diagram: diagram({
        nodes: pickNodes(N, { sql: 'active', parser: 'healthy', rewriter: 'healthy', planner: 'active', stats: 'active', exec: 'idle' }),
        edges: [
          edge('sql', 'parser', { tone: 'cyan', animated: true }),
          edge('parser', 'rewriter', { tone: 'cyan', animated: true }),
          edge('rewriter', 'planner', { label: 'Query tree', tone: 'cyan' }),
          edge('stats', 'planner', { label: 'selectivity', tone: 'amber' }),
          edge('planner', 'exec', { label: 'cheapest plan', tone: 'emerald' }),
        ],
        packets: [
          packet('Query', 'sql', 'parser', 'tokens', { duration: 1.2 }),
          packet('Query', 'rewriter', 'planner', 'Query', { delay: 0.6, duration: 1.3 }),
          packet('Metric', 'stats', 'planner', "MCV 'paid'=0.62", { delay: 1, duration: 1.5 }),
        ],
        callouts: [callout(30, 330, "rows=41 estimated vs actual=212,000 ⇒ ANALYZE or raise statistics target.", 'warn', 240)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Read the statistics the planner uses',
        code: `SELECT attname, null_frac, n_distinct,
       most_common_vals[1:3]  AS mcv,
       most_common_freqs[1:3] AS mcf,
       array_length(histogram_bounds, 1) AS hist_buckets,
       correlation
FROM   pg_stats
WHERE  tablename = 'orders' AND attname IN ('status', 'created_at');

ALTER TABLE orders ALTER COLUMN status SET STATISTICS 1000;
CREATE STATISTICS orders_cust_status (dependencies, ndistinct) ON customer_id, status FROM orders;
ANALYZE orders;`,
      },
      terminalOutput: `postgres=# SELECT attname, null_frac, n_distinct, most_common_vals[1:3] AS mcv, ... FROM pg_stats WHERE tablename = 'orders' AND attname IN ('status', 'created_at');
  attname   | null_frac | n_distinct |          mcv           |        mcf         | hist_buckets | correlation
------------+-----------+------------+------------------------+--------------------+--------------+-------------
 created_at |         0 |  -0.981221 |                        |                    |          101 |    0.998112
 status     |         0 |          5 | {paid,shipped,pending} | {0.62,0.28,0.0701} |              |    0.201188
(2 rows)

postgres=# ALTER TABLE orders ALTER COLUMN status SET STATISTICS 1000;
ALTER TABLE
postgres=# CREATE STATISTICS orders_cust_status (dependencies, ndistinct) ON customer_id, status FROM orders;
CREATE STATISTICS
postgres=# ANALYZE orders;
ANALYZE`,
      dbaNotes: {
        productionTip:
          'Use extended statistics (CREATE STATISTICS … dependencies, ndistinct, mcv) for correlated columns such as (country, city) — the planner otherwise multiplies selectivities as if they were independent and underestimates badly.',
        pitfallWarning:
          'After pg_upgrade, bulk loads or partition attaches, statistics may be missing; queries run with default estimates until ANALYZE runs. PG 18+ pg_upgrade carries statistics over, but extended statistics still need ANALYZE.',
        keyParameters: [
          { name: 'default_statistics_target', defaultVal: '100', recommendedVal: '100 (per-column 500–1000)', description: 'Number of MCV entries / histogram buckets ANALYZE collects.' },
          { name: 'random_page_cost', defaultVal: '4.0', recommendedVal: '1.1 on SSD/NVMe', description: 'Relative cost of a random page fetch vs. seq_page_cost = 1.' },
          { name: 'join_collapse_limit', defaultVal: '8', recommendedVal: '8–12', description: 'Max FROM items the planner reorders exhaustively before using the written order.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'B-Tree Traversal & Page Splits',
      summary:
        'A B-tree search starts at the root, follows separator keys through internal pages and lands on a leaf containing (key, TID) entries linked to their siblings. An insert into a full leaf splits it: about half of the entries move to a new right sibling, and a downlink is inserted into the parent (which may split in turn). Monotonic keys split only the rightmost leaf, which PostgreSQL optimizes by leaving it nearly full.',
      diagram: diagram({
        nodes: pickNodes(N, {
          ins: 'active',
          root: 'healthy',
          in1: 'active',
          in2: 'healthy',
          lf1: 'healthy',
          lf2: { state: 'dirty', cells: cells('live', 4, 'empty', 4), sublabel: 'split → 50%' },
          lf3: 'active',
          lf4: 'healthy',
        }),
        edges: [
          edge('ins', 'root', { tone: 'cyan', animated: true }),
          edge('root', 'in1', { label: '< 50000', tone: 'cyan' }),
          edge('root', 'in2', { tone: 'neutral' }),
          edge('in1', 'lf1', { tone: 'neutral' }),
          edge('in1', 'lf2', { label: 'target', tone: 'amber' }),
          edge('in1', 'lf3', { label: 'new downlink', tone: 'emerald', dashed: true }),
          edge('lf2', 'lf3', { label: 'right link', tone: 'violet' }),
          edge('in2', 'lf4', { tone: 'neutral' }),
        ],
        packets: [
          packet('Query', 'root', 'in1', '41207', { duration: 1.2 }),
          packet('Query', 'in1', 'lf2', '41207', { delay: 0.6, duration: 1.2 }),
          packet('Row', 'lf2', 'lf3', 'move half', { delay: 1.2, duration: 1.3 }),
        ],
        callouts: [callout(560, 380, 'UUIDv4 keys split pages everywhere; UUIDv7 (uuidv7() in PG 18+) stays append-only.', 'info', 230)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Measure B-tree shape and bloat',
        code: `CREATE EXTENSION IF NOT EXISTS pgstattuple;

SELECT tree_level, internal_pages, leaf_pages,
       avg_leaf_density, leaf_fragmentation
FROM   pgstatindex('orders_pkey');

-- Online rebuild of a bloated index
REINDEX INDEX CONCURRENTLY orders_customer_idx;`,
      },
      terminalOutput: `postgres=# SELECT tree_level, internal_pages, leaf_pages, avg_leaf_density, leaf_fragmentation FROM pgstatindex('orders_pkey');
 tree_level | internal_pages | leaf_pages | avg_leaf_density | leaf_fragmentation
------------+----------------+------------+------------------+--------------------
          2 |            501 |     112044 |            89.91 |               0.02
(1 row)

postgres=# SELECT tree_level, internal_pages, leaf_pages, avg_leaf_density, leaf_fragmentation FROM pgstatindex('orders_customer_idx');
 tree_level | internal_pages | leaf_pages | avg_leaf_density | leaf_fragmentation
------------+----------------+------------+------------------+--------------------
          3 |           2207 |     410822 |            41.22 |              38.71
(1 row)

postgres=# REINDEX INDEX CONCURRENTLY orders_customer_idx;
REINDEX`,
      dbaNotes: {
        productionTip:
          'Leaf density under ~50% on a large index is a good REINDEX CONCURRENTLY candidate. Prefer sequential keys (bigint identity, UUIDv7) for high-insert tables to avoid random page splits and WAL-heavy FPIs.',
        pitfallWarning:
          'A failed REINDEX CONCURRENTLY leaves an INVALID index (suffix _ccnew) that still costs write overhead. Find them with pg_index.indisvalid = false and drop them.',
        keyParameters: [
          { name: 'fillfactor (btree)', defaultVal: '90', recommendedVal: '90 (70–80 random keys)', description: 'Leaf fill target during index build.' },
          { name: 'deduplicate_items (btree)', defaultVal: 'on', recommendedVal: 'on', description: 'Stores duplicate keys once with a posting list of TIDs.' },
          { name: 'max_parallel_maintenance_workers', defaultVal: '2', recommendedVal: '4–8', description: 'Parallel workers for CREATE INDEX / REINDEX on B-tree (and BRIN/GIN in recent releases).' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Index-Only Scan & the Visibility Map All-Visible Fast Path',
      summary:
        'Because MVCC visibility lives in the heap tuple, an index entry alone cannot prove a row is visible. An Index Only Scan therefore checks the visibility map for the entry’s heap page: if the page is all-visible it returns the covered columns directly; otherwise it fetches the heap page ("Heap Fetches"). Frequent VACUUM is what makes covering indexes actually fast.',
      diagram: diagram({
        nodes: pickNodes(N, {
          ios: 'active',
          idxl: 'healthy',
          vmap: 'active',
          heap4: 'dirty',
          exec: { state: 'healthy', x: 140, y: 380, label: 'result', sublabel: 'cust 7 · 99.90' },
        }),
        edges: [
          edge('ios', 'idxl', { label: 'scan leaf', tone: 'cyan', animated: true }),
          edge('idxl', 'vmap', { label: 'VM(812)?', tone: 'amber' }),
          edge('vmap', 'exec', { label: 'all-visible → skip heap', tone: 'emerald', animated: true }),
          edge('vmap', 'heap4', { label: 'not visible → fetch', tone: 'rose', dashed: true }),
        ],
        packets: [
          packet('Row', 'idxl', 'vmap', 'TID (812,4)', { duration: 1.3 }),
          packet('Row', 'vmap', 'exec', 'fast path', { delay: 0.6, duration: 1.5 }),
          packet('AIO', 'vmap', 'heap4', 'heap fetch', { delay: 1.4, duration: 1.4 }),
        ],
        callouts: [callout(560, 40, 'Heap Fetches: 0 is the goal. Run VACUUM after bulk loads.', 'success', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Covering index + verify heap fetches',
        code: `CREATE INDEX CONCURRENTLY orders_cust_total_idx
    ON orders (customer_id) INCLUDE (total);

EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, total FROM orders WHERE customer_id = 7;

VACUUM orders;

EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, total FROM orders WHERE customer_id = 7;`,
      },
      terminalOutput: `                                QUERY PLAN
---------------------------------------------------------------------------
 Index Only Scan using orders_cust_total_idx on orders (actual time=0.041..3.902 rows=212.00 loops=1)
   Index Cond: (customer_id = 7)
   Heap Fetches: 198
   Index Searches: 1
   Buffers: shared hit=4 read=201
 Execution Time: 3.988 ms

VACUUM
                                QUERY PLAN
---------------------------------------------------------------------------
 Index Only Scan using orders_cust_total_idx on orders (actual time=0.022..0.061 rows=212.00 loops=1)
   Index Cond: (customer_id = 7)
   Heap Fetches: 0
   Index Searches: 1
   Buffers: shared hit=4
 Execution Time: 0.083 ms`,
      dbaNotes: {
        productionTip:
          'Use INCLUDE columns for payload you only read, keeping the key narrow. Watch pg_stat_user_indexes.idx_tup_fetch vs idx_tup_read to see how often index scans still touch the heap.',
        pitfallWarning:
          'Every INCLUDE column widens the index and disqualifies HOT updates on that column. Do not turn every index into a covering index.',
        keyParameters: [
          { name: 'enable_indexonlyscan', defaultVal: 'on', recommendedVal: 'on', description: 'Planner switch, useful only for testing alternatives.' },
          { name: 'autovacuum_vacuum_insert_threshold', defaultVal: '1000', recommendedVal: 'default', description: 'Inserts-only tables get vacuumed (VM bits set) after this many + scale_factor inserts.' },
          { name: 'vacuum_buffer_usage_limit', defaultVal: '2MB', recommendedVal: '16–256MB', description: 'Ring buffer size for VACUUM; bigger rings speed up manual vacuum after bulk loads.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'GIN, GiST & BRIN Index Internals for JSONB / Spatial / Time-Series',
      summary:
        'Beyond B-tree: GIN is an inverted index mapping each key (JSON path hash, array element, lexeme) to a posting tree of TIDs — perfect for @>, ? and full-text. GiST stores bounding boxes in a balanced tree, enabling overlap, containment and nearest-neighbour searches (PostGIS, ranges, exclusion constraints). BRIN keeps only min/max per range of heap blocks, so a 2 TB naturally ordered time-series table gets a 500 KB index.',
      diagram: diagram({
        nodes: pickNodes(N, { gin: 'active', gist: 'active', brin: 'active', qj: 'healthy', qg: 'healthy', qb: 'healthy' }),
        edges: [
          edge('qj', 'gin', { label: 'Bitmap Index Scan', tone: 'emerald', animated: true }),
          edge('qg', 'gist', { label: 'bbox && + recheck', tone: 'cyan', animated: true }),
          edge('qb', 'brin', { label: 'ranges min/max', tone: 'amber', animated: true }),
        ],
        packets: [
          packet('Query', 'qj', 'gin', '@>', { duration: 1.4 }),
          packet('Query', 'qg', 'gist', '&&', { delay: 0.4, duration: 1.4 }),
          packet('Query', 'qb', 'brin', 'range', { delay: 0.8, duration: 1.4 }),
        ],
        callouts: [callout(240, 390, 'GIN: fast read, costly writes. GiST: geometry/KNN. BRIN: tiny, needs physical correlation.', 'info', 320)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Pick the right index family',
        code: `CREATE INDEX CONCURRENTLY products_doc_gin
    ON products USING gin (doc jsonb_path_ops);

CREATE INDEX CONCURRENTLY stores_geom_gist
    ON stores USING gist (geom);

CREATE INDEX CONCURRENTLY events_ts_brin
    ON events USING brin (ts) WITH (pages_per_range = 64);

SELECT indexrelid::regclass AS index_name,
       pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM   pg_index WHERE indrelid IN ('products'::regclass, 'stores'::regclass, 'events'::regclass);`,
      },
      terminalOutput: `CREATE INDEX
CREATE INDEX
CREATE INDEX
    index_name     |  size
-------------------+---------
 products_doc_gin  | 1312 MB
 stores_geom_gist  | 88 MB
 events_ts_brin    | 512 kB
(3 rows)

postgres=# EXPLAIN (ANALYZE, COSTS OFF) SELECT count(*) FROM events WHERE ts >= now() - interval '1 day';
 Aggregate (actual time=401.120..401.121 rows=1.00 loops=1)
   ->  Bitmap Heap Scan on events (actual time=2.877..388.044 rows=8640002.00 loops=1)
         Recheck Cond: (ts >= (now() - '1 day'::interval))
         Rows Removed by Index Recheck: 18822
         Heap Blocks: lossy=101212
         ->  Bitmap Index Scan on events_ts_brin (actual time=2.811..2.811 rows=1012160.00 loops=1)
 Execution Time: 401.302 ms`,
      dbaNotes: {
        productionTip:
          'For write-heavy GIN indexes keep fastupdate = on and tune gin_pending_list_limit; for jsonb containment-only workloads jsonb_path_ops is ~3× smaller than the default jsonb_ops.',
        pitfallWarning:
          'BRIN is only effective when physical order matches the column (correlation ≈ 1). Updates that move rows, or out-of-order backfills, silently widen every range and turn BRIN scans into full scans.',
        keyParameters: [
          { name: 'gin_pending_list_limit', defaultVal: '4MB', recommendedVal: '4–32MB', description: 'Size of the GIN fast-update pending list before it is merged into the main index.' },
          { name: 'pages_per_range (brin)', defaultVal: '128', recommendedVal: '16–128', description: 'Heap pages summarised per BRIN entry; smaller = more precise, larger index.' },
          { name: 'autosummarize (brin)', defaultVal: 'off', recommendedVal: 'on', description: 'Summarises new block ranges automatically via autovacuum work items.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'EXPLAIN (ANALYZE, BUFFERS, WAL, IO) Async I/O Diagnostics',
      summary:
        'With asynchronous I/O, "read=80123 buffers" no longer tells the whole story: what matters is whether the read stream kept enough I/O in flight. PostgreSQL 19’s EXPLAIN IO option reports, per plan node, how many I/Os were issued, their average size after combining, the prefetch distance reached, and how often the executor stalled waiting for an I/O to complete.',
      isPg19New: true,
      pg19DeltaNote:
        'PG 16–17 EXPLAIN showed buffer counts and I/O timings but nothing about prefetching. PG 18 introduced AIO and read streams without per-node visibility, so a slow scan on high-latency storage was hard to attribute. PG 19’s EXPLAIN (IO) exposes read-stream behaviour directly, telling you whether to raise effective_io_concurrency / io_max_workers or fix the plan.',
      diagram: diagram({
        nodes: pickNodes(N, { ex: 'active', scan: 'active', rs: 'active', aio: 'active', out: 'healthy' }),
        edges: [
          edge('ex', 'scan', { tone: 'cyan', isPg19: true }),
          edge('scan', 'rs', { label: 'next block', tone: 'cyan', animated: true }),
          edge('rs', 'aio', { label: '256kB readv', tone: 'emerald', animated: true, isPg19: true }),
          edge('aio', 'rs', { label: 'complete', tone: 'emerald', dashed: true }),
          edge('rs', 'out', { label: 'ios / waits', tone: 'violet', isPg19: true }),
        ],
        packets: [
          packet('AIO', 'rs', 'aio', '32 blks', { duration: 1.2, isPg19: true }),
          packet('AIO', 'aio', 'rs', 'done', { delay: 0.7, duration: 1.2 }),
          packet('Metric', 'rs', 'out', 'stalls=118', { delay: 1.2, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(560, 360, 'Many stalls + low distance ⇒ raise effective_io_concurrency or io_max_workers.', 'pg19', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Diagnose a scan bottlenecked on I/O',
        code: `SET track_io_timing = on;

EXPLAIN (ANALYZE, BUFFERS, WAL, IO, COSTS OFF)
SELECT date_trunc('hour', ts), count(*)
FROM   events
WHERE  ts >= '2026-12-01'
GROUP  BY 1;`,
      },
      terminalOutput: `                                      QUERY PLAN
-------------------------------------------------------------------------------------------
 HashAggregate (actual time=9120.441..9120.902 rows=360.00 loops=1)
   Group Key: date_trunc('hour'::text, ts)
   Batches: 1  Memory Usage: 73kB
   Buffers: shared hit=1201 read=2210988
   ->  Seq Scan on events (actual time=0.112..7122.093 rows=311040000.00 loops=1)
         Filter: (ts >= '2026-12-01 00:00:00+00'::timestamp with time zone)
         Buffers: shared hit=1201 read=2210988
         I/O Timings: shared read=5401.220
         Prefetch: distance avg=11.2 max=16 capacity=16
         I/O: count=69101 waits=40122 avg size=255.9kB in-progress avg=3.1
 Planning:
   Buffers: shared hit=12
 Planning Time: 0.201 ms
 Execution Time: 9121.402 ms

postgres=# SET effective_io_concurrency = 64;
SET
         Prefetch: distance avg=58.7 max=64 capacity=64
         I/O: count=69098 waits=611 avg size=256.0kB in-progress avg=14.8
 Execution Time: 3874.118 ms`,
      dbaNotes: {
        productionTip:
          'Read the ratio waits / count: near zero means storage keeps up; close to one means the executor waits on every I/O. Raising effective_io_concurrency (per tablespace with ALTER TABLESPACE … SET) is the first lever, io_max_workers the second.',
        pitfallWarning:
          'EXPLAIN ANALYZE executes the query. Wrap DML in BEGIN … ROLLBACK, and remember IO statistics are only meaningful with track_io_timing = on and a cold-ish cache.',
        keyParameters: [
          { name: 'effective_io_concurrency', defaultVal: '16', recommendedVal: '32–200 SSD/cloud', description: 'Maximum read-stream look-ahead for scans; also settable per tablespace.' },
          { name: 'io_combine_limit', defaultVal: '128kB', recommendedVal: '128–256kB', description: 'Largest single vectored I/O the read stream may build.' },
          { name: 'track_io_timing', defaultVal: 'off', recommendedVal: 'on', description: 'Needed for "I/O Timings" lines and meaningful IO diagnostics.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'Plan Stability with pg_plan_advice & pg_stash_advice',
      summary:
        'A statistics refresh can silently flip a critical query from a 4 ms nested loop to a 3 s hash join. PostgreSQL 19 ships pg_plan_advice: EXPLAIN (PLAN_ADVICE) prints a compact advice string describing the plan’s join order, join methods and scan choices, and the pg_plan_advice.advice setting constrains planning to that shape. pg_stash_advice stores advice keyed by query identifier so it is applied automatically — no hints in application SQL.',
      isPg19New: true,
      pg19DeltaNote:
        'PG 16–18 had no supported plan control: DBAs used enable_* switches session-wide, rewrote queries, or installed the third-party pg_hint_plan extension (comment hints, hint table). PG 19 adds core contrib modules that generate advice from a real plan and replay it per queryid, giving a supported, reviewable mechanism to pin known-good plans during upgrades or stats drift.',
      diagram: diagram({
        nodes: pickNodes(N, { q1: 'active', adv: 'active', stash: 'active', plan1: 'primary', plan2: 'failed', stats2: 'dirty' }),
        edges: [
          edge('q1', 'adv', { label: 'EXPLAIN (PLAN_ADVICE)', tone: 'cyan', isPg19: true }),
          edge('adv', 'stash', { label: 'store by queryid', tone: 'emerald', animated: true, isPg19: true }),
          edge('stash', 'plan1', { label: 'constrain planner', tone: 'emerald', isPg19: true }),
          edge('stats2', 'plan2', { label: 'would choose', tone: 'rose', dashed: true }),
          edge('adv', 'plan1', { tone: 'emerald', dashed: true, isPg19: true }),
        ],
        packets: [
          packet('Query', 'q1', 'adv', 'plan', { duration: 1.3, isPg19: true }),
          packet('Metric', 'adv', 'stash', 'advice', { delay: 0.6, duration: 1.4, isPg19: true }),
          packet('Query', 'stash', 'plan1', 'pinned', { delay: 1.2, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(220, 370, 'Advice is generated from a real plan, so it is always valid for the current schema.', 'pg19', 260)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Capture and pin a known-good plan',
        code: `LOAD 'pg_plan_advice';

EXPLAIN (PLAN_ADVICE, COSTS OFF)
SELECT o.id, c.name FROM orders o JOIN customers c ON c.id = o.customer_id
WHERE  o.status = 'pending' AND o.created_at > now() - interval '1 hour';

-- Session-level: force the same shape
SET pg_plan_advice.advice = 'JOIN_ORDER(o c) NESTED_LOOP_PLAIN(c) INDEX_SCAN(o orders_status_created_idx c customers_pkey)';

-- Cluster-level: persist per queryid with pg_stash_advice
CREATE EXTENSION IF NOT EXISTS pg_stash_advice;
SELECT pg_create_advice_stash('prod');
SELECT pg_set_stashed_advice('prod', 7712290112384401977,
       'JOIN_ORDER(o c) NESTED_LOOP_PLAIN(c) INDEX_SCAN(o orders_status_created_idx c customers_pkey)');
ALTER SYSTEM SET pg_stash_advice.stash_name = 'prod';`,
      },
      terminalOutput: `postgres=# EXPLAIN (PLAN_ADVICE, COSTS OFF) SELECT o.id, c.name FROM orders o JOIN customers c ...;
                                   QUERY PLAN
--------------------------------------------------------------------------------
 Nested Loop
   ->  Index Scan using orders_status_created_idx on orders o
         Index Cond: ((status = 'pending'::text) AND (created_at > (now() - '01:00:00'::interval)))
   ->  Index Scan using customers_pkey on customers c
         Index Cond: (id = o.customer_id)
 Generated Plan Advice:
   JOIN_ORDER(o c)
   NESTED_LOOP_PLAIN(c)
   INDEX_SCAN(o orders_status_created_idx c customers_pkey)
   NO_GATHER(o c)
(10 rows)

postgres=# SELECT pg_create_advice_stash('prod');
 pg_create_advice_stash
------------------------

(1 row)

postgres=# SELECT pg_set_stashed_advice('prod', 7712290112384401977, '...');
 pg_set_stashed_advice
-----------------------

(1 row)

postgres=# ALTER SYSTEM SET pg_stash_advice.stash_name = 'prod';
ALTER SYSTEM`,
      dbaNotes: {
        productionTip:
          'Capture advice for your top-20 latency-critical queryids (from pg_stat_statements) before a major upgrade or large data migration; apply the stash only if regressions appear, and review advice after schema changes.',
        pitfallWarning:
          'Pinned plans do not adapt: when data distribution genuinely changes, a pinned nested loop can become the slow plan. Treat advice as a temporary safety net with an owner and expiry, not a permanent fix.',
        keyParameters: [
          { name: 'pg_plan_advice.advice', defaultVal: "''", recommendedVal: 'session / role scoped', description: 'Advice string constraining the planner for subsequent queries.' },
          { name: 'pg_stash_advice.stash_name', defaultVal: "''", recommendedVal: 'named stash per environment', description: 'Which stored advice stash to consult automatically by queryid.' },
          { name: 'compute_query_id', defaultVal: 'auto', recommendedVal: 'on', description: 'Query identifiers must be computed for stash lookups and pg_stat_statements.' },
        ],
      },
    },
  ],
};
