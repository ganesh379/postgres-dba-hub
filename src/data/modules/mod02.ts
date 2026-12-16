import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  q: { label: 'SELECT ctid, *', sublabel: 'psql session', x: 100, y: 70, kind: 'client', w: 140, tooltip: 'Every heap tuple has a physical address ctid = (block number, line pointer index). It changes whenever the row is updated or the table is rewritten.' },
  hdr: { label: 'PageHeaderData', sublabel: '24 B · pd_lsn, pd_lower, pd_upper', x: 470, y: 50, w: 300, h: 44, kind: 'memory', tooltip: 'Fixed header: page LSN (for WAL ordering), checksum, flags, pd_lower (end of line pointers) and pd_upper (start of tuple data).' },
  lp: { label: 'ItemId array (line pointers)', sublabel: '4 B each → grows downward', x: 470, y: 115, w: 300, h: 62, kind: 'memory', tooltip: 'Each ItemIdData stores offset, length and flags (LP_NORMAL, LP_REDIRECT, LP_DEAD, LP_UNUSED). Indexes point to (block, item), not to byte offsets, so tuples can move inside a page.', cells: cells('live', 3, 'empty', 9) },
  free: { label: 'free space', sublabel: 'pd_lower … pd_upper', x: 470, y: 192, w: 300, h: 40, kind: 'memory', tooltip: 'The hole between the line-pointer array and tuple data. Its size is recorded in the Free Space Map so INSERTs can find room.' },
  t3: { label: 'tuple (0,3)', sublabel: 'xmin=101 xmax=0', x: 470, y: 255, w: 300, h: 40, kind: 'page', tooltip: 'Heap tuple = 23-byte HeapTupleHeader (xmin, xmax, cid, t_ctid, infomask, natts) + null bitmap + column data. Tuples are added from the end of the page backwards.' },
  t2: { label: 'tuple (0,2)', sublabel: 'xmin=100 xmax=0', x: 470, y: 310, w: 300, h: 40, kind: 'page', tooltip: 'Live tuple visible to any snapshot that sees xid 100 as committed.' },
  t1: { label: 'tuple (0,1)', sublabel: 'xmin=100 xmax=0', x: 470, y: 365, w: 300, h: 40, kind: 'page', tooltip: 'First tuple written into the page, stored at the very end of the 8KB block.' },
  spec: { label: 'special', sublabel: 'heap: 0 B', x: 470, y: 412, w: 300, h: 26, kind: 'memory', tooltip: 'Special space used by index access methods (e.g. B-tree sibling links). Heap pages leave it empty.' },
  idx: { label: 'orders_pkey', sublabel: 'B-tree → (0,1)', x: 110, y: 230, w: 140, kind: 'page', tooltip: 'Index entries store a TID pointing at a line pointer. A non-HOT update must insert a new index entry in every index.' },
  upd: { label: 'UPDATE xid 102', sublabel: 'SET status = shipped', x: 110, y: 90, w: 150, kind: 'client', tooltip: 'An UPDATE never overwrites in place: it marks the old version with xmax = 102 and writes a new version with xmin = 102.' },
  v1: { label: 'v1  ctid (0,1)', sublabel: 'xmin=100 xmax=102', x: 460, y: 140, w: 210, kind: 'page', tooltip: 'Old version. Invisible to snapshots taken after xid 102 committed; becomes dead once no snapshot can see it.' },
  v2: { label: 'v2  ctid (0,4)', sublabel: 'xmin=102 xmax=0', x: 460, y: 260, w: 210, kind: 'page', tooltip: 'New version. Because it fits on the same page and no indexed column changed, this is a Heap-Only Tuple (HOT): no new index entry is needed.' },
  v3: { label: 'v2′  ctid (9,1)', sublabel: 'cold update', x: 460, y: 375, w: 210, kind: 'page', tooltip: 'If the page were full or an indexed column changed, the new version would go to another page and every index would need a new entry (cold update).' },
  vac: { label: 'VACUUM', sublabel: 'lazy, ShareUpdateExclusive', x: 110, y: 70, w: 150, tooltip: 'Plain VACUUM removes dead tuples, truncates empty trailing pages if possible, and updates the visibility map and FSM. It does not block reads or writes.' },
  p0: { label: 'blk 0', sublabel: 'all-visible', x: 330, y: 170, w: 108, h: 62, kind: 'page', tooltip: 'Page whose every tuple is visible to all transactions: VM bit set, index-only scans skip the heap fetch.', cells: cells('live', 6) },
  p1: { label: 'blk 1', sublabel: '3 dead', x: 450, y: 170, w: 108, h: 62, kind: 'page', tooltip: 'Page with dead tuples: VM bit cleared until VACUUM cleans it.', cells: cells('live', 3, 'dead', 3) },
  p2: { label: 'blk 2', sublabel: 'frozen', x: 570, y: 170, w: 108, h: 62, kind: 'page', tooltip: 'All tuples frozen: VM all-frozen bit set, so anti-wraparound vacuum can skip it.', cells: cells('live', 6) },
  p3: { label: 'blk 3', sublabel: 'half empty', x: 690, y: 170, w: 108, h: 62, kind: 'page', tooltip: 'Page with reclaimed space recorded in the FSM; future INSERTs will fill it.', cells: cells('live', 2, 'empty', 4) },
  vm: { label: 'Visibility Map  _vm', sublabel: '2 bits/page: all-visible, all-frozen', x: 400, y: 300, w: 250, h: 66, kind: 'memory', tooltip: 'The _vm fork. All-visible lets VACUUM skip pages and index-only scans avoid heap fetches; all-frozen lets aggressive vacuums skip pages.', cells: cells('live', 1, 'empty', 1, 'live', 2) },
  fsm: { label: 'Free Space Map  _fsm', sublabel: '1 byte/page, max-tree', x: 650, y: 300, w: 200, h: 66, kind: 'memory', tooltip: 'The _fsm fork: a three-level tree of per-page free-space categories so an INSERT can find a page with enough room in O(log n).', cells: cells('clean', 1, 'live', 1, 'clean', 1, 'live', 1) },
  app1: { label: 'app writes', sublabel: 'INSERT/UPDATE', x: 100, y: 80, w: 130, kind: 'client', tooltip: 'Application sessions issuing DML against the table being rewritten.' },
  app2: { label: 'app reads', sublabel: 'SELECT', x: 100, y: 190, w: 130, kind: 'client', tooltip: 'Read-only sessions. Under VACUUM FULL even SELECT blocks, because ACCESS EXCLUSIVE conflicts with ACCESS SHARE.' },
  tbl: { label: 'orders (old file)', sublabel: 'relfilenode 16521 · 41 GB', x: 400, y: 140, w: 180, h: 62, kind: 'storage', tooltip: 'The bloated original table: 41 GB on disk, ~60% dead space.' },
  newf: { label: 'orders (new file)', sublabel: 'relfilenode 16733 · 16 GB', x: 650, y: 140, w: 180, h: 62, kind: 'storage', tooltip: 'Compact copy written by the rewrite. Disk needs room for both files plus rebuilt indexes until the swap.' },
  vf: { label: 'VACUUM FULL', sublabel: 'ACCESS EXCLUSIVE', x: 400, y: 300, w: 170, tooltip: 'Legacy rewrite: copies live rows into a new file and rebuilds indexes while holding the strongest lock for the whole duration.' },
  queue: { label: 'lock wait queue', sublabel: '214 sessions', x: 140, y: 330, w: 170, kind: 'memory', tooltip: 'Every session needing the table queues behind the ACCESS EXCLUSIVE lock — connection pools fill and the application times out.', cells: cells('hot', 10) },
  rp: { label: 'REPACK (CONCURRENTLY)', sublabel: 'initial copy phase', x: 400, y: 300, w: 200, isPg19: true, tooltip: 'PG 19 REPACK with the CONCURRENTLY option: copies the table using a snapshot while holding only a lock that permits reads and writes.' },
  shadow: { label: 'shadow heap', sublabel: 'transient relation', x: 650, y: 140, w: 180, h: 62, kind: 'storage', isPg19: true, tooltip: 'New compact heap built from an MVCC snapshot of the table. It is invisible to users until the final swap.' },
  wal: { label: 'WAL stream', sublabel: 'changes during copy', x: 400, y: 410, w: 170, h: 44, kind: 'memory', tooltip: 'DML that happens while the copy runs is written to WAL as usual.' },
  dec: { label: 'logical decoding', sublabel: 'internal slot', x: 650, y: 330, w: 180, isPg19: true, tooltip: 'REPACK CONCURRENTLY uses a temporary logical replication slot to decode concurrent changes on the table and replay them into the shadow heap.' },
  swap: { label: 'catalog swap', sublabel: 'pg_class.relfilenode', x: 650, y: 330, w: 180, kind: 'config', isPg19: true, tooltip: 'Final step: a brief ACCESS EXCLUSIVE lock, apply the last decoded changes, swap relfilenodes and drop the old file.' },
  prog: { label: 'pg_stat_progress_repack', sublabel: 'phase · tuples', x: 150, y: 400, w: 210, kind: 'config', isPg19: true, tooltip: 'Progress view for REPACK, replacing pg_stat_progress_cluster for this command family.' },
};

export const mod02: DbaModule = {
  id: 'mod02',
  slug: 'storage-mvcc-repack',
  part: 'core-pg19',
  number: 2,
  title: 'Physical Storage, MVCC & PG 19 REPACK (CONCURRENTLY)',
  subtitle: 'From the 8KB heap page and tuple headers to MVCC versioning, VACUUM maps, and PostgreSQL 19’s online table rewrite.',
  docsReference: 'Official Docs Ch. 13, 24, 66, 67',
  pg19Highlights: ['REPACK command (unifies VACUUM FULL / CLUSTER)', 'REPACK (CONCURRENTLY) online rewrite', 'pg_stat_progress_repack'],
  steps: [
    {
      stepNumber: 1,
      title: '8KB Heap Page Layout (ctid (0,1), ItemId pointers)',
      summary:
        'Every table file is a sequence of 8KB pages. A page starts with a 24-byte header, followed by an array of 4-byte line pointers growing downward, while tuples are written from the end of the page upward. The ctid (0,1) means block 0, line pointer 1. Indexes reference line pointers, which lets PostgreSQL compact a page without touching indexes.',
      diagram: diagram({
        nodes: pickNodes(N, { q: 'active', hdr: 'healthy', lp: 'active', free: 'idle', t3: 'healthy', t2: 'healthy', t1: 'active', spec: 'idle', idx: 'healthy' }),
        edges: [
          edge('q', 'lp', { label: 'ctid (0,1)', tone: 'cyan', animated: true }),
          edge('lp', 't1', { label: 'lp_off=8152', tone: 'emerald' }),
          edge('idx', 'lp', { label: 'TID', tone: 'neutral', dashed: true }),
        ],
        packets: [packet('Query', 'q', 'lp', 'block 0', { duration: 1.6 }), packet('Row', 'lp', 't1', 'item 1', { delay: 0.8, duration: 1.6 })],
        callouts: [callout(20, 300, 'fillfactor < 100 leaves room on each page so updates can stay on-page (HOT).', 'info', 200)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Look inside a heap page with pageinspect',
        code: `CREATE EXTENSION IF NOT EXISTS pageinspect;

SELECT ctid, id, status FROM orders WHERE id <= 3;

SELECT lower, upper, special, pagesize, checksum
FROM   page_header(get_raw_page('orders', 0));

SELECT lp, lp_off, lp_len, t_xmin, t_xmax, t_ctid
FROM   heap_page_items(get_raw_page('orders', 0))
LIMIT  3;`,
      },
      terminalOutput: `postgres=# SELECT ctid, id, status FROM orders WHERE id <= 3;
 ctid  | id | status
-------+----+---------
 (0,1) |  1 | pending
 (0,2) |  2 | paid
 (0,3) |  3 | pending
(3 rows)

postgres=# SELECT lower, upper, special, pagesize, checksum FROM page_header(get_raw_page('orders', 0));
 lower | upper | special | pagesize | checksum
-------+-------+---------+----------+----------
   252 |  1112 |    8192 |     8192 |   -21733
(1 row)

postgres=# SELECT lp, lp_off, lp_len, t_xmin, t_xmax, t_ctid FROM heap_page_items(get_raw_page('orders', 0)) LIMIT 3;
 lp | lp_off | lp_len | t_xmin | t_xmax | t_ctid
----+--------+--------+--------+--------+--------
  1 |   8112 |     79 |    100 |      0 | (0,1)
  2 |   8032 |     79 |    100 |      0 | (0,2)
  3 |   7952 |     79 |    101 |      0 | (0,3)
(3 rows)`,
      dbaNotes: {
        productionTip:
          'For update-heavy tables set fillfactor = 80–90 (ALTER TABLE … SET (fillfactor = 85)) before the data is loaded or followed by a rewrite, so updates find room on the same page and stay HOT.',
        pitfallWarning:
          'Never use ctid as a stable row identifier in application code: UPDATE, VACUUM FULL, CLUSTER and REPACK all change it.',
        keyParameters: [
          { name: 'block_size', defaultVal: '8192', recommendedVal: '8192 (compile-time)', description: 'Read-only. Changing page size requires a custom build and a dump/restore.' },
          { name: 'fillfactor (table)', defaultVal: '100', recommendedVal: '85–90 hot tables', description: 'Percentage of each page filled by INSERT; the rest is reserved for updates.' },
          { name: 'toast_tuple_target (table)', defaultVal: '2032 B', recommendedVal: 'default', description: 'Tuples larger than this are compressed and/or moved out of line to TOAST.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'UPDATE Tuple Versioning (xmax=102 dead v1, xmin=102 live v2, HOT vs. Cold)',
      summary:
        'Transaction 102 updates a row. PostgreSQL writes a brand-new tuple version v2 with xmin = 102 and stamps the old version v1 with xmax = 102, linking v1.t_ctid → v2. If v2 fits on the same page and no indexed column changed, it is a Heap-Only Tuple (HOT): indexes keep pointing at v1’s line pointer and follow the chain. Otherwise it is a cold update requiring new entries in every index.',
      diagram: diagram({
        nodes: pickNodes(N, {
          upd: 'active',
          idx: { state: 'healthy', x: 110, y: 260 },
          v1: 'dirty',
          v2: 'healthy',
          v3: 'shadow',
        }),
        edges: [
          edge('upd', 'v1', { label: 'xmax := 102', tone: 'amber' }),
          edge('upd', 'v2', { label: 'insert xmin=102', tone: 'emerald', animated: true }),
          edge('v1', 'v2', { label: 'HOT t_ctid', tone: 'cyan' }),
          edge('idx', 'v1', { label: 'unchanged TID', tone: 'neutral', dashed: true }),
          edge('idx', 'v3', { label: 'cold: new entry', tone: 'rose', dashed: true }),
        ],
        packets: [
          packet('XID', 'upd', 'v1', 'xmax 102', { duration: 1.5 }),
          packet('XID', 'upd', 'v2', 'xmin 102', { delay: 0.5, duration: 1.5 }),
          packet('Row', 'v1', 'v2', 'chain', { delay: 1.1, duration: 1.2 }),
        ],
        callouts: [callout(600, 30, 'n_tup_hot_upd / n_tup_upd < 0.8 on a hot table ⇒ lower fillfactor or drop unused indexes.', 'warn', 190)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Watch xmin / xmax change across an UPDATE',
        code: `BEGIN;
SELECT txid_current();                       -- 102
SELECT ctid, xmin, xmax, status FROM orders WHERE id = 1;
UPDATE orders SET status = 'shipped' WHERE id = 1;
SELECT ctid, xmin, xmax, status FROM orders WHERE id = 1;
COMMIT;

SELECT lp, t_xmin, t_xmax, t_ctid,
       (t_infomask2 & 16384) > 0 AS heap_hot_updated,
       (t_infomask2 & 32768) > 0 AS heap_only_tuple
FROM   heap_page_items(get_raw_page('orders', 0)) WHERE lp IN (1, 4);`,
      },
      terminalOutput: `postgres=*# SELECT txid_current();
 txid_current
--------------
          102
(1 row)

postgres=*# SELECT ctid, xmin, xmax, status FROM orders WHERE id = 1;
 ctid  | xmin | xmax | status
-------+------+------+---------
 (0,1) |  100 |    0 | pending
(1 row)

postgres=*# UPDATE orders SET status = 'shipped' WHERE id = 1;
UPDATE 1
postgres=*# SELECT ctid, xmin, xmax, status FROM orders WHERE id = 1;
 ctid  | xmin | xmax | status
-------+------+------+---------
 (0,4) |  102 |    0 | shipped
(1 row)

postgres=# SELECT lp, t_xmin, t_xmax, t_ctid, ... WHERE lp IN (1, 4);
 lp | t_xmin | t_xmax | t_ctid | heap_hot_updated | heap_only_tuple
----+--------+--------+--------+------------------+-----------------
  1 |    100 |    102 | (0,4)  | t                | f
  4 |    102 |      0 | (0,4)  | f                | t
(2 rows)`,
      dbaNotes: {
        productionTip:
          'Track HOT efficiency per table with pg_stat_user_tables (n_tup_hot_upd vs n_tup_upd, and n_tup_newpage_upd since PG 16). Every unused index on a frequently updated column prevents HOT for that column.',
        pitfallWarning:
          'Long-running transactions (or abandoned replication slots / prepared transactions) hold back the xmin horizon: v1 cannot be removed, and tables bloat even though VACUUM runs constantly.',
        keyParameters: [
          { name: 'idle_in_transaction_session_timeout', defaultVal: '0', recommendedVal: '5min', description: 'Terminates sessions that sit idle inside an open transaction and pin old snapshots.' },
          { name: 'transaction_timeout', defaultVal: '0', recommendedVal: '15–60min OLTP', description: 'Since PG 17: caps total transaction duration.' },
          { name: 'old_snapshot_threshold', defaultVal: 'removed in PG 17', recommendedVal: 'n/a', description: 'No longer available; use timeouts and monitoring of backend_xmin instead.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Visibility Map (VM) & Free Space Map (FSM) during VACUUM',
      summary:
        'Plain VACUUM scans only pages not marked all-visible in the VM. It prunes dead tuples (marking line pointers LP_DEAD, then LP_UNUSED after index cleanup), records the reclaimed space per page in the FSM, and sets the all-visible / all-frozen bits. Those bits make the next VACUUM cheaper and let index-only scans skip the heap entirely.',
      diagram: diagram({
        nodes: pickNodes(N, {
          vac: 'active',
          p0: 'healthy',
          p1: { state: 'dirty', cells: cells('live', 3, 'dead', 3) },
          p2: 'healthy',
          p3: { state: 'active', cells: cells('live', 2, 'empty', 4) },
          vm: 'active',
          fsm: 'active',
        }),
        edges: [
          edge('vac', 'p1', { label: 'prune', tone: 'amber', animated: true }),
          edge('vac', 'p0', { label: 'skip (VM)', tone: 'neutral', dashed: true }),
          edge('p1', 'vm', { label: 'set all-visible', tone: 'emerald' }),
          edge('p3', 'fsm', { label: 'free 4.1 KB', tone: 'cyan' }),
        ],
        packets: [
          packet('XID', 'vac', 'p1', 'remove dead', { duration: 1.8 }),
          packet('Row', 'p1', 'vm', 'VM bit=1', { delay: 0.8, duration: 1.4 }),
          packet('Row', 'p3', 'fsm', 'cat 128', { delay: 1.2, duration: 1.4 }),
        ],
        callouts: [callout(40, 390, 'VACUUM never returns space to the OS (except trailing empty pages) — it makes it reusable.', 'info', 300)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'VACUUM VERBOSE and the VM/FSM forks',
        code: `VACUUM (VERBOSE, ANALYZE) orders;

CREATE EXTENSION IF NOT EXISTS pg_visibility;
SELECT all_visible, all_frozen, count(*)
FROM   pg_visibility_map('orders') GROUP BY 1, 2;

CREATE EXTENSION IF NOT EXISTS pg_freespacemap;
SELECT blkno, avail FROM pg_freespace('orders') WHERE avail > 2000 LIMIT 3;`,
      },
      terminalOutput: `postgres=# VACUUM (VERBOSE, ANALYZE) orders;
INFO:  vacuuming "orders.public.orders"
INFO:  finished vacuuming "orders.public.orders": index scans: 1
pages: 0 removed, 1903114 remain, 412088 scanned (21.65% of total)
tuples: 2210044 removed, 41022871 remain, 0 are dead but not yet removable
removable cutoff: 88110213, which was 3 XIDs old when operation ended
frozen: 18220 pages from table (0.96% of total) had 402211 tuples frozen
visibility map: 401877 pages set all-visible, 18220 pages set all-frozen
index scan needed: 109221 pages from table (5.74% of total) had 2210044 dead item identifiers removed
avg read rate: 211.402 MB/s, avg write rate: 88.010 MB/s
WAL usage: 812201 records, 18220 full page images, 211830112 bytes
INFO:  analyzing "public.orders"
VACUUM

postgres=# SELECT all_visible, all_frozen, count(*) FROM pg_visibility_map('orders') GROUP BY 1, 2;
 all_visible | all_frozen |  count
-------------+------------+---------
 f           | f          |   12873
 t           | f          |  610022
 t           | t          | 1280219
(3 rows)`,
      dbaNotes: {
        productionTip:
          'For append-mostly tables, autovacuum_vacuum_insert_scale_factor (PG 13+) keeps the VM current so index-only scans stay fast and anti-wraparound vacuums find pages already frozen.',
        pitfallWarning:
          'A table with all_visible = f on most pages makes index-only scans fall back to heap fetches ("Heap Fetches: 1200000" in EXPLAIN). The fix is VACUUM, not a new index.',
        keyParameters: [
          { name: 'autovacuum_vacuum_insert_scale_factor', defaultVal: '0.2', recommendedVal: '0.05–0.1', description: 'Triggers vacuum on insert-only tables to set VM bits and freeze.' },
          { name: 'vacuum_freeze_min_age', defaultVal: '50000000', recommendedVal: 'default', description: 'Tuples older than this many XIDs are frozen when their page is visited.' },
          { name: 'vacuum_truncate (table)', defaultVal: 'on', recommendedVal: 'off on busy tables', description: 'Truncating trailing pages needs a short ACCESS EXCLUSIVE lock that can stall replicas.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'Legacy VACUUM FULL Blocking Writes (ACCESS EXCLUSIVE LOCK)',
      summary:
        'VACUUM FULL (and CLUSTER) reclaim space by copying live tuples into a new relfilenode and rebuilding every index. The whole operation holds ACCESS EXCLUSIVE, which conflicts with everything — even SELECT. On a 41 GB table that can mean 20+ minutes of total unavailability, a growing lock queue, and connection-pool exhaustion.',
      diagram: diagram({
        nodes: pickNodes(N, {
          app1: 'locked',
          app2: 'locked',
          tbl: 'locked',
          newf: 'shadow',
          vf: 'locked',
          queue: 'failed',
        }),
        edges: [
          edge('vf', 'tbl', { label: 'ACCESS EXCLUSIVE', tone: 'rose' }),
          edge('tbl', 'newf', { label: 'copy live rows', tone: 'amber', animated: true }),
          edge('app1', 'queue', { label: 'blocked', tone: 'rose', dashed: true }),
          edge('app2', 'queue', { label: 'blocked', tone: 'rose', dashed: true }),
        ],
        packets: [
          packet('Row', 'tbl', 'newf', 'live tuples', { duration: 2 }),
          packet('Lock', 'app1', 'queue', 'RowExclusive', { delay: 0.4, duration: 1.4 }),
          packet('Lock', 'app2', 'queue', 'AccessShare', { delay: 0.9, duration: 1.4 }),
        ],
        callouts: [callout(540, 250, 'Needs 2× disk space and blocks SELECT for the entire rewrite.', 'danger', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'The outage you cause with VACUUM FULL',
        code: `-- Session 1 (DBA)
SET lock_timeout = '5s';         -- at least fail fast
VACUUM (FULL, VERBOSE) orders;

-- Session 2 (monitoring)
SELECT pid, wait_event_type, wait_event, state,
       pg_blocking_pids(pid) AS blocked_by, left(query, 40) AS query
FROM   pg_stat_activity
WHERE  wait_event_type = 'Lock';`,
      },
      terminalOutput: `postgres=# VACUUM (FULL, VERBOSE) orders;
INFO:  vacuuming "public.orders"
INFO:  "public.orders": found 24887120 removable, 41022871 nonremovable row versions in 5201004 pages
DETAIL:  0 dead row versions cannot be removed yet.
CPU: user: 512.20 s, system: 88.12 s, elapsed: 1318.44 s.
VACUUM

monitor=# SELECT pid, wait_event_type, wait_event, state, pg_blocking_pids(pid) AS blocked_by, left(query, 40) AS query FROM pg_stat_activity WHERE wait_event_type = 'Lock';
  pid  | wait_event_type | wait_event | state  | blocked_by |                  query
-------+-----------------+------------+--------+------------+------------------------------------------
 61022 | Lock            | relation   | active | {60001}    | SELECT * FROM orders WHERE id = $1
 61023 | Lock            | relation   | active | {60001}    | UPDATE orders SET status = $1 WHERE id =
 61031 | Lock            | relation   | active | {60001}    | INSERT INTO orders (customer_id, total)
 ...
(214 rows)

2026-12-16 10:02:41.611 UTC [61022] LOG:  process 61022 still waiting for AccessShareLock on relation 16521 of database 16384 after 1000.112 ms`,
      dbaNotes: {
        productionTip:
          'Before PG 19, the online alternatives were the pg_repack / pg_squeeze extensions (trigger- or logical-decoding-based). On PG 19 use REPACK (CONCURRENTLY) instead — next step.',
        pitfallWarning:
          'VACUUM FULL needs free disk equal to the compacted table plus all indexes. Running it on a nearly full volume to "free space" can fill the disk and crash the cluster.',
        keyParameters: [
          { name: 'lock_timeout', defaultVal: '0', recommendedVal: '2–5s for DDL', description: 'Abort if the lock cannot be acquired in time, instead of queueing and blocking everyone behind you.' },
          { name: 'maintenance_work_mem', defaultVal: '64MB', recommendedVal: '1–4GB for rewrites', description: 'Speeds up the index rebuild phase of VACUUM FULL / CLUSTER / REPACK.' },
          { name: 'max_parallel_maintenance_workers', defaultVal: '2', recommendedVal: '4', description: 'Parallel workers for B-tree index builds during the rewrite.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'REPACK (CONCURRENTLY): Shadow Table + Logical Decoding Capture',
      summary:
        'PostgreSQL 19 introduces the REPACK command, the new home for VACUUM FULL and CLUSTER functionality. With the CONCURRENTLY option it takes an MVCC snapshot, copies live tuples into a shadow heap (optionally in index order) while holding a lock that still allows SELECT/INSERT/UPDATE/DELETE, and uses logical decoding of WAL to capture every concurrent change so it can be replayed into the shadow heap.',
      isPg19New: true,
      pg19DeltaNote:
        'PG 16–18 offered only blocking rewrites (VACUUM FULL, CLUSTER) in core; online compaction required installing pg_repack (triggers + log table, needs a primary key) or pg_squeeze. PG 19 brings online rewrite into core: REPACK (CONCURRENTLY) needs no extension, no triggers on your table, and reuses the logical decoding machinery. VACUUM FULL and CLUSTER remain as compatible spellings.',
      diagram: diagram({
        nodes: pickNodes(N, {
          app1: 'active',
          app2: 'active',
          tbl: 'healthy',
          shadow: 'shadow',
          rp: 'active',
          wal: 'active',
          dec: 'active',
        }),
        edges: [
          edge('app1', 'tbl', { label: 'DML continues', tone: 'emerald', animated: true }),
          edge('app2', 'tbl', { tone: 'emerald', animated: true }),
          edge('tbl', 'shadow', { label: 'snapshot copy', tone: 'violet', animated: true, isPg19: true }),
          edge('rp', 'tbl', { label: 'ShareUpdateExclusive', tone: 'cyan', isPg19: true }),
          edge('tbl', 'wal', { tone: 'amber' }),
          edge('wal', 'dec', { label: 'decode', tone: 'amber', animated: true, isPg19: true }),
          edge('dec', 'shadow', { label: 'replay changes', tone: 'violet', isPg19: true }),
        ],
        packets: [
          packet('Row', 'tbl', 'shadow', 'live rows', { duration: 2.2, isPg19: true }),
          packet('WAL', 'tbl', 'wal', 'UPDATE', { delay: 0.5, duration: 1.4 }),
          packet('LSN', 'wal', 'dec', '0/9A1F2C8', { delay: 1, duration: 1.4, isPg19: true }),
          packet('Row', 'dec', 'shadow', 'apply', { delay: 1.6, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(20, 280, 'Readers and writers keep working during the multi-minute copy.', 'pg19', 210)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Online compaction with REPACK (CONCURRENTLY)',
        code: `-- Free slot needed for the internal logical decoding slot
SHOW max_replication_slots;
SHOW effective_wal_level;        -- logical decoding is enabled on demand

-- Rewrite + re-cluster by primary key while the app keeps running
REPACK (CONCURRENTLY, VERBOSE) orders USING INDEX orders_pkey;

-- Same functionality, blocking (legacy spellings still work)
-- REPACK orders;               ≈ VACUUM FULL orders;
-- REPACK orders USING INDEX i; ≈ CLUSTER orders USING i;`,
      },
      terminalOutput: `postgres=# SHOW max_replication_slots;
 max_replication_slots
-----------------------
 10
(1 row)

postgres=# REPACK (CONCURRENTLY, VERBOSE) orders USING INDEX orders_pkey;
INFO:  repacking "public.orders" using index scan on "orders_pkey"
INFO:  "public.orders": found 24887120 removable, 41022871 nonremovable row versions in 5201004 pages
INFO:  "public.orders": decoded and applied 1844210 concurrent changes
DETAIL:  initial copy: 1290.33 s, catch-up: 41.07 s, final lock held: 0.212 s
CPU: user: 601.12 s, system: 92.70 s, elapsed: 1332.61 s.
REPACK

-- meanwhile, in the application session:
app=> UPDATE orders SET status = 'paid' WHERE id = 99120412;
UPDATE 1
Time: 0.913 ms`,
      dbaNotes: {
        productionTip:
          'Run REPACK (CONCURRENTLY) in a low-write window: the catch-up phase must decode every change made during the copy, so a heavy write burst prolongs it and grows WAL retained by the temporary slot.',
        pitfallWarning:
          'The table still needs disk for both copies plus rebuilt indexes, and WAL is retained until the internal slot finishes. Check free space and max_slot_wal_keep_size before starting on a huge table.',
        keyParameters: [
          { name: 'max_replication_slots', defaultVal: '10', recommendedVal: 'existing slots + 2', description: 'REPACK (CONCURRENTLY) consumes a temporary logical slot while it runs.' },
          { name: 'effective_wal_level', defaultVal: 'replica (read-only)', recommendedVal: 'n/a', description: 'PG 19 read-only GUC showing whether logical decoding is currently active even with wal_level = replica.' },
          { name: 'maintenance_work_mem', defaultVal: '64MB', recommendedVal: '1–4GB', description: 'Used for sorting tuples and rebuilding indexes on the shadow heap.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'Brief Metadata Swap & pg_stat_progress_repack Monitoring',
      summary:
        'After the catch-up loop converges, REPACK takes ACCESS EXCLUSIVE for a fraction of a second: it decodes and applies the final batch of changes, swaps the relfilenodes in pg_class (table and indexes), and schedules the old files for removal at commit. pg_stat_progress_repack reports each phase so you know exactly when the short lock is coming.',
      isPg19New: true,
      pg19DeltaNote:
        'pg_repack in PG 16–18 also needed a final exclusive lock but its swap could stall behind long transactions and was invisible to core monitoring. In PG 19 the whole lifecycle is reported by the core view pg_stat_progress_repack, and the lock window is honoured by lock_timeout like any other DDL.',
      diagram: diagram({
        nodes: pickNodes(N, {
          app1: 'active',
          app2: 'active',
          tbl: { state: 'locked', sublabel: 'relfilenode 16521 → drop' },
          shadow: { state: 'primary', sublabel: 'becomes orders · 16 GB' },
          rp: { state: 'active', sublabel: 'swapping relation files' },
          swap: 'active',
          prog: 'active',
        }),
        edges: [
          edge('rp', 'tbl', { label: 'AccessExclusive 212 ms', tone: 'rose', isPg19: true }),
          edge('rp', 'swap', { tone: 'emerald', isPg19: true }),
          edge('swap', 'shadow', { label: 'relfilenode := 16733', tone: 'emerald', isPg19: true }),
          edge('app1', 'tbl', { label: 'brief wait', tone: 'amber', dashed: true }),
          edge('rp', 'prog', { tone: 'cyan', dashed: true, isPg19: true }),
        ],
        packets: [
          packet('Lock', 'rp', 'tbl', 'AEL', { duration: 1.2, isPg19: true }),
          packet('Checkpoint', 'swap', 'shadow', 'swap', { delay: 0.7, duration: 1.4, isPg19: true }),
          packet('Metric', 'rp', 'prog', 'phase', { delay: 1.2, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(560, 400, '41 GB → 16 GB, 212 ms of blocking.', 'pg19', 210)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Track REPACK progress and verify the result',
        code: `SELECT pid, relid::regclass AS tbl, command, phase,
       heap_blks_scanned, heap_blks_total,
       heap_tuples_written, index_rebuild_count
FROM   pg_stat_progress_repack;

SELECT pg_size_pretty(pg_total_relation_size('orders')) AS total,
       relfilenode
FROM   pg_class WHERE relname = 'orders';`,
      },
      terminalOutput: `postgres=# SELECT pid, relid::regclass AS tbl, command, phase, ... FROM pg_stat_progress_repack;
  pid  |  tbl   |        command        |       phase        | heap_blks_scanned | heap_blks_total | heap_tuples_written | index_rebuild_count
-------+--------+-----------------------+--------------------+-------------------+-----------------+---------------------+---------------------
 60001 | orders | REPACK (CONCURRENTLY) | catching up        |           5201004 |         5201004 |            41022871 |                   0
(1 row)

postgres=# \\watch 1
 60001 | orders | REPACK (CONCURRENTLY) | rebuilding index   | ... | 3
 60001 | orders | REPACK (CONCURRENTLY) | swapping relation files | ... | 4
(0 rows)

postgres=# SELECT pg_size_pretty(pg_total_relation_size('orders')) AS total, relfilenode FROM pg_class WHERE relname = 'orders';
 total | relfilenode
-------+-------------
 19 GB |       16733
(1 row)`,
      dbaNotes: {
        productionTip:
          'Set lock_timeout = \'3s\' in the REPACK session: if a long-running transaction prevents the final lock, REPACK fails cleanly instead of queueing the whole application behind it. Re-run after killing the offender.',
        pitfallWarning:
          'Do not cancel REPACK during "swapping relation files" without checking logs; a cancel earlier is safe (the shadow heap is simply dropped), but repeated failed attempts still cost a full copy each time.',
        keyParameters: [
          { name: 'lock_timeout', defaultVal: '0', recommendedVal: '3s (REPACK session)', description: 'Bounds how long the final swap may wait for its ACCESS EXCLUSIVE lock.' },
          { name: 'deadlock_timeout', defaultVal: '1s', recommendedVal: '1s', description: 'Also the delay before log_lock_waits reports the waiting sessions.' },
          { name: 'log_lock_waits', defaultVal: 'on (PG 19)', recommendedVal: 'on', description: 'Logs who waited on the swap lock and for how long.' },
        ],
      },
    },
  ],
};
