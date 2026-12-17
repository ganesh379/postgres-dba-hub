export interface ProdSetting {
  setting: string;
  recommended: string;
  impact: string;
  command: string;
}

export interface RunbookStep {
  step: number;
  where: string;
  title: string;
  why: string;
  command: string;
}

export interface TopologyNode {
  role: string;
  ip: string;
  detail: string;
}

export interface TopicRunbook {
  kind: 'howto' | 'production-tuning';
  headline: string;
  summary: string;
  /** Real-world server topology with dummy IPs for clarity. */
  topology: TopologyNode[];
  /** Ready-to-paste production configuration block (postgresql.conf / ALTER SYSTEM). */
  prodConfigBlock: string;
  prodConfigLabel: string;
  whatToEnable: ProdSetting[];
  steps: RunbookStep[];
}

export const TOPIC_RUNBOOKS: Record<string, TopicRunbook> = {
  mod01: {
    kind: 'production-tuning',
    headline: 'What to Enable in Production: Memory & PG 19 Elastic Async I/O',
    summary:
      'For server architecture and memory, enable these settings in postgresql.conf once on your production server (32 GB RAM / 8 vCPU NVMe example) so hot data stays cached in RAM and PG 19 scales I/O workers automatically.',
    topology: [
      { role: 'Production DB', ip: '10.10.1.11', detail: '32 GB RAM · 8 vCPU · NVMe SSD · :5432' },
      { role: 'App / Pooler', ip: '10.10.2.20', detail: 'Connects via PgBouncer -> 10.10.1.11' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf (32 GB RAM NVMe Host)',
    prodConfigBlock: `# Memory & PG 19 Elastic Async I/O (requires restart for shared_buffers & io_method)
shared_buffers = '8GB'                  # 25% of 32 GB RAM
effective_cache_size = '24GB'           # ~75% of RAM (planner hint only)
work_mem = '32MB'                       # per Sort/Hash node (safe behind PgBouncer)
maintenance_work_mem = '1GB'            # faster VACUUM & CREATE INDEX
autovacuum_work_mem = '512MB'           # single-pass autovacuum
io_method = 'worker'                    # PG 19 elastic async I/O pool
io_min_workers = 2                      # always-on baseline I/O workers
io_max_workers = 8                      # auto-scales up under scan/VACUUM burst
io_worker_idle_timeout = '60s'          # retires idle extra workers
effective_io_concurrency = 32           # NVMe read-stream lookahead
shared_preload_libraries = 'pg_stat_statements'`,
    whatToEnable: [
      {
        setting: 'shared_buffers = 25% RAM',
        recommended: '8GB on 32GB host',
        impact: 'Keeps hot table & index pages in shared RAM; avoids repeated disk reads.',
        command: "ALTER SYSTEM SET shared_buffers = '8GB';",
      },
      {
        setting: 'io_method = worker + io_max_workers',
        recommended: 'worker · min 2 / max 8',
        impact: 'PG 19 elastic async I/O prefetches seq-scans and VACUUM pages in parallel without blocking backends.',
        command: "ALTER SYSTEM SET io_method = 'worker'; ALTER SYSTEM SET io_max_workers = 8;",
      },
      {
        setting: 'work_mem',
        recommended: '16MB–64MB (behind PgBouncer)',
        impact: 'Prevents slow temp disk spills (pgsql_tmp/) on sorts and hash joins.',
        command: "ALTER SYSTEM SET work_mem = '32MB';",
      },
      {
        setting: 'pg_buffercache + pg_aios',
        recommended: 'Enable extension + query view',
        impact: 'Lets you verify cache hit ratio and live AIO queue depth in seconds.',
        command: 'CREATE EXTENSION IF NOT EXISTS pg_buffercache;',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Production DB (10.10.1.11 · Shell)',
        title: 'Install PostgreSQL 19 from official PGDG repository (if fresh server)',
        why: 'Always install from the official PostgreSQL Global Development Group (PGDG) repo to get PG 19.',
        command: `sudo apt-get update && sudo apt-get install -y curl ca-certificates gnupg
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc --fail \\
  https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \\
  | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt-get update && sudo apt-get install -y postgresql-19`,
      },
      {
        step: 2,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Apply optimal RAM & PG 19 Async I/O settings and restart',
        why: 'shared_buffers and io_method are startup settings and require one restart.',
        command: `sudo -u postgres psql -c "ALTER SYSTEM SET shared_buffers = '8GB';"
sudo -u postgres psql -c "ALTER SYSTEM SET effective_cache_size = '24GB';"
sudo -u postgres psql -c "ALTER SYSTEM SET work_mem = '32MB';"
sudo -u postgres psql -c "ALTER SYSTEM SET maintenance_work_mem = '1GB';"
sudo -u postgres psql -c "ALTER SYSTEM SET io_method = 'worker';"
sudo -u postgres psql -c "ALTER SYSTEM SET io_min_workers = 2;"
sudo -u postgres psql -c "ALTER SYSTEM SET io_max_workers = 8;"
sudo -u postgres psql -c "ALTER SYSTEM SET effective_io_concurrency = 32;"
sudo systemctl restart postgresql`,
      },
      {
        step: 3,
        where: 'Production DB (10.10.1.11 · psql Verify)',
        title: 'Verify Cache Hit Ratio (>= 99% target) & live PG 19 AIO scaling',
        why: 'Confirms working set fits in RAM and AIO workers scale cleanly under load.',
        command: `SHOW shared_buffers;
SHOW io_method;
SELECT round(100.0 * sum(heap_blks_hit) / nullif(sum(heap_blks_hit + heap_blks_read), 0), 2) AS hit_ratio_pct
FROM pg_statio_user_tables;
SELECT count(*) AS inflight_ios FROM pg_aios;
SELECT backend_type, count(*) FROM pg_stat_activity WHERE backend_type LIKE 'io%' GROUP BY 1;`,
      },
    ],
  },

  mod02: {
    kind: 'production-tuning',
    headline: 'What to Enable in Production: Bloat Control & PG 19 Zero-Downtime REPACK',
    summary:
      'Enable SSD-tuned autovacuum + fillfactor in production so dead rows never bloat tables, and run PG 19 REPACK (CONCURRENTLY) when you need to shrink an existing bloated table online.',
    topology: [
      { role: 'Production DB', ip: '10.10.1.11', detail: 'Hot OLTP orders table (41 GB -> 16 GB)' },
      { role: 'App Servers', ip: '10.10.2.20..25', detail: 'Keep reading & writing during REPACK' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf (Autovacuum & Bloat Prevention)',
    prodConfigBlock: `autovacuum = on
autovacuum_max_workers = 6
autovacuum_vacuum_cost_limit = 2000     # 10x higher than default 200 for SSDs
autovacuum_vacuum_cost_delay = '2ms'
autovacuum_vacuum_scale_factor = 0.05   # trigger at 5% dead tuples instead of 20%
autovacuum_vacuum_insert_scale_factor = 0.05
idle_in_transaction_session_timeout = '5min'`,
    whatToEnable: [
      {
        setting: 'autovacuum_vacuum_cost_limit = 2000',
        recommended: '1000–4000 on SSD/NVMe',
        impact: 'Default 200 throttles autovacuum to ~8 MB/s; raising to 2000 lets vacuum keep up with heavy writes.',
        command: 'ALTER SYSTEM SET autovacuum_vacuum_cost_limit = 2000; SELECT pg_reload_conf();',
      },
      {
        setting: 'fillfactor = 85 on hot-updated tables',
        recommended: '80–90 for frequently updated tables',
        impact: 'Leaves 15% free space per 8KB page so UPDATEs stay in-page (HOT) without touching indexes.',
        command: 'ALTER TABLE orders SET (fillfactor = 85);',
      },
      {
        setting: 'idle_in_transaction_session_timeout = 5min',
        recommended: '5min',
        impact: 'Kills abandoned open transactions that pin old snapshots and block VACUUM cleanup.',
        command: "ALTER SYSTEM SET idle_in_transaction_session_timeout = '5min'; SELECT pg_reload_conf();",
      },
      {
        setting: 'PG 19 REPACK (CONCURRENTLY)',
        recommended: 'Use instead of VACUUM FULL',
        impact: 'Shrinks bloated tables & rebuilds indexes online while reads and writes keep running.',
        command: 'REPACK (CONCURRENTLY, ANALYZE) orders;',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Enable fast SSD autovacuum & stale-transaction timeouts (no restart)',
        why: 'Prevents dead-tuple bloat automatically with zero downtime.',
        command: `ALTER SYSTEM SET autovacuum_max_workers = 6;
ALTER SYSTEM SET autovacuum_vacuum_cost_limit = 2000;
ALTER SYSTEM SET autovacuum_vacuum_cost_delay = '2ms';
ALTER SYSTEM SET autovacuum_vacuum_scale_factor = 0.05;
ALTER SYSTEM SET idle_in_transaction_session_timeout = '5min';
SELECT pg_reload_conf();`,
      },
      {
        step: 2,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Find bloated tables & set fillfactor on hot-updated tables',
        why: 'Measures live vs dead rows and enables HOT updates.',
        command: `SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS size,
       n_live_tup, n_dead_tup,
       round(100.0 * n_tup_hot_upd / nullif(n_tup_upd, 0), 1) AS hot_pct
FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 10;

ALTER TABLE orders SET (fillfactor = 85);`,
      },
      {
        step: 3,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Reclaim disk space online with PG 19 REPACK (CONCURRENTLY)',
        why: 'Rewrites the table into a fresh shadow file while capturing live writes—never blocks SELECT/DML for minutes.',
        command: `SET lock_timeout = '3s';
REPACK (CONCURRENTLY, ANALYZE) orders;`,
      },
      {
        step: 4,
        where: 'Production DB (10.10.1.11 · Session 2 Monitor)',
        title: 'Monitor live REPACK phases until swap completes',
        why: 'Confirms progress and verifies final shrunk table size.',
        command: `SELECT pid, relid::regclass AS table_name, phase,
       heap_blks_scanned, heap_blks_total, tuples_repacked
FROM pg_stat_progress_repack;
SELECT pg_size_pretty(pg_total_relation_size('orders')) AS new_size;`,
      },
    ],
  },

  mod03: {
    kind: 'production-tuning',
    headline: 'What to Enable in Production: WAL Durability, Smooth Checkpoints & Checksums',
    summary:
      'Enable WAL compression, archive mode, larger max_wal_size, smooth checkpoints (checkpoint_completion_target = 0.9), and online data checksums so disk I/O stays flat and data stays protected.',
    topology: [
      { role: 'Production DB', ip: '10.10.1.11', detail: 'NVMe /pg_wal + Data Checksums ON' },
      { role: 'WAL Archive / NFS', ip: '10.10.1.50', detail: 'Receives archived WAL segments' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf (WAL & Checkpoint Tuning)',
    prodConfigBlock: `wal_level = 'replica'
wal_compression = 'lz4'                 # smaller WAL + less disk I/O
wal_buffers = '32MB'
max_wal_size = '16GB'                   # avoids frequent FPW-heavy checkpoints
min_wal_size = '2GB'
checkpoint_timeout = '15min'
checkpoint_completion_target = 0.9      # spread dirty writes across 90% of window
archive_mode = on                       # required for PITR & standby catchup
archive_command = 'test ! -f /var/lib/postgresql/19/wal_archive/%f && cp %p /var/lib/postgresql/19/wal_archive/%f'
recovery_prefetch = 'try'`,
    whatToEnable: [
      {
        setting: 'checkpoint_completion_target = 0.9',
        recommended: '0.9',
        impact: 'Paces dirty-page writes across 90% of the checkpoint interval so latency stays smooth.',
        command: 'ALTER SYSTEM SET checkpoint_completion_target = 0.9; SELECT pg_reload_conf();',
      },
      {
        setting: 'max_wal_size = 16GB + wal_compression = lz4',
        recommended: '16GB + lz4',
        impact: 'Cuts Full-Page Writes (FPW) caused by too-frequent WAL-forced checkpoints.',
        command: "ALTER SYSTEM SET max_wal_size = '16GB'; ALTER SYSTEM SET wal_compression = 'lz4'; SELECT pg_reload_conf();",
      },
      {
        setting: 'archive_mode = on',
        recommended: 'on (requires 1 restart)',
        impact: 'Saves every completed 16 MB WAL segment to your archive/backup server for PITR.',
        command: "ALTER SYSTEM SET archive_mode = on;",
      },
      {
        setting: 'Online Data Checksums',
        recommended: 'ON (detect silent disk corruption)',
        impact: 'Verifies every 8KB page checksum on read without cluster downtime.',
        command: 'SELECT pg_enable_data_checksums();',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Production DB (10.10.1.11 · Shell & psql)',
        title: 'Create WAL archive directory and enable WAL/Checkpoint settings',
        why: 'archive_mode = on requires a restart; compression and checkpoint target reload immediately.',
        command: `sudo mkdir -p /var/lib/postgresql/19/wal_archive
sudo chown postgres:postgres /var/lib/postgresql/19/wal_archive

sudo -u postgres psql -c "ALTER SYSTEM SET wal_compression = 'lz4';"
sudo -u postgres psql -c "ALTER SYSTEM SET max_wal_size = '16GB';"
sudo -u postgres psql -c "ALTER SYSTEM SET checkpoint_timeout = '15min';"
sudo -u postgres psql -c "ALTER SYSTEM SET checkpoint_completion_target = 0.9;"
sudo -u postgres psql -c "ALTER SYSTEM SET archive_mode = on;"
sudo -u postgres psql -c "ALTER SYSTEM SET archive_command = 'test ! -f /var/lib/postgresql/19/wal_archive/%f && cp %p /var/lib/postgresql/19/wal_archive/%f';"
sudo systemctl restart postgresql`,
      },
      {
        step: 2,
        where: 'Production DB (10.10.1.11 · psql Verify)',
        title: 'Verify checkpoints are timed (not WAL-forced) & enable online checksums',
        why: 'If num_requested >> num_timed, raise max_wal_size. Checksums guard against silent bitrot.',
        command: `SELECT num_timed, num_requested, write_time, sync_time FROM pg_stat_checkpointer;
SELECT wal_records, wal_fpi, pg_size_pretty(wal_bytes) FROM pg_stat_wal;
SHOW data_checksums;
-- Enable online if currently off:
SELECT pg_enable_data_checksums();`,
      },
    ],
  },

  mod04: {
    kind: 'production-tuning',
    headline: 'What to Enable in Production: Query Speed, Statistics & PG 19 Plan Stability',
    summary:
      'Enable SSD planner costs (random_page_cost = 1.1), pg_stat_statements, EXPLAIN (BUFFERS, IO), and PG 19 pg_plan_advice so the planner always chooses fast Index / Index-Only Scans.',
    topology: [
      { role: 'Production DB', ip: '10.10.1.11', detail: 'NVMe SSD · pg_stat_statements + pg_plan_advice' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf (Planner & Query Speed)',
    prodConfigBlock: `random_page_cost = 1.1                  # CRITICAL on SSD/NVMe (default 4.0 hurts index scans!)
effective_io_concurrency = 32
default_statistics_target = 200         # better histograms on skewed data
track_io_timing = on                    # shows I/O ms in EXPLAIN (BUFFERS, IO)
shared_preload_libraries = 'pg_stat_statements,pg_plan_advice'
pg_stat_statements.track = 'all'`,
    whatToEnable: [
      {
        setting: 'random_page_cost = 1.1',
        recommended: '1.1 on SSD/NVMe',
        impact: 'Stops the planner from avoiding fast Index Scans in favor of full-table Sequential Scans.',
        command: 'ALTER SYSTEM SET random_page_cost = 1.1; SELECT pg_reload_conf();',
      },
      {
        setting: 'pg_stat_statements + track_io_timing = on',
        recommended: 'Always enabled in production',
        impact: 'Ranks your slowest SQL queries by total execution time and reveals exact disk read latency.',
        command: 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements;',
      },
      {
        setting: 'CREATE INDEX CONCURRENTLY',
        recommended: 'Always use CONCURRENTLY in prod',
        impact: 'Builds new indexes without blocking application writes.',
        command: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_status ON orders (status) INCLUDE (id);',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Enable SSD planner costs, I/O timing, and pg_stat_statements',
        why: 'Fixes index avoidance and starts recording top slow query statistics.',
        command: `ALTER SYSTEM SET random_page_cost = 1.1;
ALTER SYSTEM SET default_statistics_target = 200;
ALTER SYSTEM SET track_io_timing = on;
ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';
-- Restart once if shared_preload_libraries changed, then:
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;`,
      },
      {
        step: 2,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Find top slow queries & diagnose with PG 19 EXPLAIN (ANALYZE, BUFFERS, IO)',
        why: 'Pinpoints missing indexes, stale statistics (run ANALYZE), or async I/O stalls.',
        command: `SELECT calls, round(total_exec_time::numeric, 1) AS total_ms,
       round(mean_exec_time::numeric, 2) AS avg_ms, left(query, 80)
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;

ANALYZE orders;
EXPLAIN (ANALYZE, BUFFERS, IO) SELECT id, status FROM orders WHERE status = 'pending' LIMIT 50;`,
      },
      {
        step: 3,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Add a covering index online (zero write blocking)',
        why: 'INCLUDE (id) enables Index-Only Scans (Heap Fetches: 0).',
        command: `CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_status ON orders (status) INCLUDE (id);`,
      },
    ],
  },

  mod05: {
    kind: 'production-tuning',
    headline: 'What to Enable in Production: Lock Safety, Timeouts & PG 19 Lock Telemetry',
    summary:
      'Enable lock-wait logging, idle-transaction timeouts, and safe DDL lock_timeout wrappers so a single migration or hung session can never freeze your production database.',
    topology: [
      { role: 'Production DB', ip: '10.10.1.11', detail: 'PG 19 log_lock_waits = on + pg_stat_lock' },
      { role: 'CI / Deploy Runner', ip: '10.10.2.50', detail: 'Runs migrations with SET lock_timeout' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf (Concurrency & Lock Safety)',
    prodConfigBlock: `log_lock_waits = on                     # ON by default in PG 19 — logs blocker & waiter SQL
deadlock_timeout = '1s'
idle_in_transaction_session_timeout = '5min'
statement_timeout = '30s'               # protects OLTP from runaway queries`,
    whatToEnable: [
      {
        setting: 'log_lock_waits = on (PG 19 default)',
        recommended: 'on + deadlock_timeout = 1s',
        impact: 'Automatically logs exact blocker PID and SQL when any lock waits > 1 second.',
        command: "ALTER SYSTEM SET log_lock_waits = on; SELECT pg_reload_conf();",
      },
      {
        setting: 'SET LOCAL lock_timeout = 3s on migrations',
        recommended: 'Required before every ALTER TABLE',
        impact: 'Aborts DDL in 3s instead of queuing all app SELECTs behind ACCESS EXCLUSIVE.',
        command: "BEGIN; SET LOCAL lock_timeout = '3s'; ALTER TABLE orders ADD COLUMN notes text; COMMIT;",
      },
      {
        setting: 'idle_in_transaction_session_timeout = 5min',
        recommended: '5min',
        impact: 'Cleans up crashed/abandoned transactions holding row locks.',
        command: "ALTER SYSTEM SET idle_in_transaction_session_timeout = '5min'; SELECT pg_reload_conf();",
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Enable lock diagnostics and transaction safety timeouts',
        why: 'Protects production immediately with zero restart.',
        command: `ALTER SYSTEM SET log_lock_waits = on;
ALTER SYSTEM SET deadlock_timeout = '1s';
ALTER SYSTEM SET idle_in_transaction_session_timeout = '5min';
SELECT pg_reload_conf();`,
      },
      {
        step: 2,
        where: 'Deploy Runner (10.10.2.50 -> 10.10.1.11)',
        title: 'Safe migration pattern with lock_timeout',
        why: 'Prevents a waiting ALTER TABLE from taking down live site traffic.',
        command: `BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '10s';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS notes text;
COMMIT;`,
      },
      {
        step: 3,
        where: 'Production DB (10.10.1.11 · Incident Triage)',
        title: 'Find current blockers and PG 19 cumulative lock waits',
        why: 'Identifies exact blocking PID and chronic lock contention.',
        command: `SELECT blocked.pid AS blocked_pid, blocked.query AS blocked_query,
       blocking.pid AS blocking_pid, blocking.query AS blocking_query
FROM pg_stat_activity blocked
JOIN pg_stat_activity blocking ON blocking.pid = ANY(pg_blocking_pids(blocked.pid));

SELECT locktype, waits, wait_time FROM pg_stat_lock WHERE waits > 0 ORDER BY wait_time DESC;`,
      },
    ],
  },

  mod06: {
    kind: 'howto',
    headline: 'From Scratch to Live Replica: Streaming & Logical Replication (10.10.1.11 → 10.10.1.12)',
    summary:
      'Complete real-world runbook starting from PGDG repository installation on both servers, enabling WAL + archive_mode in postgresql.conf on Primary (10.10.1.11), cloning Standby (10.10.1.12) via pg_basebackup, verifying live row replication, and activating PG 19 zero-restart Logical Replication to 10.10.1.13.',
    topology: [
      { role: 'Primary DB', ip: '10.10.1.11', detail: 'Read/Write · PG 19 · :5432' },
      { role: 'Standby Replica', ip: '10.10.1.12', detail: 'Physical Streaming Read-Only · :5432' },
      { role: 'Logical Subscriber', ip: '10.10.1.13', detail: 'Optional Analytics / CDC Target · :5432' },
    ],
    prodConfigLabel: 'Primary /etc/postgresql/19/main/postgresql.conf (10.10.1.11)',
    prodConfigBlock: `listen_addresses = '*'                  # accept connections from 10.10.1.12 & app subnet
wal_level = 'replica'                   # PG 19 upgrades effective_wal_level to logical online!
archive_mode = on                       # keep WAL archive so standby never falls out of sync
archive_command = 'test ! -f /var/lib/postgresql/19/wal_archive/%f && cp %p /var/lib/postgresql/19/wal_archive/%f'
max_wal_senders = 10
max_replication_slots = 10
max_slot_wal_keep_size = '50GB'         # caps WAL retention if standby goes offline
wal_keep_size = '2GB'
hot_standby = on
track_commit_timestamp = on`,
    whatToEnable: [
      {
        setting: 'wal_level = replica + archive_mode = on',
        recommended: 'Enable on Primary before cloning',
        impact: 'Ensures WAL carries full physical replication data and archives segments safely.',
        command: "ALTER SYSTEM SET wal_level = 'replica'; ALTER SYSTEM SET archive_mode = on;",
      },
      {
        setting: 'max_slot_wal_keep_size = 50GB',
        recommended: '20%–30% of free pg_wal disk',
        impact: 'Prevents an offline standby slot from filling Primary disk to 100%.',
        command: "ALTER SYSTEM SET max_slot_wal_keep_size = '50GB'; SELECT pg_reload_conf();",
      },
      {
        setting: 'PG 19 WAIT FOR LSN',
        recommended: 'Read-your-writes on Standby 10.10.1.12',
        impact: 'App reads on Standby pause briefly until the primary commit LSN replays.',
        command: "WAIT FOR LSN '0/4A20180' WITH (mode 'standby_replay', timeout '2s');",
      },
    ],
    steps: [
      {
        step: 1,
        where: 'BOTH Servers (10.10.1.11 & 10.10.1.12 · Shell)',
        title: 'Add official PGDG repo and install PostgreSQL 19 on Primary & Standby',
        why: 'Run these exact commands on both 10.10.1.11 and 10.10.1.12 so both run identical PG 19 binaries.',
        command: `sudo apt-get update && sudo apt-get install -y curl ca-certificates gnupg lsb-release
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc --fail \\
  https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \\
  | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt-get update && sudo apt-get install -y postgresql-19`,
      },
      {
        step: 2,
        where: 'Primary Server (10.10.1.11 · Config & Archive Dir)',
        title: 'Enable listen_addresses, wal_level, archive_mode & replication slots in postgresql.conf',
        why: 'Prepares WAL archiving, network listening, and bounded replication slots on 10.10.1.11.',
        command: `sudo mkdir -p /var/lib/postgresql/19/wal_archive
sudo chown postgres:postgres /var/lib/postgresql/19/wal_archive

sudo tee /etc/postgresql/19/main/conf.d/replication.conf > /dev/null <<'EOF'
listen_addresses = '*'
wal_level = 'replica'
archive_mode = on
archive_command = 'test ! -f /var/lib/postgresql/19/wal_archive/%f && cp %p /var/lib/postgresql/19/wal_archive/%f'
max_wal_senders = 10
max_replication_slots = 10
max_slot_wal_keep_size = '50GB'
wal_keep_size = '2GB'
hot_standby = on
EOF`,
      },
      {
        step: 3,
        where: 'Primary Server (10.10.1.11 · pg_hba.conf + Role + Restart)',
        title: 'Create replicator user, replication slot, allow 10.10.1.12 in pg_hba.conf & restart',
        why: 'Grants 10.10.1.12 secure SCRAM access to pull pg_basebackup and stream WAL.',
        command: `echo "host replication replicator 10.10.1.12/32 scram-sha-256" | sudo tee -a /etc/postgresql/19/main/pg_hba.conf
sudo systemctl restart postgresql

sudo -u postgres psql -c "CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD 'StrongRepPassword123!';"
sudo -u postgres psql -c "SELECT pg_create_physical_replication_slot('standby_1');"`,
      },
      {
        step: 4,
        where: 'Standby Server (10.10.1.12 · Shell)',
        title: 'Stop Standby, clone Primary (10.10.1.11) with pg_basebackup -R, and start Standby',
        why: '-R automatically writes standby.signal and primary_conninfo pointing to 10.10.1.11.',
        command: `sudo systemctl stop postgresql
sudo rm -rf /var/lib/postgresql/19/main/*
PGPASSWORD='StrongRepPassword123!' sudo -u postgres pg_basebackup \\
  -h 10.10.1.11 -p 5432 -U replicator \\
  -D /var/lib/postgresql/19/main \\
  -Fp -Xs -P -R -S standby_1

# Verify generated primary_conninfo:
sudo cat /var/lib/postgresql/19/main/postgresql.auto.conf
sudo systemctl start postgresql`,
      },
      {
        step: 5,
        where: 'Primary (10.10.1.11) & Standby (10.10.1.12) · Real-World Test',
        title: 'Test live row replication and check byte lag',
        why: 'Proves writes on 10.10.1.11 replicate immediately to 10.10.1.12.',
        command: `# 1. Create a test row on PRIMARY (10.10.1.11):
psql -h 10.10.1.11 -U postgres -c "CREATE TABLE IF NOT EXISTS rep_test (id serial PRIMARY KEY, note text, ts timestamptz DEFAULT now());"
psql -h 10.10.1.11 -U postgres -c "INSERT INTO rep_test (note) VALUES ('hello from primary 10.10.1.11');"

# 2. Check streaming status on PRIMARY (10.10.1.11):
psql -h 10.10.1.11 -U postgres -c "SELECT client_addr, state, sent_lsn, replay_lsn, pg_size_pretty(pg_wal_lsn_diff(sent_lsn, replay_lsn)) AS lag FROM pg_stat_replication;"

# 3. Read replicated row on STANDBY (10.10.1.12):
psql -h 10.10.1.12 -U postgres -c "SELECT pg_is_in_recovery(), * FROM rep_test;"`,
      },
      {
        step: 6,
        where: 'Primary (10.10.1.11) → Subscriber (10.10.1.13) · PG 19 Logical',
        title: 'Optional: Enable Logical Replication online (zero restart in PG 19)',
        why: 'In PG 19, creating a publication/subscription upgrades effective_wal_level to logical without restarting Primary.',
        command: `# On PRIMARY (10.10.1.11):
psql -h 10.10.1.11 -U postgres -c "CREATE PUBLICATION pub_analytics FOR ALL TABLES, ALL SEQUENCES;"
psql -h 10.10.1.11 -U postgres -c "SHOW effective_wal_level;"

# On SUBSCRIBER (10.10.1.13):
psql -h 10.10.1.13 -U postgres -c "CREATE SUBSCRIPTION sub_analytics CONNECTION 'host=10.10.1.11 port=5432 dbname=postgres user=replicator password=StrongRepPassword123!' PUBLICATION pub_analytics;"`,
      },
    ],
  },

  mod07: {
    kind: 'howto',
    headline: 'Step-by-Step Guide: Partitioning, Online Detach & Remote FDW (10.10.1.11 → 10.10.1.30)',
    summary:
      'Real-world SQL workflow on Primary (10.10.1.11) to partition a growing events table by month, verify pruning, archive old months online with CONCURRENTLY, and federate queries to a Warehouse server (10.10.1.30).',
    topology: [
      { role: 'Primary OLTP DB', ip: '10.10.1.11', detail: 'Partitioned events table + lz4 TOAST' },
      { role: 'Remote Warehouse DB', ip: '10.10.1.30', detail: 'Queried remotely via postgres_fdw' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf (10.10.1.11)',
    prodConfigBlock: `enable_partition_pruning = on
default_toast_compression = 'lz4'       # PG 19 default fast TOAST compression`,
    whatToEnable: [
      {
        setting: 'enable_partition_pruning = on',
        recommended: 'on (always)',
        impact: 'Skips non-matching monthly partitions during planning and execution.',
        command: 'SHOW enable_partition_pruning;',
      },
      {
        setting: 'default_toast_compression = lz4',
        recommended: 'lz4 (PG 19 default)',
        impact: 'Compresses large JSONB/text payloads 2–4× faster than pglz.',
        command: "ALTER SYSTEM SET default_toast_compression = 'lz4'; SELECT pg_reload_conf();",
      },
      {
        setting: 'DETACH PARTITION ... CONCURRENTLY',
        recommended: 'Always use CONCURRENTLY',
        impact: 'Detaches old months for archiving without blocking active queries.',
        command: 'ALTER TABLE events DETACH PARTITION events_2026_11 CONCURRENTLY;',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Primary DB (10.10.1.11 · psql)',
        title: 'Create monthly RANGE-partitioned table & child partitions',
        why: 'Primary key includes the partition column (created_at) as required by declarative partitioning.',
        command: `CREATE TABLE events (
  id         bigint GENERATED ALWAYS AS IDENTITY,
  created_at timestamptz NOT NULL,
  payload    jsonb NOT NULL,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE events_2026_11 PARTITION OF events FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE events_2026_12 PARTITION OF events FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE events_default PARTITION OF events DEFAULT;`,
      },
      {
        step: 2,
        where: 'Primary DB (10.10.1.11 · psql Verify)',
        title: 'Insert sample data and verify Partition Pruning in EXPLAIN',
        why: 'Confirms PostgreSQL touches ONLY events_2026_12 and skips November.',
        command: `INSERT INTO events (created_at, payload)
SELECT '2026-12-10'::timestamptz, jsonb_build_object('event', 'checkout', 'seq', g)
FROM generate_series(1, 5000) g;

EXPLAIN (ANALYZE, COSTS OFF)
SELECT count(*) FROM events WHERE created_at >= '2026-12-01' AND created_at < '2026-12-15';`,
      },
      {
        step: 3,
        where: 'Primary DB (10.10.1.11 · Online Maintenance)',
        title: 'Attach January partition & detach November online without locks',
        why: 'Pre-validating CHECK lets ATTACH skip full-table scan lock; DETACH CONCURRENTLY never blocks traffic.',
        command: `CREATE TABLE events_2027_01 (LIKE events INCLUDING ALL);
ALTER TABLE events_2027_01 ADD CONSTRAINT chk_2027_01
  CHECK (created_at >= '2027-01-01' AND created_at < '2027-02-01');
ALTER TABLE events ATTACH PARTITION events_2027_01
  FOR VALUES FROM ('2027-01-01') TO ('2027-02-01');

ALTER TABLE events DETACH PARTITION events_2026_11 CONCURRENTLY;`,
      },
      {
        step: 4,
        where: 'Primary (10.10.1.11) → Warehouse (10.10.1.30)',
        title: 'Query Remote Warehouse DB (10.10.1.30) using postgres_fdw',
        why: 'Imports remote table definitions & stats so joins and filters push down to 10.10.1.30.',
        command: `CREATE EXTENSION IF NOT EXISTS postgres_fdw;
CREATE SERVER warehouse_srv FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (host '10.10.1.30', port '5432', dbname 'warehouse');
CREATE USER MAPPING FOR postgres SERVER warehouse_srv
  OPTIONS (user 'fdw_reader', password 'SecretFdwPassword!');
IMPORT FOREIGN SCHEMA public LIMIT TO (daily_summary)
  FROM SERVER warehouse_srv INTO public;`,
      },
    ],
  },

  mod08: {
    kind: 'howto',
    headline: 'From Repo to Upgrade: Hardening Auth, Backup & pg_upgrade --link (10.10.1.11)',
    summary:
      'Complete real-world workflow to install PG 19 from PGDG repo alongside PG 18, enforce TLS + SCRAM-SHA-256 in pg_hba.conf & pg_hosts.conf, take a safety backup to 10.10.1.50, and upgrade in-place with pg_upgrade --link.',
    topology: [
      { role: 'DB Host (PG 18 → 19)', ip: '10.10.1.11', detail: 'In-place pg_upgrade --link + TLS SNI' },
      { role: 'Backup Storage', ip: '10.10.1.50', detail: 'Stores pre-upgrade pg_dump & pg_basebackup' },
      { role: 'App Subnet', ip: '10.10.2.0/24', detail: 'Allowed via hostssl scram-sha-256' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf & pg_hba.conf',
    prodConfigBlock: `ssl = on
ssl_min_protocol_version = 'TLSv1.3'
password_encryption = 'scram-sha-256'
max_locks_per_transaction = 128         # PG 19 doubled default for upgrades & partitions
# In pg_hba.conf:
# hostssl  prod_db  app_rw  10.10.2.0/24  scram-sha-256`,
    whatToEnable: [
      {
        setting: 'password_encryption = scram-sha-256',
        recommended: 'scram-sha-256 (remove MD5)',
        impact: 'Protects passwords from replay attacks; PG 19 emits deprecation warnings for MD5.',
        command: "ALTER SYSTEM SET password_encryption = 'scram-sha-256';",
      },
      {
        setting: 'TLSv1.3 + hostssl in pg_hba.conf',
        recommended: 'Require TLS for all remote IPs',
        impact: 'Encrypts credentials and query payloads over the network.',
        command: "ALTER SYSTEM SET ssl_min_protocol_version = 'TLSv1.3';",
      },
      {
        setting: 'vacuumdb --analyze-in-stages',
        recommended: 'Run immediately after pg_upgrade',
        impact: 'Regenerates planner statistics in fast stages so post-upgrade queries stay fast.',
        command: 'vacuumdb --all --analyze-in-stages --jobs=4',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'DB Host (10.10.1.11 · Shell)',
        title: 'Add PGDG repository and install PostgreSQL 19 packages beside PG 18',
        why: 'pg_upgrade requires both old (18) and new (19) binaries installed on 10.10.1.11.',
        command: `sudo apt-get update && sudo apt-get install -y curl ca-certificates gnupg lsb-release
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc --fail \\
  https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \\
  | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt-get update && sudo apt-get install -y postgresql-19`,
      },
      {
        step: 2,
        where: 'DB Host (10.10.1.11) → Backup Server (10.10.1.50)',
        title: 'Take safety backups before upgrading & configure SCRAM + hostssl',
        why: 'Protects production with a verified backup before touching data files.',
        command: `pg_dump -h 10.10.1.11 -U postgres -Fd -j 4 -d prod_db -f /mnt/backups_10_10_1_50/prod_db_pg18
psql -h 10.10.1.11 -U postgres -c "CREATE ROLE app_rw WITH LOGIN PASSWORD 'StrongAppPassword!' VALID UNTIL '2027-06-01';"
echo "hostssl prod_db app_rw 10.10.2.0/24 scram-sha-256" | sudo tee -a /etc/postgresql/19/main/pg_hba.conf`,
      },
      {
        step: 3,
        where: 'DB Host (10.10.1.11 · Shell)',
        title: 'Stop PG 18, verify with --check, then run zero-copy pg_upgrade --link',
        why: '--link hard-links data files in minutes without duplicating terabytes of disk.',
        command: `sudo systemctl stop postgresql@18-main
sudo systemctl stop postgresql@19-main

sudo -u postgres /usr/lib/postgresql/19/bin/pg_upgrade \\
  --old-bindir=/usr/lib/postgresql/18/bin \\
  --new-bindir=/usr/lib/postgresql/19/bin \\
  --old-datadir=/var/lib/postgresql/18/main \\
  --new-datadir=/var/lib/postgresql/19/main \\
  --link --jobs=4 --check

# If check succeeds, run without --check:
sudo -u postgres /usr/lib/postgresql/19/bin/pg_upgrade \\
  --old-bindir=/usr/lib/postgresql/18/bin \\
  --new-bindir=/usr/lib/postgresql/19/bin \\
  --old-datadir=/var/lib/postgresql/18/main \\
  --new-datadir=/var/lib/postgresql/19/main \\
  --link --jobs=4`,
      },
      {
        step: 4,
        where: 'DB Host (10.10.1.11 · Post-Upgrade)',
        title: 'Start PG 19 and warm optimizer statistics with vacuumdb',
        why: 'Restores fast query plans immediately after upgrade.',
        command: `sudo systemctl start postgresql@19-main
sudo -u postgres /usr/lib/postgresql/19/bin/vacuumdb --all --analyze-in-stages --jobs=4
psql -h 10.10.1.11 -U postgres -c "SELECT version();"`,
      },
    ],
  },

  mod09: {
    kind: 'howto',
    headline: 'From Install to Production: PgBouncer Pooling (10.10.2.20 → 10.10.1.25:6432 → 10.10.1.11:5432)',
    summary:
      'Complete real-world PgBouncer installation from PGDG repo, SCRAM userlist export from Primary (10.10.1.11), pgbouncer.ini setup on Pooler Host (10.10.1.25), testing from App Server (10.10.2.20), and zero-downtime PAUSE/RESUME.',
    topology: [
      { role: 'App Server', ip: '10.10.2.20', detail: '1,500 app connections -> 10.10.1.25:6432' },
      { role: 'PgBouncer Host', ip: '10.10.1.25', detail: 'Listens :6432 · Transaction Mode (40 slots)' },
      { role: 'Primary DB', ip: '10.10.1.11', detail: 'PostgreSQL 19 :5432 · only 40 backends!' },
    ],
    prodConfigLabel: '/etc/pgbouncer/pgbouncer.ini (on 10.10.1.25)',
    prodConfigBlock: `[databases]
app_db = host=10.10.1.11 port=5432 dbname=app_db

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 6432
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
max_client_conn = 5000
default_pool_size = 40
min_pool_size = 10
reserve_pool_size = 10
max_prepared_statements = 200
server_idle_timeout = 60
admin_users = postgres`,
    whatToEnable: [
      {
        setting: 'pool_mode = transaction',
        recommended: 'transaction (for OLTP)',
        impact: 'Multiplexes 1,500+ app clients onto 40 DB backends, saving ~14 GB RAM.',
        command: 'pool_mode = transaction',
      },
      {
        setting: 'max_prepared_statements = 200',
        recommended: '100–500',
        impact: 'Supports ORM/JDBC/Go prepared statements safely in transaction mode.',
        command: 'max_prepared_statements = 200',
      },
      {
        setting: 'auth_type = scram-sha-256',
        recommended: 'scram-sha-256',
        impact: 'Matches PostgreSQL 19 SCRAM authentication end-to-end.',
        command: 'auth_type = scram-sha-256',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'PgBouncer Host (10.10.1.25 · Shell)',
        title: 'Add PGDG repository and install PgBouncer',
        why: 'PGDG ships up-to-date PgBouncer (1.21+) with max_prepared_statements support.',
        command: `sudo apt-get update && sudo apt-get install -y curl ca-certificates gnupg lsb-release
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc --fail \\
  https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \\
  | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt-get update && sudo apt-get install -y pgbouncer postgresql-client-19`,
      },
      {
        step: 2,
        where: 'PgBouncer Host (10.10.1.25) ← Primary (10.10.1.11)',
        title: 'Export SCRAM verifiers from 10.10.1.11 into /etc/pgbouncer/userlist.txt',
        why: 'Allows PgBouncer to verify SCRAM logins on behalf of 10.10.1.11.',
        command: `psql -h 10.10.1.11 -U postgres -Atc \\
  "SELECT '\"' || rolname || '\" \"' || rolpassword || '\"' FROM pg_authid WHERE rolcanlogin;" \\
  | sudo tee /etc/pgbouncer/userlist.txt
sudo chown postgres:postgres /etc/pgbouncer/userlist.txt
sudo chmod 640 /etc/pgbouncer/userlist.txt`,
      },
      {
        step: 3,
        where: 'PgBouncer Host (10.10.1.25 · /etc/pgbouncer/pgbouncer.ini)',
        title: 'Configure pgbouncer.ini pointing to 10.10.1.11:5432 and start service',
        why: 'Caps PostgreSQL backends at 40 while serving up to 5,000 clients.',
        command: `sudo tee /etc/pgbouncer/pgbouncer.ini > /dev/null <<'EOF'
[databases]
app_db = host=10.10.1.11 port=5432 dbname=app_db

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 6432
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
max_client_conn = 5000
default_pool_size = 40
min_pool_size = 10
max_prepared_statements = 200
admin_users = postgres
EOF
sudo systemctl enable --now pgbouncer
sudo systemctl restart pgbouncer`,
      },
      {
        step: 4,
        where: 'App Server (10.10.2.20) & PgBouncer Admin (10.10.1.25:6432)',
        title: 'Test app traffic through :6432 and inspect SHOW POOLS / PAUSE-RESUME',
        why: 'Confirms multiplexing works and demonstrates zero-downtime DB maintenance.',
        command: `# From App Server (10.10.2.20):
psql -h 10.10.1.25 -p 6432 -U app_rw -d app_db -c "SELECT inet_server_addr(), now();"

# Monitor pools on PgBouncer (10.10.1.25):
psql -h 10.10.1.25 -p 6432 -U postgres pgbouncer -c "SHOW POOLS;"
psql -h 10.10.1.25 -p 6432 -U postgres pgbouncer -c "SHOW STATS;"

# Zero-downtime DB restart pattern:
psql -h 10.10.1.25 -p 6432 -U postgres pgbouncer -c "PAUSE app_db;"
# ...restart/switchover 10.10.1.11...
psql -h 10.10.1.25 -p 6432 -U postgres pgbouncer -c "RESUME app_db;"`,
      },
    ],
  },

  mod10: {
    kind: 'howto',
    headline: 'From Packages to Failover: 3-Node Patroni + etcd + HAProxy (10.10.1.5 → .11/.12/.13)',
    summary:
      'End-to-end production HA setup: install etcd, PostgreSQL 19, Patroni, and HAProxy across a 3-node cluster (10.10.1.11–.13) + HAProxy VIP (10.10.1.5), configure /etc/patroni/patroni.yml, wire /primary & /replica routing, and run a live switchover test.',
    topology: [
      { role: 'HAProxy Router', ip: '10.10.1.5', detail: ':5000 (Primary RW) · :5001 (Standby RO)' },
      { role: 'Node 1 (pg1 + etcd1)', ip: '10.10.1.11', detail: 'Initial Leader · PG 19 :5432 · API :8008' },
      { role: 'Node 2 (pg2 + etcd2)', ip: '10.10.1.12', detail: 'Standby Replica · PG 19 :5432 · API :8008' },
      { role: 'Node 3 (pg3 + etcd3)', ip: '10.10.1.13', detail: 'Standby Replica · PG 19 :5432 · API :8008' },
    ],
    prodConfigLabel: '/etc/patroni/patroni.yml (Node 1: 10.10.1.11)',
    prodConfigBlock: `scope: pg19-prod
name: pg1
restapi:
  listen: 10.10.1.11:8008
  connect_address: 10.10.1.11:8008
etcd3:
  hosts: 10.10.1.11:2379,10.10.1.12:2379,10.10.1.13:2379
bootstrap:
  dcs:
    ttl: 30
    loop_wait: 10
    retry_timeout: 10
    maximum_lag_on_failover: 1048576
    postgresql:
      use_pg_rewind: true
      use_slots: true
      parameters:
        wal_level: replica
        archive_mode: on
        archive_command: 'cp %p /var/lib/postgresql/19/wal_archive/%f'`,
    whatToEnable: [
      {
        setting: '3-node etcd quorum (10.10.1.11/.12/.13)',
        recommended: 'Odd number (3 or 5)',
        impact: 'Guarantees only 1 node can hold /leader at any time (zero split-brain).',
        command: 'etcdctl --endpoints=http://10.10.1.11:2379,http://10.10.1.12:2379,http://10.10.1.13:2379 endpoint health',
      },
      {
        setting: 'use_pg_rewind: true',
        recommended: 'Enabled in patroni.yml',
        impact: 'Auto-heals a crashed old primary so it rejoins as standby in seconds.',
        command: 'patronictl -c /etc/patroni/patroni.yml show-config',
      },
      {
        setting: 'HAProxy GET /primary (:5000) & GET /replica (:5001)',
        recommended: '2s health check interval',
        impact: 'Routes app connections automatically to whichever node is currently leader.',
        command: 'curl -s -o /dev/null -w "%{http_code}\\n" http://10.10.1.11:8008/primary',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'All 3 DB Nodes (10.10.1.11, .12, .13 · Shell)',
        title: 'Install PGDG repo, PostgreSQL 19, Patroni, and etcd',
        why: 'Patroni manages PostgreSQL directly, so disable the default systemd postgresql unit.',
        command: `sudo apt-get update && sudo apt-get install -y postgresql-19 patroni etcd-server etcd-client
sudo systemctl disable --now postgresql`,
      },
      {
        step: 2,
        where: 'Node 1 (10.10.1.11) then Nodes 2 & 3 (.12, .13)',
        title: 'Write /etc/patroni/patroni.yml and start Patroni cluster',
        why: 'Change name & IP to pg2/10.10.1.12 and pg3/10.10.1.13 on the other two nodes.',
        command: `sudo mkdir -p /etc/patroni /var/lib/postgresql/19/wal_archive
sudo chown -R postgres:postgres /var/lib/postgresql/19/wal_archive
sudo tee /etc/patroni/patroni.yml > /dev/null <<'EOF'
scope: pg19-prod
name: pg1
restapi:
  listen: 10.10.1.11:8008
  connect_address: 10.10.1.11:8008
etcd3:
  hosts: 10.10.1.11:2379,10.10.1.12:2379,10.10.1.13:2379
bootstrap:
  dcs:
    ttl: 30
    loop_wait: 10
    postgresql:
      use_pg_rewind: true
      use_slots: true
postgresql:
  listen: 0.0.0.0:5432
  connect_address: 10.10.1.11:5432
  data_dir: /var/lib/postgresql/19/patroni
  bin_dir: /usr/lib/postgresql/19/bin
EOF
sudo systemctl enable --now patroni
patronictl -c /etc/patroni/patroni.yml list`,
      },
      {
        step: 3,
        where: 'HAProxy Server (10.10.1.5 · Shell & Config)',
        title: 'Install HAProxy and configure /primary (:5000) & /replica (:5001)',
        why: 'Apps always connect to 10.10.1.5:5000 regardless of which DB node is leader.',
        command: `sudo apt-get update && sudo apt-get install -y haproxy
sudo tee -a /etc/haproxy/haproxy.cfg > /dev/null <<'EOF'
listen pg_read_write
    bind *:5000
    option httpchk GET /primary
    http-check expect status 200
    default-server inter 2s fall 3 rise 2 on-marked-down shutdown-sessions
    server pg1 10.10.1.11:5432 maxconn 500 check port 8008
    server pg2 10.10.1.12:5432 maxconn 500 check port 8008
    server pg3 10.10.1.13:5432 maxconn 500 check port 8008

listen pg_read_only
    bind *:5001
    balance leastconn
    option httpchk GET /replica
    http-check expect status 200
    server pg1 10.10.1.11:5432 maxconn 500 check port 8008
    server pg2 10.10.1.12:5432 maxconn 500 check port 8008
    server pg3 10.10.1.13:5432 maxconn 500 check port 8008
EOF
sudo systemctl enable --now haproxy && sudo systemctl reload haproxy`,
      },
      {
        step: 4,
        where: 'Live Switchover Test (10.10.1.5:5000)',
        title: 'Verify HAProxy routing and perform a planned switchover',
        why: 'Proves HAProxy switches writes from pg1 (10.10.1.11) to pg2 (10.10.1.12) in seconds.',
        command: `psql -h 10.10.1.5 -p 5000 -U postgres -c "SELECT inet_server_addr();"
patronictl -c /etc/patroni/patroni.yml switchover --master pg1 --candidate pg2 --force
psql -h 10.10.1.5 -p 5000 -U postgres -c "SELECT inet_server_addr();"`,
      },
    ],
  },

  mod11: {
    kind: 'howto',
    headline: 'From Repo to PITR Restore: Production (10.10.1.11) ↔ Backup Server (10.10.1.50)',
    summary:
      'Complete real-world pgBackRest setup from PGDG repo installation on both Production DB (10.10.1.11) and Backup Repository Server (10.10.1.50), SSH trust, enabling archive_mode in postgresql.conf, running Full/Diff backups, and recovering from an accidental DROP TABLE on Recovery Host (10.10.1.51).',
    topology: [
      { role: 'Production DB', ip: '10.10.1.11', detail: 'PG 19 · archive_mode = on -> 10.10.1.50' },
      { role: 'Backup Repository', ip: '10.10.1.50', detail: '/var/lib/pgbackrest (zstd Full/Diff + WAL)' },
      { role: 'Recovery / Drill Host', ip: '10.10.1.51', detail: 'Target for PITR --target-time restore' },
    ],
    prodConfigLabel: 'Production /etc/postgresql/19/main/postgresql.conf (10.10.1.11)',
    prodConfigBlock: `wal_level = 'replica'
archive_mode = on
archive_command = 'pgbackrest --stanza=prod archive-push %p'
archive_timeout = '300s'                # forces WAL switch every 5m even on quiet DBs
max_wal_senders = 5`,
    whatToEnable: [
      {
        setting: 'archive_mode = on + archive-async = y',
        recommended: 'Always ON in production',
        impact: 'Pushes every completed WAL segment to Backup Server 10.10.1.50 without slowing commits.',
        command: "ALTER SYSTEM SET archive_mode = on; ALTER SYSTEM SET archive_command = 'pgbackrest --stanza=prod archive-push %p';",
      },
      {
        setting: 'process-max = 4 + compress-type = zst',
        recommended: 'Parallel zstd compression',
        impact: 'Speeds up backups and PITR restores 3–6× while cutting storage cost.',
        command: 'pgbackrest --stanza=prod --process-max=4 --type=full backup',
      },
      {
        setting: 'repo1-retention-full = 2',
        recommended: '2–4 full backups retained',
        impact: 'Automatically expires old backups and obsolete WAL segments.',
        command: 'pgbackrest --stanza=prod info',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Production (10.10.1.11) & Backup Server (10.10.1.50 · Shell)',
        title: 'Install PGDG repo + pgBackRest on both servers & set up SSH key',
        why: 'Production pushes WAL over SSH to 10.10.1.50, and 10.10.1.50 pulls base backups without passwords.',
        command: `# Run on BOTH 10.10.1.11 and 10.10.1.50:
sudo apt-get update && sudo apt-get install -y curl ca-certificates gnupg lsb-release
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc --fail \\
  https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \\
  | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt-get update && sudo apt-get install -y pgbackrest

# Passwordless SSH between postgres users (run on 10.10.1.11 and 10.10.1.50):
sudo -u postgres ssh-keygen -t ed25519 -N ""
# Copy ~/.ssh/id_ed25519.pub between postgres@10.10.1.11 and pgbackrest@10.10.1.50`,
      },
      {
        step: 2,
        where: 'Backup Server (10.10.1.50) & Production (10.10.1.11)',
        title: 'Configure /etc/pgbackrest.conf on Production and Backup Server',
        why: 'Defines the stanza, retention policy, zstd compression, and remote repository IP (10.10.1.50).',
        command: `# On Production DB (10.10.1.11) -> /etc/pgbackrest.conf:
sudo tee /etc/pgbackrest.conf > /dev/null <<'EOF'
[global]
repo1-host=10.10.1.50
repo1-host-user=pgbackrest
process-max=4
compress-type=zst
archive-async=y
spool-path=/var/spool/pgbackrest

[prod]
pg1-path=/var/lib/postgresql/19/main
EOF

# On Backup Server (10.10.1.50) -> /etc/pgbackrest.conf:
sudo tee /etc/pgbackrest.conf > /dev/null <<'EOF'
[global]
repo1-path=/var/lib/pgbackrest
repo1-retention-full=2
repo1-retention-diff=7
process-max=4
compress-type=zst

[prod]
pg1-host=10.10.1.11
pg1-host-user=postgres
pg1-path=/var/lib/postgresql/19/main
EOF`,
      },
      {
        step: 3,
        where: 'Production DB (10.10.1.11 · Config & Restart)',
        title: 'Enable archive_mode & pgbackrest archive_command in postgresql.conf',
        why: 'archive_mode = on requires one PostgreSQL restart to activate.',
        command: `sudo mkdir -p /var/spool/pgbackrest && sudo chown postgres:postgres /var/spool/pgbackrest
sudo -u postgres psql -c "ALTER SYSTEM SET wal_level = 'replica';"
sudo -u postgres psql -c "ALTER SYSTEM SET archive_mode = on;"
sudo -u postgres psql -c "ALTER SYSTEM SET archive_command = 'pgbackrest --stanza=prod archive-push %p';"
sudo -u postgres psql -c "ALTER SYSTEM SET archive_timeout = '300s';"
sudo systemctl restart postgresql`,
      },
      {
        step: 4,
        where: 'Backup Server (10.10.1.50 · Initialize & Backup)',
        title: 'Create stanza, verify WAL archive check, and run Full + Diff backups',
        why: 'stanza-create registers the cluster; check proves WAL arrives cleanly on 10.10.1.50.',
        command: `sudo -u pgbackrest pgbackrest --stanza=prod stanza-create
sudo -u pgbackrest pgbackrest --stanza=prod check
sudo -u pgbackrest pgbackrest --stanza=prod --type=full backup
# Next day differential backup:
sudo -u pgbackrest pgbackrest --stanza=prod --type=diff backup
sudo -u pgbackrest pgbackrest --stanza=prod info`,
      },
      {
        step: 5,
        where: 'Recovery Host (10.10.1.51 · Real-World PITR Disaster Drill)',
        title: 'Recover from accidental DROP TABLE at 14:22:10 UTC by restoring to 14:22:09 UTC',
        why: 'Restores base backup from 10.10.1.50 and replays WAL up to 1 second before the mistake.',
        command: `sudo systemctl stop postgresql
sudo rm -rf /var/lib/postgresql/19/main/*
sudo -u postgres pgbackrest --stanza=prod \\
  --type=time \\
  --target="2026-12-16 14:22:09+00" \\
  --target-action=promote \\
  --process-max=4 restore
sudo systemctl start postgresql
psql -U postgres -c "SELECT pg_is_in_recovery(), count(*) FROM orders;"`,
      },
    ],
  },

  mod12: {
    kind: 'howto',
    headline: 'From Install to Triage: Prometheus Monitoring, Debezium CDC & pgvector (10.10.1.11 ↔ 10.10.1.60)',
    summary:
      'Step-by-step setup to install pgvector + pg_stat_statements on Production (10.10.1.11), enable wait-event/IO timing, deploy postgres_exporter + Prometheus on Monitoring Host (10.10.1.60), and run live CDC + incident triage queries.',
    topology: [
      { role: 'Production DB', ip: '10.10.1.11', detail: 'PG 19 · pg_stat_* + pgvector + CDC pub' },
      { role: 'Monitoring & CDC Host', ip: '10.10.1.60', detail: 'postgres_exporter :9187 · Prometheus :9090 · Kafka :8083' },
    ],
    prodConfigLabel: '/etc/postgresql/19/main/postgresql.conf (10.10.1.11)',
    prodConfigBlock: `shared_preload_libraries = 'pg_stat_statements'
track_io_timing = on                    # exact I/O ms in pg_stat_io & EXPLAIN (IO)
log_min_duration_statement = '500ms'
log_lock_waits = on`,
    whatToEnable: [
      {
        setting: 'track_io_timing = on',
        recommended: 'on',
        impact: 'Populates read_time / write_time in pg_stat_io and EXPLAIN (BUFFERS, IO).',
        command: 'ALTER SYSTEM SET track_io_timing = on; SELECT pg_reload_conf();',
      },
      {
        setting: 'pg_monitor built-in role',
        recommended: 'Grant to pg_exporter only',
        impact: 'Gives Prometheus read-only telemetry access without superuser privileges.',
        command: 'GRANT pg_monitor TO pg_exporter;',
      },
      {
        setting: 'pgvector HNSW index',
        recommended: 'm=16, ef_construction=64',
        impact: 'Delivers sub-10ms AI vector similarity search directly inside PostgreSQL.',
        command: 'CREATE INDEX CONCURRENTLY ON docs USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);',
      },
    ],
    steps: [
      {
        step: 1,
        where: 'Production DB (10.10.1.11 · Shell & psql)',
        title: 'Install pgvector from PGDG repo and enable core telemetry views',
        why: 'Installs PG 19 pgvector package and activates I/O timing + slow query tracking.',
        command: `sudo apt-get update && sudo apt-get install -y postgresql-19-pgvector
sudo -u postgres psql -c "ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';"
sudo -u postgres psql -c "ALTER SYSTEM SET track_io_timing = on;"
sudo -u postgres psql -c "ALTER SYSTEM SET log_min_duration_statement = '500ms';"
sudo systemctl restart postgresql
sudo -u postgres psql -c "CREATE EXTENSION IF NOT EXISTS pg_stat_statements; CREATE EXTENSION IF NOT EXISTS vector;"`,
      },
      {
        step: 2,
        where: 'Production DB (10.10.1.11 · psql)',
        title: 'Create least-privilege pg_exporter monitoring role',
        why: 'Allows 10.10.1.60 to scrape pg_stat_* safely without superuser access.',
        command: `CREATE USER pg_exporter WITH PASSWORD 'ExporterStrongPass!';
GRANT pg_monitor TO pg_exporter;
-- Add to pg_hba.conf on 10.10.1.11:
-- hostssl postgres pg_exporter 10.10.1.60/32 scram-sha-256`,
      },
      {
        step: 3,
        where: 'Monitoring Host (10.10.1.60 · Shell)',
        title: 'Start postgres_exporter targeting 10.10.1.11 and verify metrics endpoint',
        why: 'Exposes PostgreSQL 19 metrics on 10.10.1.60:9187/metrics for Prometheus & Grafana.',
        command: `docker run -d --name pg_exporter --restart=unless-stopped -p 9187:9187 \\
  -e DATA_SOURCE_NAME="postgresql://pg_exporter:ExporterStrongPass!@10.10.1.11:5432/postgres?sslmode=require" \\
  prometheuscommunity/postgres-exporter

curl -s http://10.10.1.60:9187/metrics | head -n 20`,
      },
      {
        step: 4,
        where: 'Production DB (10.10.1.11 · Incident Triage + CDC + pgvector)',
        title: 'Create CDC publication / HNSW vector index & run 60s incident triage SQL',
        why: 'PG 19 switches effective_wal_level to logical online for Debezium; wait events pinpoint bottlenecks.',
        command: `CREATE PUBLICATION dbz_publication FOR TABLE public.orders, public.customers;

CREATE TABLE IF NOT EXISTS docs (id bigserial PRIMARY KEY, title text, embedding vector(1536));
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_docs_hnsw
  ON docs USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);

-- 60-Second Incident Triage:
SELECT wait_event_type, wait_event, count(*)
FROM pg_stat_activity WHERE state = 'active' GROUP BY 1, 2 ORDER BY 3 DESC;`,
      },
    ],
  },
};
