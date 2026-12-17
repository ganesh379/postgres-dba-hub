export interface DoubtItem {
  q: string;
  a: string;
  cmd?: string;
}

export interface ModuleGuide {
  /** Plain-English mental model & analogy for junior DBAs. */
  juniorSummary: string;
  realWorldAnalogy: string;
  prerequisites: string[];
  learningPath: {
    junior: string;
    intermediate: string;
    advanced: string;
  };
  /** Local sandbox / Docker setup command so users can practice right away. */
  practiceSetup: string;
  commonDoubts: DoubtItem[];
}

export const MODULE_GUIDES: Record<string, ModuleGuide> = {
  mod01: {
    juniorSummary:
      'Think of PostgreSQL as a kitchen where every customer connection gets its own dedicated chef (OS process), while all chefs share one central fridge (shared_buffers) and pass disk-fetch tickets to a team of specialized runners (AIO workers).',
    realWorldAnalogy:
      'Shared Buffers = shared walk-in fridge; work_mem = each chef’s private cutting board; AIO worker pool = delivery runners fetching ingredients in parallel so chefs keep cooking instead of standing idle at the loading dock.',
    prerequisites: [
      'A PostgreSQL server is a group of cooperating OS processes, not a single process.',
      'Data lives on disk in 8 KB pages and is cached in RAM before queries read or modify it.',
      'Shared memory is allocated once at startup; work_mem is allocated per query operator.',
    ],
    learningPath: {
      junior: 'Understand postmaster, client backends, and the difference between shared_buffers and work_mem.',
      intermediate: 'Spot temp disk spills in EXPLAIN and tune autovacuum memory cleanly.',
      advanced: 'Configure PG 19 elastic AIO (io_min_workers / io_max_workers) and diagnose stalls with pg_aios.',
    },
    practiceSetup: `# Start a local PostgreSQL 19 practice container
docker run -d --name pg19-lab -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:19
psql -h localhost -U postgres -c "SELECT version();"`,
    commonDoubts: [
      {
        q: 'Why does PostgreSQL use a separate process per connection instead of threads?',
        a: 'Process isolation prevents a bug or crash in one backend from corrupting another session’s private memory. The trade-off is ~5–10 MB RSS per connection, which is why production apps put PgBouncer in front of PostgreSQL above ~200 connections.',
        cmd: 'SELECT backend_type, count(*) FROM pg_stat_activity GROUP BY 1 ORDER BY 2 DESC;',
      },
      {
        q: 'Should I set shared_buffers to 80% of RAM?',
        a: 'No! PostgreSQL also relies on the OS filesystem page cache and needs RAM for work_mem, maintenance_work_mem, and connections. Start at 25% of total RAM (e.g., 8 GB on a 32 GB box) and measure cache hit ratio.',
        cmd: "SHOW shared_buffers;\nSELECT sum(heap_blks_hit) / nullif(sum(heap_blks_hit + heap_blks_read), 0) AS hit_ratio FROM pg_statio_user_tables;",
      },
      {
        q: 'When should I choose io_method = worker vs io_uring in PG 19?',
        a: 'Use io_method = worker as the safe default everywhere (works across containers, macOS, and restricted Linux seccomp profiles) and benefits from PG 19’s auto-scaling pool. Use io_uring on modern Linux kernels when benchmarks prove lower syscall overhead.',
        cmd: "SELECT name, setting, context FROM pg_settings WHERE name LIKE 'io_%';",
      },
    ],
  },
  mod02: {
    juniorSummary:
      'PostgreSQL never overwrites a row in place when you UPDATE or DELETE it. Instead, it writes a new version of the row and marks the old one as expired—leaving cleanup to VACUUM and PG 19’s online REPACK.',
    realWorldAnalogy:
      'Imagine a notebook where you cross out an old address and write the new one on the next blank line (MVCC). An eraser crew (VACUUM) clears crossed-out lines so pages can be reused, while PG 19 REPACK neatly rewrites the whole notebook onto fresh pages while people are still reading and writing in it.',
    prerequisites: [
      'Every table file is divided into 8 KB pages; each row version has a physical address called ctid (page, slot).',
      'Transactions have incrementing IDs (XIDs): xmin = birth transaction, xmax = death/lock transaction.',
      'Old row versions remain invisible to new queries until VACUUM cleans them up.',
    ],
    learningPath: {
      junior: 'Inspect ctid, xmin, and xmax on live vs. updated rows and learn why MVCC creates dead tuples.',
      intermediate: 'Read VACUUM VERBOSE, Visibility Map (VM), and Free Space Map (FSM) to prevent index-only scan slowdowns.',
      advanced: 'Replace downtime-causing VACUUM FULL with PG 19 REPACK (CONCURRENTLY) and monitor pg_stat_progress_repack.',
    },
    practiceSetup: `CREATE TABLE orders (id int PRIMARY KEY, status text);
INSERT INTO orders SELECT g, 'pending' FROM generate_series(1, 10000) g;
UPDATE orders SET status = 'shipped' WHERE id <= 4000;`,
    commonDoubts: [
      {
        q: 'Does running plain VACUUM shrink my table file size on disk?',
        a: 'Usually no! Plain VACUUM marks dead space as reusable inside the Free Space Map (FSM) so future INSERTs/UPDATEs reuse it without growing the file. Only trailing empty pages are truncated—or use PG 19 REPACK (CONCURRENTLY) to reclaim gigabytes online.',
        cmd: "SELECT pg_size_pretty(pg_relation_size('orders')) AS heap_size, n_live_tup, n_dead_tup FROM pg_stat_user_tables WHERE relname = 'orders';",
      },
      {
        q: 'Why did VACUUM run, yet n_dead_tup is still high?',
        a: 'An open long-running transaction, idle-in-transaction session, or inactive replication slot is holding back the oldest xmin horizon—PostgreSQL refuses to delete row versions that an older snapshot might still read.',
        cmd: "SELECT pid, state, backend_xmin, now() - xact_start AS age, left(query, 60) FROM pg_stat_activity WHERE backend_xmin IS NOT NULL ORDER BY age DESC;",
      },
      {
        q: 'How is PG 19 REPACK (CONCURRENTLY) better than VACUUM FULL?',
        a: 'VACUUM FULL holds ACCESS EXCLUSIVE for the entire table copy (blocking even SELECTs for minutes/hours). REPACK (CONCURRENTLY) copies into a shadow table while replaying concurrent writes via logical decoding and only takes a brief lock at the final swap.',
        cmd: 'REPACK (CONCURRENTLY, ANALYZE) orders;',
      },
    ],
  },
  mod03: {
    juniorSummary:
      'Before PostgreSQL ever risks modifying a table file on disk, it writes a sequential receipt of the change to the Write-Ahead Log (WAL) and calls fsync. If power fails mid-write, REDO replays WAL from the last checkpoint.',
    realWorldAnalogy:
      'A bank ledger (WAL) records every deposit before updating the vault inventory. Even if the lights go out before vault shelves are reorganized, the ledger guarantees zero lost committed transactions.',
    prerequisites: [
      'Random table writes are slow; sequential appends to pg_wal are fast.',
      'COMMIT returns success only after the WAL record is durable on disk (unless synchronous_commit = off).',
      'Checkpoints flush all dirty pages from RAM to disk at regular intervals so crash recovery stays short.',
    ],
    learningPath: {
      junior: 'Trace INSERT → shared_buffers → wal_buffers → COMMIT fsync.',
      intermediate: 'Understand Full-Page Writes (FPW), bgwriter vs checkpointer, and max_wal_size.',
      advanced: 'Diagnose WAL bloat with pg_stat_wal and toggle data checksums online without downtime.',
    },
    practiceSetup: `SELECT pg_current_wal_lsn(), * FROM pg_stat_wal;
SHOW data_checksums;
SHOW max_wal_size;`,
    commonDoubts: [
      {
        q: 'What is a Full-Page Write (FPW) and why does WAL spike right after a checkpoint?',
        a: 'If the OS crashes mid-8KB-page write, half the page on disk could be old and half new (a torn page). The first time any page is dirtied after a checkpoint, PostgreSQL logs the entire 8 KB page image in WAL so recovery can restore a clean copy. Too-frequent checkpoints cause huge WAL spikes.',
        cmd: 'SELECT wal_records, wal_fpi, pg_size_pretty(wal_bytes) FROM pg_stat_wal;',
      },
      {
        q: 'Can I delete files inside pg_wal manually when disk fills up?',
        a: 'NEVER delete files in pg_wal! Removing WAL corrupts the database and breaks crash recovery. Instead, check for stuck replication slots or failing archive_command, then free disk space elsewhere or raise max_slot_wal_keep_size.',
        cmd: 'SELECT slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS retained_wal FROM pg_replication_slots;',
      },
    ],
  },
  mod04: {
    juniorSummary:
      'Every SQL query goes through four stages: Parser (checks syntax), Rewriter (expands views), Planner (picks the cheapest execution strategy using table statistics), and Executor (runs the plan and streams rows back).',
    realWorldAnalogy:
      'The Planner is a GPS navigation app: it checks live traffic stats (pg_statistic histograms) to decide whether taking the highway (Index Scan) or local streets (Sequential Scan) will arrive fastest.',
    prerequisites: [
      'SQL describes WHAT you want, not HOW to fetch it—the planner decides the how.',
      'ANALYZE updates table row counts, histograms, and Most Common Values (MCVs) in pg_statistic.',
      'PostgreSQL supports multiple index families: B-Tree (default), GIN (JSONB/arrays), GiST (geo), and BRIN (append-only ranges).',
    ],
    learningPath: {
      junior: 'Read EXPLAIN (ANALYZE, BUFFERS) output: actual rows vs estimated rows and shared hit vs read.',
      intermediate: 'Choose the right index type (B-Tree vs GIN vs BRIN) and achieve Index-Only Scans (Heap Fetches: 0).',
      advanced: 'Diagnose async I/O reads with EXPLAIN (IO) and lock critical plans with PG 19 pg_plan_advice.',
    },
    practiceSetup: `CREATE TABLE events (id bigserial PRIMARY KEY, payload jsonb, created_at timestamptz DEFAULT now());
INSERT INTO events (payload) SELECT jsonb_build_object('tier', CASE WHEN g%10=0 THEN 'pro' ELSE 'free' END) FROM generate_series(1, 50000) g;
ANALYZE events;`,
    commonDoubts: [
      {
        q: 'Why does PostgreSQL ignore my index and do a Sequential Scan?',
        a: 'Either the table is small, the filter matches a large percentage of rows (say > 15%), statistics are stale (run ANALYZE), or your WHERE wraps the column in a non-indexable expression like LOWER(email) without an expression index.',
        cmd: "EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM events WHERE payload->>'tier' = 'pro';",
      },
      {
        q: 'What does Buffers: shared hit vs read mean in EXPLAIN?',
        a: 'hit = page was already in PostgreSQL shared_buffers (fast memory); read = PostgreSQL had to request the page from OS/disk. In PG 19, EXPLAIN (ANALYZE, BUFFERS, IO) also shows async read-stream prefetch efficiency.',
        cmd: 'EXPLAIN (ANALYZE, BUFFERS, IO) SELECT count(*) FROM events;',
      },
    ],
  },
  mod05: {
    juniorSummary:
      'PostgreSQL lets readers and writers run side by side without blocking each other (MVCC), while still protecting table structure and row updates with locks. Understanding lock levels and transaction isolation stops production freezes before they happen.',
    realWorldAnalogy:
      'A library allows everyone to read books simultaneously (ACCESS SHARE), lets editors update different paragraphs (ROW EXCLUSIVE), and only pauses the room briefly when renovating the bookshelf itself (ACCESS EXCLUSIVE).',
    prerequisites: [
      'Readers do NOT block writers, and writers do NOT block readers in PostgreSQL.',
      'Even a quick ALTER TABLE waiting for ACCESS EXCLUSIVE blocks all incoming SELECTs queued behind it.',
      'Default isolation is Read Committed (fresh snapshot per statement), not Repeatable Read.',
    ],
    learningPath: {
      junior: 'Understand why ALTER TABLE + long SELECT causes a lock queue outage and always set lock_timeout.',
      intermediate: 'Use FOR UPDATE SKIP LOCKED for job queues and read pg_locks / pg_stat_activity wait_events.',
      advanced: 'Leverage PG 19 64-bit multixacts, default log_lock_waits, and pg_stat_lock diagnostics.',
    },
    practiceSetup: `-- Practice safe DDL with lock_timeout
SET lock_timeout = '2s';
SELECT pid, wait_event_type, wait_event, state, left(query, 60) FROM pg_stat_activity WHERE wait_event IS NOT NULL;`,
    commonDoubts: [
      {
        q: 'My ALTER TABLE is tiny, so why did the whole website freeze?',
        a: 'If a slow report SELECT is holding ACCESS SHARE, your ALTER TABLE waits for ACCESS EXCLUSIVE—and every new SELECT queues behind the waiting ALTER TABLE! Always set lock_timeout before DDL and retry.',
        cmd: "SET lock_timeout = '3s';\nALTER TABLE orders ADD COLUMN notes text;",
      },
      {
        q: 'How do I prevent deadlocks when updating multiple rows in a transaction?',
        a: 'Always acquire row locks in a deterministic order (for example, ORDER BY id FOR UPDATE). Deadlocks happen when Tx A locks row 1 then wants row 2, while Tx B locks row 2 then wants row 1.',
        cmd: 'SELECT * FROM pg_stat_lock;',
      },
    ],
  },
  mod06: {
    juniorSummary:
      'Replication keeps one or more standby servers continuously up to date by streaming WAL records from the primary. Physical replication clones the entire cluster byte-for-byte; logical replication streams row-level table changes for zero-downtime upgrades and CDC.',
    realWorldAnalogy:
      'Physical replication is a live mirror photocopying every page in real time; logical replication is a translator sending structured JSON-like row updates to another database or Kafka.',
    prerequisites: [
      'The primary writes WAL and sends it via a walsender process to the standby’s walreceiver.',
      'Replication slots prevent the primary from deleting WAL a standby hasn’t received yet.',
      'Logical replication works per table/publication and can even replicate across major PostgreSQL versions.',
    ],
    learningPath: {
      junior: 'Check pg_stat_replication lag on primary and pg_stat_wal_receiver on standby.',
      intermediate: 'Configure synchronous_commit safely and cap retained WAL with max_slot_wal_keep_size.',
      advanced: 'Use PG 19 WAIT FOR LSN for read-your-writes and switch effective_wal_level = logical without restarting!',
    },
    practiceSetup: `SELECT client_addr, state, sent_lsn, replay_lsn,
       pg_wal_lsn_diff(sent_lsn, replay_lsn) AS lag_bytes
FROM pg_stat_replication;`,
    commonDoubts: [
      {
        q: 'Why can’t my read replica immediately see a row I just inserted on the primary?',
        a: 'Asynchronous replication has a few milliseconds of replay lag. In PG 19, your app can run WAIT FOR LSN on the standby to pause just long enough for that commit’s LSN to replay before running the SELECT.',
        cmd: "WAIT FOR LSN '0/4A20180' WITH (mode 'standby_replay', timeout '2s');",
      },
      {
        q: 'Do I still need a server restart to enable logical replication in PG 19?',
        a: 'No! Starting in PG 19, when wal_level = replica, creating a logical replication slot or publication automatically transitions effective_wal_level to logical online—zero restart required.',
        cmd: 'SHOW wal_level; SHOW effective_wal_level;',
      },
    ],
  },
  mod07: {
    juniorSummary:
      'When a single table grows to hundreds of gigabytes, splitting it into smaller child partitions (by date, tenant, or hash) keeps indexes small, speeds up queries via partition pruning, and lets you drop old data instantly without VACUUM bloat.',
    realWorldAnalogy:
      'Instead of storing 10 years of invoices in one giant binder, declarative partitioning puts each month into its own labeled folder—so searching March only opens the March folder.',
    prerequisites: [
      'Queries only benefit from partition pruning if the WHERE clause filters on the partition key.',
      'Large column values (> ~2 KB) are compressed and stored out-of-line in TOAST tables.',
      'Foreign Data Wrappers (postgres_fdw) let one PostgreSQL database query tables on a remote PostgreSQL server.',
    ],
    learningPath: {
      junior: 'Create a RANGE-partitioned table by month and confirm Partition Pruning in EXPLAIN.',
      intermediate: 'Attach and detach partitions online with CONCURRENTLY and verify lz4 TOAST compression.',
      advanced: 'Tune postgres_fdw remote stats import, array pushdown, and PG 19 native DDL introspection.',
    },
    practiceSetup: `CREATE TABLE metrics (ts timestamptz NOT NULL, val double precision) PARTITION BY RANGE (ts);
CREATE TABLE metrics_2026_12 PARTITION OF metrics FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
EXPLAIN SELECT * FROM metrics WHERE ts >= '2026-12-10';`,
    commonDoubts: [
      {
        q: 'If I query by primary key (id) on a date-partitioned table, why are all partitions scanned?',
        a: 'Partition pruning can only skip partitions when the WHERE clause constrains the partition key (e.g., ts). Without ts in the filter, PostgreSQL must check every partition’s local index.',
        cmd: "EXPLAIN (COSTS OFF) SELECT * FROM metrics WHERE ts = '2026-12-15';",
      },
      {
        q: 'How do I archive an old monthly partition without blocking live traffic?',
        a: 'Use ALTER TABLE ... DETACH PARTITION ... CONCURRENTLY! It detaches in two brief phases without holding an ACCESS EXCLUSIVE lock across active queries.',
        cmd: 'ALTER TABLE metrics DETACH PARTITION metrics_2026_01 CONCURRENTLY;',
      },
    ],
  },
  mod08: {
    juniorSummary:
      'Securing PostgreSQL starts with pg_hba.conf (who can connect from where, and how they authenticate) and role permissions. Upgrading major versions cleanly uses pg_upgrade --link for fast in-place upgrades followed by staged statistics collection.',
    realWorldAnalogy:
      'pg_hba.conf is the building security desk checking IDs top-to-bottom (first match wins); pg_hosts.conf with TLS SNI routes visitors to the right floor; pg_upgrade --link moves the file cabinets to a new building without photocopying every sheet.',
    prerequisites: [
      'pg_hba.conf rules are evaluated strictly top-to-bottom—first matching rule wins.',
      'Prefer SCRAM-SHA-256 or OAuth 2.0 over legacy MD5 or trust.',
      'pg_dump creates logical SQL/archive backups; pg_basebackup creates physical cluster snapshots.',
    ],
    learningPath: {
      junior: 'Read pg_hba.conf rule order, enforce least-privilege roles, and verify SCRAM-SHA-256.',
      intermediate: 'Configure TLS SNI via pg_hosts.conf (PG 19) and choose pg_dump vs pg_basebackup.',
      advanced: 'Execute zero-copy pg_upgrade --link and post-upgrade vacuumdb --analyze-in-stages.',
    },
    practiceSetup: `SELECT rolname, rolsuper, rolcanlogin, rolvaliduntil FROM pg_roles ORDER BY 1;
SELECT * FROM pg_hba_file_rules LIMIT 10;`,
    commonDoubts: [
      {
        q: 'Why did my pg_hba.conf edit not take effect?',
        a: 'Either you forgot to run SELECT pg_reload_conf();, or an earlier rule higher up in pg_hba.conf matched the connection first. Check pg_hba_file_rules for rule order and syntax errors.',
        cmd: 'SELECT line_number, type, database, user_name, auth_method, error FROM pg_hba_file_rules;',
      },
      {
        q: 'Should I use pg_dump for backing up a 500 GB production database?',
        a: 'Logical pg_dump is great for schema migrations or small databases, but slow to restore at hundreds of GB and lacks point-in-time recovery (PITR). For production > 50–100 GB, use physical backups (pg_basebackup / pgBackRest).',
        cmd: 'pg_dump -Fc -j 4 -d prod_db -f /backups/prod_db.dir',
      },
    ],
  },
  mod09: {
    juniorSummary:
      'Every idle PostgreSQL connection wastes ~5–10 MB of RAM and hurts CPU context switching. PgBouncer sits in front of PostgreSQL as a lightweight multiplexer, letting 1,500+ app clients share just 40 real database connections.',
    realWorldAnalogy:
      'Instead of hiring 1,500 full-time waiters for customers who only order once every few minutes, a pooler (PgBouncer) lets 40 nimble waiters serve each table only while they are actively ordering (transaction mode).',
    prerequisites: [
      'PostgreSQL creates one OS backend process per direct client connection.',
      'In PgBouncer transaction pooling, a server backend is assigned at BEGIN and returned at COMMIT.',
      'Session-level state (SET timezone, TEMP TABLE) leaks or breaks in transaction mode unless handled carefully.',
    ],
    learningPath: {
      junior: 'Understand why 1,500 direct connections hurt PostgreSQL and how pool_mode = transaction fixes it.',
      intermediate: 'Enable max_prepared_statements in PgBouncer 1.21+ and run zero-downtime PAUSE/RESUME.',
      advanced: 'Combine Pgpool-II read/write query splitting and monitor SHOW POOLS / cl_waiting.',
    },
    practiceSetup: `# Connect to PgBouncer admin console (port 6432)
psql -p 6432 -U postgres pgbouncer -c "SHOW POOLS;"
psql -p 6432 -U postgres pgbouncer -c "SHOW STATS;"`,
    commonDoubts: [
      {
        q: 'Do prepared statements break with PgBouncer pool_mode = transaction?',
        a: 'Historically yes, because a PREPARE happened on server backend A while EXECUTE might land on backend B. Modern PgBouncer (1.21+) supports max_prepared_statements to track and replay prepared statements automatically!',
        cmd: '# In pgbouncer.ini:\npool_mode = transaction\nmax_prepared_statements = 200',
      },
      {
        q: 'What metric tells me my PgBouncer pool is too small?',
        a: 'Watch cl_waiting and maxwait in SHOW POOLS. If cl_waiting > 0 persistently and PostgreSQL CPU/I/O still has headroom, raise default_pool_size slightly; if PostgreSQL is already saturated, keep the pool small so queues stay safely in PgBouncer.',
        cmd: 'psql -p 6432 -U postgres pgbouncer -c "SHOW POOLS;"',
      },
    ],
  },
  mod10: {
    juniorSummary:
      'High Availability (HA) ensures that if the primary server crashes, a standby automatically takes over in seconds without human intervention—and without two primaries accidentally accepting writes at once (split-brain).',
    realWorldAnalogy:
      'Patroni agents are race stewards holding a single baton (the /leader key inside etcd). Only the node holding the expiring lease baton may accept writes; HAProxy checks who holds the baton every second and sends app traffic there.',
    prerequisites: [
      'A cluster needs an odd number of consensus nodes (usually 3 etcd nodes) to agree on who is leader.',
      'HAProxy routes write traffic to /primary (HTTP 200) and read traffic to /replica.',
      'After failover, an old primary may have diverged WAL and needs pg_rewind before rejoining.',
    ],
    learningPath: {
      junior: 'Read patronictl list and understand how HAProxy /primary and /replica health checks work.',
      intermediate: 'Trace what happens when etcd TTL expires and standbys race to win leader election.',
      advanced: 'Perform planned switchovers and heal diverged primaries automatically with pg_rewind.',
    },
    practiceSetup: `patronictl -c /etc/patroni/patroni.yml list
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8008/primary`,
    commonDoubts: [
      {
        q: 'Why do we need 3 etcd nodes instead of 2?',
        a: 'Consensus requires a strict majority (quorum = floor(N/2) + 1). With 2 nodes, majority is still 2, so losing 1 node stops the whole cluster! With 3 nodes, you can lose 1 node and still maintain quorum (2 of 3).',
        cmd: 'etcdctl endpoint status --write-out=table',
      },
      {
        q: 'Why does the crashed old primary fail to rejoin as a standby?',
        a: 'It likely wrote a few transactions locally before crashing that never reached the new primary—meaning its timeline/WAL diverged. pg_rewind rewinds only the changed blocks back to the divergence point so it can rejoin fast without a full re-clone.',
        cmd: 'patronictl -c /etc/patroni/patroni.yml reinit pg-cluster node-1',
      },
    ],
  },
  mod11: {
    juniorSummary:
      'Enterprise backup means more than copying files once a night: by combining a base backup with continuous WAL archiving, Point-In-Time Recovery (PITR) lets you rewind your database to the exact second before an accidental DROP TABLE.',
    realWorldAnalogy:
      'A Full Backup is your Sunday photo album; Differential/Incremental backups only snap photos that changed since Sunday/yesterday; WAL archives are a dashcam recording every single frame between photos so you can rewind to 14:22:09 UTC.',
    prerequisites: [
      'A physical base backup alone only restores to the moment it finished—WAL archives bridge you to any later timestamp.',
      'Full, Differential (diff since last full), and Incremental (diff since last backup) minimize storage and backup time.',
      'A backup you have never tested restoring is not a backup.',
    ],
    learningPath: {
      junior: 'Understand Full vs Differential vs Incremental backups and why WAL archiving enables PITR.',
      intermediate: 'Configure parallel pgBackRest backups (--process-max=4) and compressed WAL archiving.',
      advanced: 'Execute surgical --target-time PITR restores and verify cloud backups with WAL-G.',
    },
    practiceSetup: `pgbackrest --stanza=prod info
pgbackrest --stanza=prod check`,
    commonDoubts: [
      {
        q: 'If I accidentally ran DELETE FROM users without a WHERE clause 5 minutes ago, how do I recover?',
        a: 'Restore your latest base backup onto a recovery host (or new data directory) with --type=time --target="YYYY-MM-DD HH:MM:SS+00" set to 1 second BEFORE the bad DELETE, verify the rows, then promote or export them back.',
        cmd: 'pgbackrest --stanza=prod --type=time --target="2026-12-16 14:22:09+00" --target-action=promote restore',
      },
      {
        q: 'Should I use Differential or Incremental backups daily?',
        a: 'A common production schedule is 1 Full backup weekly (Sunday), Differential or Incremental daily, and continuous WAL archiving every minute. Differential backups restore faster (only need Full + latest Diff), while Incrementals use the least storage.',
        cmd: 'pgbackrest --stanza=prod --type=diff backup',
      },
    ],
  },
  mod12: {
    juniorSummary:
      'You cannot tune what you cannot see. Observability pulls live stats from PostgreSQL internal views (pg_stat_activity, pg_stat_io, pg_stat_lock, pg_stat_statements) into Prometheus & Grafana, while Debezium CDC and pgvector power real-time event streams and AI search.',
    realWorldAnalogy:
      'PostgreSQL internal views are the car’s dashboard sensors; postgres_exporter is the OBD-II cable; Prometheus stores the sensor history; Grafana draws the speedometer and warning lights.',
    prerequisites: [
      'Always watch the 4 Golden Signals: Cache Hit Ratio, Query Latency/Rate, Replication Lag, and Dead Tuple Bloat.',
      'Query fingerprinting (pg_stat_statements / PMM QAN) groups millions of similar queries by normalized pattern.',
      'Wait events tell you immediately whether a slow query is waiting on CPU, Disk I/O, or a Lock.',
    ],
    learningPath: {
      junior: 'Read active sessions and wait events in pg_stat_activity and track the 4 Golden Signals.',
      intermediate: 'Spot top total-time queries in pg_stat_statements and wire Prometheus + Grafana alerts.',
      advanced: 'Stream CDC events via Debezium, tune pgvector HNSW indexes, and triage incidents from wait events.',
    },
    practiceSetup: `CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SELECT calls, round(total_exec_time::numeric, 1) AS total_ms, left(query, 70)
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 5;`,
    commonDoubts: [
      {
        q: 'CPU is low (15%), yet queries are taking 10 seconds—where do I look first?',
        a: 'Low CPU + slow queries almost always means sessions are waiting on Locks or Disk/Network I/O! Query pg_stat_activity for wait_event_type and wait_event to pinpoint the exact bottleneck in 2 seconds.',
        cmd: "SELECT wait_event_type, wait_event, count(*) FROM pg_stat_activity WHERE state = 'active' GROUP BY 1, 2 ORDER BY 3 DESC;",
      },
      {
        q: 'In pgvector, when should I pick HNSW vs IVFFlat?',
        a: 'HNSW gives much better recall-vs-latency speed and works even on empty tables without a training step, at the cost of higher memory and slower index builds. Use HNSW as your default in production unless RAM is tightly constrained.',
        cmd: 'CREATE INDEX ON docs USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);',
      },
    ],
  },
};
