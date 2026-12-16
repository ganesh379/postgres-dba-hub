import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  s1: { label: 'S1 · long SELECT', sublabel: 'ACCESS SHARE (granted)', x: 110, y: 80, w: 170, kind: 'client', tooltip: 'A 10-minute report holding ACCESS SHARE on orders. Harmless on its own: it only conflicts with ACCESS EXCLUSIVE.' },
  s2: { label: 'S2 · ALTER TABLE', sublabel: 'ACCESS EXCLUSIVE (waiting)', x: 110, y: 210, w: 180, kind: 'client', tooltip: 'DDL needing ACCESS EXCLUSIVE. It waits for S1, and while it waits it sits at the head of the lock queue.' },
  s3: { label: 'S3…S240 · SELECT', sublabel: 'ACCESS SHARE (queued!)', x: 110, y: 340, w: 180, kind: 'client', tooltip: 'New readers are compatible with S1 but NOT with the queued ACCESS EXCLUSIVE request ahead of them, so they queue too. This is how a "quick" ALTER causes an outage.' },
  lm: { label: 'lock manager', sublabel: 'relation orders', x: 430, y: 210, w: 170, h: 70, kind: 'memory', tooltip: 'Shared hash table of heavyweight locks (LOCK tags) plus per-backend fast-path slots for weak relation locks.', cells: cells('live', 1, 'hot', 1, 'dirty', 8) },
  mx: { label: 'conflict matrix', sublabel: '8 lock modes', x: 660, y: 100, w: 170, kind: 'config', tooltip: 'ACCESS SHARE < ROW SHARE < ROW EXCLUSIVE < SHARE UPDATE EXCLUSIVE < SHARE < SHARE ROW EXCLUSIVE < EXCLUSIVE < ACCESS EXCLUSIVE. Only ACCESS EXCLUSIVE conflicts with plain SELECT.' },
  q: { label: 'wait queue', sublabel: 'FIFO behind S2', x: 660, y: 320, w: 170, kind: 'memory', tooltip: 'Waiters are granted in order; a waiting strong lock blocks later weak requests to prevent starvation.', cells: cells('hot', 10) },
  w1: { label: 'worker A', sublabel: 'FOR UPDATE SKIP LOCKED', x: 120, y: 80, w: 180, kind: 'client', tooltip: 'Job-queue worker taking the first unlocked job; locked rows are skipped instead of waited on.' },
  w2: { label: 'worker B', sublabel: 'FOR UPDATE SKIP LOCKED', x: 120, y: 200, w: 180, kind: 'client', tooltip: 'A second worker gets a different job instantly — no contention.' },
  fk: { label: 'INSERT order_items', sublabel: 'FK → FOR KEY SHARE', x: 120, y: 330, w: 180, kind: 'client', tooltip: 'Foreign-key checks take FOR KEY SHARE on the parent row. Many concurrent child inserts on the same parent create a MultiXact.' },
  r1: { label: 'job 1', sublabel: 'xmax = 811 (locked)', x: 420, y: 80, w: 160, kind: 'page', tooltip: 'Row locks are stored in the tuple’s xmax + infomask bits — not in the shared lock table — so locking millions of rows costs no memory.' },
  r2: { label: 'job 2', sublabel: 'xmax = 812 (locked)', x: 420, y: 200, w: 160, kind: 'page', tooltip: 'Second job locked by worker B.' },
  r3: { label: 'customer 7', sublabel: 'xmax = multixact 9001', x: 420, y: 330, w: 170, kind: 'page', isPg19: false, tooltip: 'Several share-lockers at once: xmax holds a MultiXactId pointing to a member list in pg_multixact.' },
  mxm: { label: 'pg_multixact', sublabel: 'offsets → members (64-bit)', x: 660, y: 330, w: 190, h: 70, kind: 'storage', isPg19: true, tooltip: 'PG 19 widens multixact member offsets to 64 bits, eliminating the separate 2^32 member-space wraparound that previously forced emergency vacuums.', cells: cells('live', 6, 'new', 4) },
  t1: { label: 'T1', sublabel: 'holds row A · wants B', x: 150, y: 120, w: 160, kind: 'client', tooltip: 'Transaction 1 updated account A and now tries to update account B.' },
  t2: { label: 'T2', sublabel: 'holds row B · wants A', x: 650, y: 120, w: 160, kind: 'client', tooltip: 'Transaction 2 updated B and now tries to update A — a cycle.' },
  ra: { label: 'account A', sublabel: 'locked by T1', x: 400, y: 70, w: 140, kind: 'page', tooltip: 'Row lock held by T1.' },
  rb: { label: 'account B', sublabel: 'locked by T2', x: 400, y: 200, w: 140, kind: 'page', tooltip: 'Row lock held by T2.' },
  dd: { label: 'deadlock detector', sublabel: 'after deadlock_timeout', x: 400, y: 350, w: 190, tooltip: 'A waiting backend runs the detector only after waiting deadlock_timeout. It searches the waits-for graph and aborts one transaction in the cycle.' },
  rc: { label: 'READ COMMITTED', sublabel: 'snapshot per statement', x: 150, y: 90, w: 200, kind: 'client', tooltip: 'Each statement takes a fresh snapshot, so two SELECTs in one transaction can see different committed data.' },
  rr: { label: 'REPEATABLE READ', sublabel: 'snapshot per transaction', x: 150, y: 330, w: 200, kind: 'client', tooltip: 'The first statement’s snapshot is reused for the whole transaction. Concurrent updates to rows you then modify raise a serialization error.' },
  wr: { label: 'writer T9', sublabel: 'UPDATE price; COMMIT', x: 650, y: 210, w: 170, kind: 'client', tooltip: 'Concurrent transaction committing between the reader’s two statements.' },
  snap1: { label: 'snapshot @t1', sublabel: 'xmin 900 xmax 905', x: 400, y: 90, w: 170, kind: 'memory', tooltip: 'A snapshot = (xmin, xmax, in-progress xids). Tuples are visible if created by a committed xid not in the list and below xmax.' },
  snap2: { label: 'snapshot @t2', sublabel: 'sees T9 commit', x: 400, y: 200, w: 170, kind: 'memory', tooltip: 'Second statement in READ COMMITTED: new snapshot includes T9.' },
  snap3: { label: 'snapshot @t1 (kept)', sublabel: 'T9 invisible', x: 400, y: 330, w: 170, kind: 'memory', tooltip: 'REPEATABLE READ keeps the first snapshot; T9’s change stays invisible.' },
  sa: { label: 'T-A: on-call check', sublabel: 'SELECT count(*) on_call', x: 140, y: 90, w: 190, kind: 'client', tooltip: 'Classic write-skew: each doctor checks that someone else is on call, then goes off call.' },
  sbb: { label: 'T-B: on-call check', sublabel: 'SELECT count(*) on_call', x: 140, y: 330, w: 190, kind: 'client', tooltip: 'Same check concurrently; under REPEATABLE READ both would commit and nobody is on call.' },
  pl: { label: 'SIReadLock', sublabel: 'predicate: doctors', x: 420, y: 210, w: 170, h: 66, kind: 'memory', tooltip: 'Serializable transactions record what they read as SIRead predicate locks (tuple/page/relation granularity). These never block; they track rw-dependencies.', cells: cells('pinned', 6, 'empty', 4) },
  ssi: { label: 'SSI conflict check', sublabel: 'rw-antidependency cycle', x: 660, y: 210, w: 180, tooltip: 'When two rw-conflicts form a dangerous structure, one transaction is aborted with SQLSTATE 40001 and must be retried.' },
  lw: { label: 'log_lock_waits', sublabel: 'default on', x: 150, y: 90, w: 170, kind: 'config', isPg19: true, tooltip: 'PG 19 enables log_lock_waits by default: any lock wait longer than deadlock_timeout is logged with the blocker’s PID and query.' },
  sl: { label: 'pg_stat_lock', sublabel: 'waits per lock type', x: 150, y: 330, w: 170, kind: 'config', isPg19: true, tooltip: 'PG 19 cumulative statistics view: number of waits, total wait time and related counters per lock type since the last reset.' },
  blocker: { label: 'blocker pid 81220', sublabel: 'idle in transaction', x: 430, y: 90, w: 190, kind: 'client', tooltip: 'Typical root cause: a session that opened a transaction, locked rows and went idle.' },
  waiter: { label: 'waiters ×37', sublabel: 'Lock:transactionid', x: 430, y: 330, w: 190, kind: 'client', tooltip: 'Sessions stuck behind the blocker.' },
  logf: { label: 'postgresql.log', sublabel: 'still waiting … after 1000 ms', x: 660, y: 210, w: 200, kind: 'storage', tooltip: 'The log line names the lock, the holders and the queue — enough for a post-mortem even if nobody was watching.' },
};

export const mod05: DbaModule = {
  id: 'mod05',
  slug: 'concurrency-locks-multixacts-isolation',
  part: 'core-pg19',
  number: 5,
  title: 'Concurrency, Locks, 64-Bit Multixacts & Isolation Levels',
  subtitle: 'Heavyweight and row locks, deadlocks, snapshot semantics per isolation level, SSI, and PostgreSQL 19 lock observability.',
  docsReference: 'Official Docs Ch. 13, 53',
  pg19Highlights: ['64-bit multixact member offsets', 'log_lock_waits on by default', 'pg_stat_lock view'],
  steps: [
    {
      stepNumber: 1,
      title: 'Heavyweight Relation Lock Matrix (ACCESS SHARE vs. ACCESS EXCLUSIVE Queue Blocking)',
      summary:
        'Every statement takes a relation lock: SELECT → ACCESS SHARE, DML → ROW EXCLUSIVE, VACUUM → SHARE UPDATE EXCLUSIVE, most ALTER TABLE → ACCESS EXCLUSIVE. Locks are granted in queue order, so an ALTER TABLE waiting behind one long SELECT also blocks every SELECT that arrives after it. A sub-second DDL can therefore cause a multi-minute outage.',
      diagram: diagram({
        nodes: pickNodes(N, { s1: 'healthy', s2: 'locked', s3: 'locked', lm: 'active', mx: 'idle', q: 'failed' }),
        edges: [
          edge('s1', 'lm', { label: 'granted', tone: 'emerald' }),
          edge('s2', 'lm', { label: 'waits for S1', tone: 'rose', animated: true }),
          edge('s3', 'q', { label: 'queued behind S2', tone: 'rose', dashed: true }),
          edge('mx', 'lm', { tone: 'neutral', dashed: true }),
          edge('lm', 'q', { tone: 'amber' }),
        ],
        packets: [
          packet('Lock', 's2', 'lm', 'AccessExclusive', { duration: 1.5 }),
          packet('Lock', 's3', 'q', 'AccessShare', { delay: 0.7, duration: 1.5 }),
        ],
        callouts: [callout(330, 400, 'Always SET lock_timeout before DDL on busy tables, and retry.', 'warn', 260)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Safe DDL pattern + find the lock chain',
        code: `SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;      -- fails fast instead of queueing

SELECT a.pid, a.wait_event_type, l.mode, l.granted,
       pg_blocking_pids(a.pid) AS blocked_by,
       now() - a.query_start   AS waiting, left(a.query, 35) AS query
FROM   pg_stat_activity a
JOIN   pg_locks l ON l.pid = a.pid AND l.relation = 'orders'::regclass
ORDER  BY l.granted DESC, a.query_start;`,
      },
      terminalOutput: `postgres=# SET lock_timeout = '3s';
SET
postgres=# ALTER TABLE orders ADD COLUMN note text;
ERROR:  canceling statement due to lock timeout
CONTEXT:  waiting for AccessExclusiveLock on relation 16521 of database 16384

postgres=# SELECT a.pid, a.wait_event_type, l.mode, l.granted, pg_blocking_pids(a.pid) AS blocked_by, ...;
  pid  | wait_event_type |        mode         | granted | blocked_by |    waiting      |               query
-------+-----------------+---------------------+---------+------------+-----------------+-------------------------------------
 80112 |                 | AccessShareLock     | t       | {}         | 00:09:41.220113 | SELECT region, sum(total) FROM orde
 80901 | Lock            | AccessExclusiveLock | f       | {80112}    | 00:00:12.004021 | ALTER TABLE orders ALTER COLUMN tot
 80950 | Lock            | AccessShareLock     | f       | {80901}    | 00:00:11.887210 | SELECT * FROM orders WHERE id = $1
(3 rows)`,
      dbaNotes: {
        productionTip:
          'Wrap migrations in a retry loop with lock_timeout = 2–5s. Prefer operations that take weaker locks: CREATE INDEX CONCURRENTLY, ADD CONSTRAINT … NOT VALID then VALIDATE CONSTRAINT, ATTACH PARTITION.',
        pitfallWarning:
          'Adding a column with a volatile default, changing a column type, or SET NOT NULL without a validated CHECK constraint rewrite or scan the table under ACCESS EXCLUSIVE.',
        keyParameters: [
          { name: 'lock_timeout', defaultVal: '0', recommendedVal: '2–5s for DDL sessions', description: 'Abort any statement waiting longer than this for a lock.' },
          { name: 'statement_timeout', defaultVal: '0', recommendedVal: '30s–5min per role', description: 'Caps runtime of any statement, including the long SELECT at the head.' },
          { name: 'max_locks_per_transaction', defaultVal: '128 (PG 19)', recommendedVal: '128–256', description: 'Sizes the shared lock table (× max_connections). Doubled from 64 in PG 19.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'Row-Level Locks (FOR UPDATE, FOR NO KEY UPDATE, SKIP LOCKED) & 64-Bit Multixact Member Offsets',
      summary:
        'Row locks live in the tuple itself (xmax + infomask), so they cost no shared memory. UPDATE takes FOR NO KEY UPDATE unless a key column changes; FK checks take FOR KEY SHARE, which is compatible with it. SKIP LOCKED turns a table into a contention-free job queue. When several transactions share-lock one row, xmax holds a MultiXactId whose member list lives in pg_multixact — and in PostgreSQL 19 those member offsets are 64-bit.',
      isPg19New: true,
      pg19DeltaNote:
        'In PG 16–18 multixact member offsets were 32-bit: FK-heavy or SELECT … FOR SHARE workloads could exhaust the 4-billion member space long before multixact IDs themselves, triggering "multixact members limit exceeded" errors and emergency anti-wraparound vacuums. PG 19 widens member offsets to 64 bits, removing member-space wraparound; multixact ID freezing (autovacuum_multixact_freeze_max_age) still applies.',
      diagram: diagram({
        nodes: pickNodes(N, { w1: 'active', w2: 'active', fk: 'active', r1: 'locked', r2: 'locked', r3: 'dirty', mxm: 'active' }),
        edges: [
          edge('w1', 'r1', { label: 'locks job 1', tone: 'emerald' }),
          edge('w2', 'r1', { label: 'skip', tone: 'neutral', dashed: true }),
          edge('w2', 'r2', { label: 'locks job 2', tone: 'emerald' }),
          edge('fk', 'r3', { label: 'FOR KEY SHARE ×12', tone: 'amber', animated: true }),
          edge('r3', 'mxm', { label: 'members', tone: 'violet', isPg19: true }),
        ],
        packets: [
          packet('XID', 'w1', 'r1', 'xmax 811', { duration: 1.3 }),
          packet('XID', 'w2', 'r2', 'xmax 812', { delay: 0.5, duration: 1.3 }),
          packet('Lock', 'r3', 'mxm', 'offset 2^33', { delay: 1, duration: 1.5, isPg19: true }),
        ],
        callouts: [callout(590, 40, 'No more "multixact members limit exceeded" emergencies.', 'pg19', 200)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Job queue with SKIP LOCKED + multixact health',
        code: `-- Worker loop: claim one job without waiting on others
WITH next AS (
  SELECT id FROM jobs
  WHERE  status = 'queued'
  ORDER  BY priority DESC, id
  FOR UPDATE SKIP LOCKED
  LIMIT  1
)
UPDATE jobs j SET status = 'running', started_at = now()
FROM   next WHERE j.id = next.id
RETURNING j.id;

-- Multixact age per database
SELECT datname, mxid_age(datminmxid) AS mxid_age
FROM   pg_database ORDER BY 2 DESC;`,
      },
      terminalOutput: `postgres=# WITH next AS (SELECT id FROM jobs WHERE status = 'queued' ORDER BY priority DESC, id FOR UPDATE SKIP LOCKED LIMIT 1) UPDATE jobs j ... RETURNING j.id;
   id
---------
 4402117
(1 row)

UPDATE 1
postgres=# SELECT datname, mxid_age(datminmxid) AS mxid_age FROM pg_database ORDER BY 2 DESC;
  datname  | mxid_age
-----------+----------
 orders    | 18220411
 postgres  |   112044
 template1 |   112044
(3 rows)

$ pg_controldata "$PGDATA" | grep -i multi
Latest checkpoint's NextMultiXactId:  81220133
Latest checkpoint's NextMultiOffset:  6401221880412
Latest checkpoint's oldestMultiXid:   63000112`,
      dbaNotes: {
        productionTip:
          'Use FOR NO KEY UPDATE (the default for UPDATE) and avoid FOR UPDATE in application SELECTs unless you change key columns — FOR UPDATE conflicts with FK checks and creates needless multixacts.',
        pitfallWarning:
          'SKIP LOCKED gives an inconsistent view by design; never use it for reports or anything needing all rows. Index the queue on (status, priority, id) or workers will scan locked rows repeatedly.',
        keyParameters: [
          { name: 'autovacuum_multixact_freeze_max_age', defaultVal: '400000000', recommendedVal: 'default', description: 'Multixact age forcing an anti-wraparound vacuum.' },
          { name: 'multixact_member_buffers', defaultVal: '32', recommendedVal: '64–256 FK-heavy', description: 'SLRU cache for multixact members (PG 17+ configurable).' },
          { name: 'multixact_offset_buffers', defaultVal: '16', recommendedVal: '32–128', description: 'SLRU cache for multixact offsets.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Deadlock Detection Graph & deadlock_timeout Resolution',
      summary:
        'T1 locks account A then requests B; T2 locks B then requests A. Neither can proceed. Checking for cycles on every wait would be expensive, so a backend only builds the waits-for graph after it has waited deadlock_timeout (1s). If it finds a cycle it aborts itself with SQLSTATE 40P01, releasing its locks so the other transaction continues.',
      diagram: diagram({
        nodes: pickNodes(N, { t1: 'locked', t2: 'failed', ra: 'locked', rb: 'locked', dd: 'active' }),
        edges: [
          edge('t1', 'ra', { label: 'holds', tone: 'emerald' }),
          edge('t2', 'rb', { label: 'holds', tone: 'emerald' }),
          edge('t1', 'rb', { label: 'waits', tone: 'rose', animated: true }),
          edge('t2', 'ra', { label: 'waits', tone: 'rose', animated: true }),
          edge('dd', 't2', { label: 'abort 40P01', tone: 'rose', dashed: true }),
        ],
        packets: [
          packet('Lock', 't1', 'rb', 'ShareLock', { duration: 1.4 }),
          packet('Lock', 't2', 'ra', 'ShareLock', { delay: 0.5, duration: 1.4 }),
          packet('Heartbeat', 'dd', 't2', 'cycle!', { delay: 1.3, duration: 1.4 }),
        ],
        callouts: [callout(20, 220, 'Fix: lock rows in a consistent order (ORDER BY id … FOR UPDATE).', 'success', 200)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Reproduce and prevent a deadlock',
        code: `-- Session 1                                   -- Session 2
BEGIN;                                           BEGIN;
UPDATE accounts SET bal = bal - 10 WHERE id = 1; UPDATE accounts SET bal = bal - 5 WHERE id = 2;
UPDATE accounts SET bal = bal + 10 WHERE id = 2; UPDATE accounts SET bal = bal + 5 WHERE id = 1;

-- Prevention: always lock in key order
SELECT id FROM accounts WHERE id IN (1, 2) ORDER BY id FOR NO KEY UPDATE;

SELECT datname, deadlocks FROM pg_stat_database WHERE datname = current_database();`,
      },
      terminalOutput: `-- session 2 after ~1s:
ERROR:  deadlock detected
DETAIL:  Process 81302 waits for ShareLock on transaction 9120; blocked by process 81301.
Process 81301 waits for ShareLock on transaction 9121; blocked by process 81302.
HINT:  See server log for query details.
CONTEXT:  while updating tuple (0,1) in relation "accounts"

-- session 1:
UPDATE 1

postgres=# SELECT datname, deadlocks FROM pg_stat_database WHERE datname = current_database();
 datname | deadlocks
---------+-----------
 bank    |       417
(1 row)`,
      dbaNotes: {
        productionTip:
          'Treat 40P01 and 40001 as retryable errors in the application’s transaction wrapper. A steadily rising pg_stat_database.deadlocks counter points at code paths that lock rows in inconsistent order.',
        pitfallWarning:
          'Lowering deadlock_timeout to 10ms burns CPU on every short lock wait. Keep it ≥ your typical transaction duration (default 1s is usually right).',
        keyParameters: [
          { name: 'deadlock_timeout', defaultVal: '1s', recommendedVal: '1s', description: 'Wait before running deadlock detection; also the log_lock_waits threshold.' },
          { name: 'log_lock_waits', defaultVal: 'on (PG 19)', recommendedVal: 'on', description: 'Log waits longer than deadlock_timeout.' },
          { name: 'max_pred_locks_per_transaction', defaultVal: '64', recommendedVal: '64–256 (SSI)', description: 'Predicate lock table sizing for serializable transactions.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'Read Committed Snapshot-Per-Statement vs. Repeatable Read Snapshot-Per-Transaction',
      summary:
        'In READ COMMITTED (the default) each statement takes a new snapshot: a second SELECT sees rows committed meanwhile, and an UPDATE that finds a concurrently updated row re-evaluates its WHERE on the newest version. In REPEATABLE READ the snapshot is taken at the first statement and reused, giving a stable view; trying to update a row changed after that snapshot fails with a serialization error.',
      diagram: diagram({
        nodes: pickNodes(N, { rc: 'active', rr: 'standby', wr: 'active', snap1: 'healthy', snap2: 'active', snap3: 'standby' }),
        edges: [
          edge('rc', 'snap1', { label: 'stmt 1', tone: 'cyan' }),
          edge('rc', 'snap2', { label: 'stmt 2', tone: 'cyan' }),
          edge('rr', 'snap3', { label: 'stmt 1 + 2', tone: 'violet' }),
          edge('wr', 'snap2', { label: 'commit visible', tone: 'emerald', animated: true }),
          edge('wr', 'snap3', { label: 'invisible', tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('XID', 'wr', 'snap2', 'xid 905 ✓', { duration: 1.5 }),
          packet('XID', 'wr', 'snap3', 'xid 905 ✗', { delay: 0.8, duration: 1.5 }),
        ],
        callouts: [callout(560, 330, 'RR is perfect for consistent reports & pg_dump; retry writes on 40001.', 'info', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Same transaction, two isolation levels',
        code: `BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT price FROM products WHERE id = 1;   -- 10.00
-- (other session: UPDATE products SET price = 12 WHERE id = 1; COMMIT;)
SELECT price FROM products WHERE id = 1;   -- 12.00
COMMIT;

BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT price FROM products WHERE id = 1;   -- 12.00
-- (other session: UPDATE products SET price = 15 WHERE id = 1; COMMIT;)
SELECT price FROM products WHERE id = 1;   -- still 12.00
UPDATE products SET price = price * 1.1 WHERE id = 1;
ROLLBACK;`,
      },
      terminalOutput: `postgres=*# SELECT price FROM products WHERE id = 1;
 price
-------
 10.00
(1 row)

postgres=*# SELECT price FROM products WHERE id = 1;
 price
-------
 12.00
(1 row)

COMMIT
postgres=*# SELECT price FROM products WHERE id = 1;
 price
-------
 12.00
(1 row)

postgres=*# UPDATE products SET price = price * 1.1 WHERE id = 1;
ERROR:  could not serialize access due to concurrent update
postgres=!# ROLLBACK;
ROLLBACK`,
      dbaNotes: {
        productionTip:
          'Run analytics that must be internally consistent (multi-query reports, exports) in REPEATABLE READ READ ONLY. pg_dump uses exactly this to get a consistent dump without blocking writers.',
        pitfallWarning:
          'Long REPEATABLE READ transactions keep their snapshot’s xmin, preventing VACUUM from removing dead tuples cluster-wide. Run big reports on a replica with hot_standby_feedback considered carefully.',
        keyParameters: [
          { name: 'default_transaction_isolation', defaultVal: 'read committed', recommendedVal: 'read committed', description: 'Isolation level for new transactions.' },
          { name: 'idle_in_transaction_session_timeout', defaultVal: '0', recommendedVal: '1–5min', description: 'Kills sessions holding a snapshot while idle.' },
          { name: 'transaction_timeout', defaultVal: '0', recommendedVal: 'workload specific', description: 'Upper bound for any transaction’s total duration (PG 17+).' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'Serializable Snapshot Isolation (SSI) & Predicate Locks (SIReadLock)',
      summary:
        'SERIALIZABLE in PostgreSQL is SSI: transactions run on snapshots like REPEATABLE READ but also record SIRead predicate locks on what they read. These locks never block. When the system detects a dangerous structure of read/write antidependencies — e.g. write skew where two doctors both go off call after each saw the other on call — it aborts one transaction with 40001 so the outcome equals some serial order.',
      diagram: diagram({
        nodes: pickNodes(N, { sa: 'active', sbb: 'active', pl: 'active', ssi: 'failed' }),
        edges: [
          edge('sa', 'pl', { label: 'SIRead doctors', tone: 'cyan' }),
          edge('sbb', 'pl', { label: 'SIRead doctors', tone: 'cyan' }),
          edge('pl', 'ssi', { label: 'rw-conflict ×2', tone: 'amber', animated: true }),
          edge('ssi', 'sbb', { label: '40001 retry', tone: 'rose', dashed: true }),
        ],
        packets: [
          packet('Lock', 'sa', 'pl', 'predicate', { duration: 1.3 }),
          packet('Lock', 'sbb', 'pl', 'predicate', { delay: 0.4, duration: 1.3 }),
          packet('Heartbeat', 'pl', 'ssi', 'cycle', { delay: 1, duration: 1.3 }),
        ],
        callouts: [callout(560, 330, 'Business invariants hold without explicit locking — if you retry.', 'success', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Write-skew prevented by SERIALIZABLE',
        code: `-- Both sessions:
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT count(*) FROM doctors WHERE on_call;          -- 2
UPDATE doctors SET on_call = false WHERE name = :'me';
COMMIT;

SELECT mode, locktype, relation::regclass, page, tuple
FROM   pg_locks WHERE mode = 'SIReadLock' LIMIT 3;`,
      },
      terminalOutput: `-- session A
COMMIT

-- session B
postgres=*# COMMIT;
ERROR:  could not serialize access due to read/write dependencies among transactions
DETAIL:  Reason code: Canceled on identification as a pivot, during commit attempt.
HINT:  The transaction might succeed if retried.

postgres=# SELECT mode, locktype, relation::regclass, page, tuple FROM pg_locks WHERE mode = 'SIReadLock' LIMIT 3;
    mode    | locktype | relation | page | tuple
------------+----------+----------+------+-------
 SIReadLock | relation | doctors  |      |
 SIReadLock | page     | doctors  |    0 |
 SIReadLock | tuple    | doctors  |    0 |     2
(3 rows)`,
      dbaNotes: {
        productionTip:
          'SERIALIZABLE works best with short transactions, explicit READ ONLY DEFERRABLE for long reports, and good indexes (sequential scans escalate predicate locks to relation level, increasing false positives).',
        pitfallWarning:
          'Without an automatic retry loop, SERIALIZABLE surfaces 40001 errors to users. Mixing serializable and non-serializable transactions gives no guarantees for the non-serializable ones.',
        keyParameters: [
          { name: 'max_pred_locks_per_transaction', defaultVal: '64', recommendedVal: '128–256', description: 'Average predicate locks per transaction before running out of shared memory.' },
          { name: 'max_pred_locks_per_relation', defaultVal: '-2', recommendedVal: 'default', description: 'Threshold for promoting page locks to a relation lock.' },
          { name: 'max_pred_locks_per_page', defaultVal: '2', recommendedVal: 'default', description: 'Tuple locks per page before promotion to a page lock.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'log_lock_waits Enabled by Default & pg_stat_lock Diagnostics',
      summary:
        'Lock incidents are often over before anyone looks. PostgreSQL 19 turns log_lock_waits on by default, so every wait longer than deadlock_timeout is logged with the lock, holder PIDs and queue. The new pg_stat_lock view accumulates wait counts and wait time per lock type, so you can trend lock pressure in Prometheus/Grafana instead of sampling pg_locks.',
      isPg19New: true,
      pg19DeltaNote:
        'In PG 16–18 log_lock_waits defaulted to off, so most clusters had no record of lock waits unless a DBA had enabled it; trends required periodic pg_locks/pg_stat_activity sampling that missed short waits. PG 19 logs waits by default and adds pg_stat_lock cumulative statistics — post-incident analysis works out of the box.',
      diagram: diagram({
        nodes: pickNodes(N, { lw: 'active', sl: 'active', blocker: 'locked', waiter: 'failed', logf: 'dirty' }),
        edges: [
          edge('waiter', 'blocker', { label: 'waits 1000+ ms', tone: 'rose', animated: true }),
          edge('waiter', 'logf', { label: 'LOG line', tone: 'amber', isPg19: true }),
          edge('lw', 'logf', { tone: 'emerald', dashed: true, isPg19: true }),
          edge('waiter', 'sl', { label: 'waits++', tone: 'emerald', isPg19: true }),
        ],
        packets: [
          packet('Lock', 'waiter', 'blocker', 'transactionid', { duration: 1.4 }),
          packet('Metric', 'waiter', 'logf', 'still waiting', { delay: 0.6, duration: 1.4, isPg19: true }),
          packet('Metric', 'waiter', 'sl', 'wait_time', { delay: 1.1, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(560, 330, 'Zero config: lock waits are visible on day one.', 'pg19', 200)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Trend lock pressure with pg_stat_lock',
        code: `SHOW log_lock_waits;

SELECT locktype, waits,
       round(wait_time / 1000.0, 1) AS wait_s,
       round(wait_time / nullif(waits, 0), 1) AS avg_ms
FROM   pg_stat_lock
WHERE  waits > 0
ORDER  BY wait_time DESC;

SELECT pg_stat_reset_shared('lock');`,
      },
      terminalOutput: `postgres=# SHOW log_lock_waits;
 log_lock_waits
----------------
 on
(1 row)

postgres=# SELECT locktype, waits, round(wait_time / 1000.0, 1) AS wait_s, ... FROM pg_stat_lock WHERE waits > 0 ORDER BY wait_time DESC;
   locktype    | waits | wait_s | avg_ms
---------------+-------+--------+--------
 transactionid |  9120 | 4122.7 |  452.0
 relation      |   311 |  880.1 | 2830.0
 tuple         |  1288 |  102.4 |   79.5
 advisory      |    41 |    3.2 |   78.0
(4 rows)

-- postgresql.log
2026-12-16 15:20:11.402 UTC [81277] LOG:  process 81277 still waiting for ShareLock on transaction 9188120 after 1000.071 ms
2026-12-16 15:20:11.402 UTC [81277] DETAIL:  Process holding the lock: 81220. Wait queue: 81277, 81278, 81301.
2026-12-16 15:20:11.402 UTC [81277] CONTEXT:  while updating tuple (8120,14) in relation "inventory"
2026-12-16 15:20:11.402 UTC [81277] STATEMENT:  UPDATE inventory SET qty = qty - 1 WHERE sku = $1`,
      dbaNotes: {
        productionTip:
          'Export pg_stat_lock deltas per minute and alert when transactionid wait time spikes — it almost always means hot-row contention or a session idle in transaction. Pair with idle_in_transaction_session_timeout.',
        pitfallWarning:
          'On very busy systems with many sub-second waits, default logging can be chatty. Raise deadlock_timeout carefully (it also delays deadlock detection) rather than disabling log_lock_waits.',
        keyParameters: [
          { name: 'log_lock_waits', defaultVal: 'on (was off ≤ PG 18)', recommendedVal: 'on', description: 'Log lock waits exceeding deadlock_timeout.' },
          { name: 'log_lock_failures', defaultVal: 'off', recommendedVal: 'on for NOWAIT-heavy apps', description: 'PG 18+: logs failed NOWAIT / SKIP LOCKED-style lock acquisitions.' },
          { name: 'deadlock_timeout', defaultVal: '1s', recommendedVal: '1s', description: 'Threshold for both deadlock checks and lock-wait logging.' },
        ],
      },
    },
  ],
};
