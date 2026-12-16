import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  apps: { label: '1,500 app connections', sublabel: '60 pods × 25 pool', x: 110, y: 120, w: 180, h: 62, kind: 'client', tooltip: 'Each application pod keeps its own client-side pool. Without a server-side pooler every one of them becomes a PostgreSQL backend.', cells: cells('live', 12) },
  pg: { label: 'PostgreSQL', sublabel: 'max_connections 2000', x: 600, y: 120, w: 180, h: 62, tooltip: 'The database server: each connection is a forked process with its own memory and snapshot cost.' },
  procs: { label: '1,500 backends', sublabel: '~10 MB RSS each', x: 600, y: 300, w: 180, h: 70, kind: 'memory', tooltip: 'Mostly idle backends still consume memory, PGPROC slots, and make every snapshot (GetSnapshotData) scan a larger array.', cells: cells('hot', 3, 'clean', 9) },
  cpu: { label: 'CPU: 64 cores', sublabel: 'context switching', x: 260, y: 320, w: 170, kind: 'memory', tooltip: 'When hundreds of backends are active at once, the kernel scheduler and lock contention dominate — throughput drops while latency explodes.', cells: cells('hot', 10) },
  pgb: { label: 'PgBouncer', sublabel: 'pool_mode = transaction', x: 360, y: 200, w: 180, h: 60, tooltip: 'Lightweight single-threaded (or so_reuseport multi-process) connection pooler speaking the PostgreSQL protocol.' },
  cl: { label: 'clients', sublabel: 'cl_active / cl_waiting', x: 110, y: 200, w: 160, kind: 'client', tooltip: 'Client connections to PgBouncer: cheap (a few KB each).' },
  pool: { label: 'server pool', sublabel: 'default_pool_size 40', x: 620, y: 200, w: 180, h: 70, kind: 'memory', tooltip: 'Real PostgreSQL connections. In transaction mode a server connection is assigned only for the duration of a transaction.', cells: cells('pinned', 6, 'clean', 4) },
  sess: { label: 'session mode', sublabel: '1 client ↔ 1 server', x: 360, y: 70, w: 170, kind: 'config', tooltip: 'Server connection held for the whole client session — safe for everything, but no multiplexing.' },
  txn: { label: 'transaction mode', sublabel: '1500 clients → 40 servers', x: 360, y: 340, w: 200, kind: 'config', tooltip: 'Server returned to the pool at COMMIT/ROLLBACK. Session state (SET, advisory locks, temp tables, LISTEN) must not leak across transactions.' },
  ps: { label: 'prepared stmt cache', sublabel: 'max_prepared_statements 200', x: 360, y: 330, w: 220, h: 66, kind: 'memory', tooltip: 'PgBouncer 1.21+ tracks protocol-level prepared statements per client and transparently prepares them on whichever server connection runs the transaction.', cells: cells('live', 6, 'empty', 4) },
  srvA: { label: 'server conn A', sublabel: 'has S_1 prepared', x: 640, y: 120, w: 170, tooltip: 'Statement already prepared here: executed directly.' },
  srvB: { label: 'server conn B', sublabel: 'prepares S_1 on demand', x: 640, y: 300, w: 170, tooltip: 'First use of S_1 on this connection: PgBouncer injects a Parse before the Bind/Execute.' },
  admin: { label: 'pgbouncer admin', sublabel: 'PAUSE / RESUME / RELOAD', x: 360, y: 60, w: 200, kind: 'client', tooltip: 'Admin console (psql -p 6432 pgbouncer). PAUSE waits for in-flight transactions to finish and then holds new ones.' },
  maint: { label: 'maintenance', sublabel: 'restart / failover', x: 620, y: 340, w: 170, kind: 'external', tooltip: 'Database restart, minor upgrade or failover happening while clients are paused.' },
  ppool: { label: 'Pgpool-II', sublabel: 'load_balance_mode on', x: 360, y: 200, w: 180, h: 60, tooltip: 'Middleware that parses SQL to route writes to the primary and reads to standbys, with optional in-memory result cache.' },
  prim: { label: 'primary', sublabel: 'writes', x: 640, y: 90, w: 150, tooltip: 'Receives INSERT/UPDATE/DELETE, DDL and anything inside a transaction after a write.' },
  rep1: { label: 'replica 1', sublabel: 'weight 0.5', x: 640, y: 210, w: 150, tooltip: 'Receives load-balanced SELECTs according to backend_weight.' },
  rep2: { label: 'replica 2', sublabel: 'weight 0.5', x: 640, y: 330, w: 150, tooltip: 'Second read replica.' },
  qc: { label: 'query cache', sublabel: 'memqcache shmem', x: 360, y: 360, w: 170, kind: 'memory', tooltip: 'Caches SELECT results keyed by query text; invalidated when the underlying tables change. Useful for repetitive read-heavy queries.', cells: cells('live', 5, 'empty', 3) },
  mon: { label: 'SHOW POOLS', sublabel: 'cl_waiting 112 · maxwait 3s', x: 360, y: 70, w: 230, kind: 'config', tooltip: 'Per (database, user) pool state. cl_waiting > 0 for sustained periods means the pool is too small or transactions are too long.' },
  stats: { label: 'SHOW STATS', sublabel: 'avg_xact_time · avg_wait_time', x: 360, y: 350, w: 230, kind: 'config', tooltip: 'Per-database throughput and latency averages: transaction time vs. time clients waited for a server connection.' },
  prom: { label: 'pgbouncer_exporter', sublabel: '→ Prometheus', x: 640, y: 350, w: 180, kind: 'external', tooltip: 'Exports SHOW POOLS/STATS as metrics for alerting.' },
};

export const mod09: DbaModule = {
  id: 'mod09',
  slug: 'pgbouncer-pgpool',
  part: 'ecosystem',
  number: 9,
  title: 'Connection Pooling & Query Routing (PgBouncer & Pgpool-II)',
  subtitle: 'Why process-per-connection needs pooling, PgBouncer transaction pooling and prepared statements, zero-downtime maintenance, and Pgpool-II read/write splitting.',
  docsReference: 'PgBouncer 1.24 docs · Pgpool-II 4.6 docs',
  pg19Highlights: [],
  steps: [
    {
      stepNumber: 1,
      title: 'Backend Process Memory Overhead Without Pooling (10MB/conn & Context Switching)',
      summary:
        'Every PostgreSQL connection is a process. 1,500 application connections mean 1,500 backends, each with several MB of private memory (catalog caches, work areas), PGPROC entries scanned by every snapshot, and — when many are active — CPU time lost to context switches and lock contention. Throughput peaks at a few times the core count of active connections and degrades beyond.',
      diagram: diagram({
        nodes: pickNodes(N, { apps: 'active', pg: 'dirty', procs: 'failed', cpu: 'locked' }),
        edges: [
          edge('apps', 'pg', { label: '1,500 connections', tone: 'rose', animated: true }),
          edge('pg', 'procs', { label: 'fork ×1500', tone: 'rose' }),
          edge('procs', 'cpu', { label: 'scheduler thrash', tone: 'amber', animated: true }),
        ],
        packets: [
          packet('Query', 'apps', 'pg', 'connect', { duration: 1.2 }),
          packet('XID', 'pg', 'procs', 'fork', { delay: 0.5, duration: 1.2 }),
          packet('Heartbeat', 'procs', 'cpu', 'ctx switch', { delay: 1, duration: 1.2 }),
        ],
        callouts: [callout(20, 400, '15 GB RAM for mostly idle sessions; TPS falls past ~4× cores active.', 'danger', 300)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Measure connection overhead on the server',
        code: `psql -Atc "SELECT state, count(*) FROM pg_stat_activity
           WHERE backend_type = 'client backend' GROUP BY 1;"

# Private memory per backend (PSS avoids double-counting shared_buffers)
for p in $(pgrep -f "postgres: app"); do
  awk '/^Pss:/ {s+=$2} END {print s}' /proc/$p/smaps_rollup
done | awk '{t+=$1; n++} END {printf "backends=%d avg_pss=%.1f MB total=%.1f GB\\n", n, t/n/1024, t/1048576}'

vmstat 1 3`,
      },
      terminalOutput: `$ psql -Atc "SELECT state, count(*) FROM pg_stat_activity WHERE backend_type = 'client backend' GROUP BY 1;"
active|61
idle|1398
idle in transaction|41

$ for p in $(pgrep -f "postgres: app"); do ...; done | awk ...
backends=1500 avg_pss=10.4 MB total=15.2 GB

$ vmstat 1 3
procs -----------memory---------- ---swap-- -----io---- -system-- ------cpu-----
 r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st
212  4      0 812204  41220 88120412  0    0   812  4411 88120 412203 61 34  3  2  0
198  3      0 811920  41220 88120880  0    0   790  4380 87211 401887 60 35  3  2  0`,
      dbaNotes: {
        productionTip:
          'Size the number of server connections to roughly (2–4 × CPU cores) of concurrently active work and put a pooler in front for everything else. Monitor idle in transaction — those hold server connections and snapshots.',
        pitfallWarning:
          'Huge max_connections also inflates shared memory for lock tables and predicate locks. Raising it to fix "too many clients" errors moves the problem to memory and CPU.',
        keyParameters: [
          { name: 'max_connections', defaultVal: '100', recommendedVal: '≤ 300–500 behind a pooler', description: 'Total backends allowed.' },
          { name: 'idle_session_timeout', defaultVal: '0', recommendedVal: '10–30min for direct clients', description: 'Closes idle sessions (not for pooler server connections).' },
          { name: 'huge_pages', defaultVal: 'try', recommendedVal: 'on', description: 'Reduces per-backend page-table memory for shared_buffers mapping.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'PgBouncer Session vs. Transaction Pooling (pool_mode = transaction)',
      summary:
        'PgBouncer accepts thousands of cheap client connections and multiplexes them onto a small pool of real server connections. In session mode the mapping lasts for the client’s whole session — little gain for long-lived app pools. In transaction mode a server connection is borrowed at BEGIN and returned at COMMIT, so 1,500 clients run on 40 backends, provided the app does not rely on session state.',
      diagram: diagram({
        nodes: pickNodes(N, { cl: 'active', pgb: 'active', pool: 'healthy', sess: 'idle', txn: 'active', pg: { state: 'healthy', x: 620, y: 360, sublabel: '40 backends' } }),
        edges: [
          edge('cl', 'pgb', { label: '1,500 clients', tone: 'cyan', animated: true }),
          edge('pgb', 'pool', { label: 'lend per txn', tone: 'emerald', animated: true }),
          edge('pool', 'pg', { tone: 'emerald' }),
          edge('sess', 'pgb', { tone: 'neutral', dashed: true }),
          edge('txn', 'pgb', { tone: 'emerald', dashed: true }),
        ],
        packets: [
          packet('Query', 'cl', 'pgb', 'BEGIN', { duration: 1.2 }),
          packet('Query', 'pgb', 'pool', 'assign', { delay: 0.5, duration: 1.2 }),
          packet('Query', 'pool', 'pgb', 'COMMIT→release', { delay: 1.2, duration: 1.2 }),
        ],
        callouts: [callout(20, 300, 'Transaction mode breaks: SET (use SET LOCAL), session advisory locks, LISTEN, WITH HOLD cursors.', 'warn', 230)],
      }),
      cliCommand: {
        language: 'conf',
        label: '/etc/pgbouncer/pgbouncer.ini',
        code: `[databases]
shop = host=10.4.0.10 port=5432 dbname=shop

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 6432
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
max_client_conn = 5000
default_pool_size = 40
min_pool_size = 10
reserve_pool_size = 5
reserve_pool_timeout = 3
server_idle_timeout = 300
query_wait_timeout = 30`,
      },
      terminalOutput: `$ sudo systemctl reload pgbouncer
$ psql -p 6432 -U pgbouncer pgbouncer -c "SHOW CONFIG;" | grep -E "pool_mode|default_pool_size|max_client_conn"
 default_pool_size         | 40         | 20         | yes
 max_client_conn           | 5000       | 100        | yes
 pool_mode                 | transaction| session    | yes

$ pgbench -h pgb -p 6432 -c 1500 -j 32 -T 60 -S -n shop | grep -E "latency|tps"
latency average = 21.441 ms
tps = 69958.204118 (without initial connection time)
# direct to PostgreSQL with 1500 connections: tps = 31220.877, latency average = 48.04 ms`,
      dbaNotes: {
        productionTip:
          'Run PgBouncer close to the application (sidecar/node-local) or as a small HA pair behind a VIP, with default_pool_size per (db,user) sized to cores × 2–4 summed across all PgBouncer instances.',
        pitfallWarning:
          'In transaction mode, plain SET search_path or SET statement_timeout leaks to the next client on that server connection. Use SET LOCAL, role-level settings (ALTER ROLE … SET), or server_reset_query only in session mode.',
        keyParameters: [
          { name: 'pool_mode', defaultVal: 'session', recommendedVal: 'transaction', description: 'When a server connection is returned to the pool.' },
          { name: 'default_pool_size', defaultVal: '20', recommendedVal: 'cores×2–4 / instances', description: 'Server connections per database/user pair.' },
          { name: 'max_client_conn', defaultVal: '100', recommendedVal: '2000–10000', description: 'Client connections PgBouncer accepts (watch ulimit -n).' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Prepared Statements & max_prepared_statements in Transaction Mode',
      summary:
        'Drivers use protocol-level prepared statements (Parse/Bind/Execute) for performance and safety. In transaction mode, a client’s next transaction may run on a different server connection that never saw its Parse. Since PgBouncer 1.21, max_prepared_statements makes PgBouncer track each client’s prepared statements and transparently prepare them on whichever server connection is assigned.',
      diagram: diagram({
        nodes: pickNodes(N, { cl: 'active', pgb: 'active', ps: 'active', srvA: 'healthy', srvB: 'active' }),
        edges: [
          edge('cl', 'pgb', { label: 'Parse S_1 · Bind · Execute', tone: 'cyan', animated: true }),
          edge('pgb', 'ps', { label: 'track S_1', tone: 'violet' }),
          edge('pgb', 'srvA', { label: 'Execute', tone: 'emerald' }),
          edge('pgb', 'srvB', { label: 'Parse + Execute', tone: 'amber', animated: true }),
        ],
        packets: [
          packet('Query', 'cl', 'pgb', 'Bind S_1', { duration: 1.2 }),
          packet('Query', 'pgb', 'srvB', 'inject Parse', { delay: 0.6, duration: 1.3 }),
          packet('Row', 'srvA', 'pgb', 'rows', { delay: 1.1, duration: 1.3 }),
        ],
        callouts: [callout(20, 340, 'No more "prepared statement S_1 does not exist" errors.', 'success', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Enable and verify prepared statement support',
        code: `# pgbouncer.ini
#   max_prepared_statements = 200

sudo systemctl reload pgbouncer
psql -p 6432 -U pgbouncer pgbouncer -c "SHOW STATS;" | cut -c1-120

# JDBC: prepareThreshold=5 works; psycopg 3: prepare_threshold=5`,
      },
      terminalOutput: `$ psql -p 6432 -U pgbouncer pgbouncer -c "SHOW STATS;" | cut -c1-120
 database  | total_xact_count | total_query_count | total_server_assignment_count | total_client_parse_count | total_server_parse_count | total_bind_count
-----------+------------------+-------------------+-------------------------------+--------------------------+--------------------------+------------------
 shop      |        812201147 |        1912044312 |                     812201147 |                  9120412 |                   412207 |       1912044312
 pgbouncer |               12 |                12 |                             0 |                        0 |                        0 |                0
(2 rows)
# server_parse / client_parse = 4.5%: almost every Parse is served from the cache`,
      dbaNotes: {
        productionTip:
          'Set max_prepared_statements to cover the distinct statements a client uses (100–500 typical). Watch total_server_parse_count vs total_client_parse_count — a high ratio means the cache is too small or statements are not reused.',
        pitfallWarning:
          'SQL-level PREPARE/EXECUTE (not protocol-level) is still not tracked in transaction mode. Also plan_cache_mode behaviour differs per server connection, so prepared plans warm up separately on each backend.',
        keyParameters: [
          { name: 'max_prepared_statements', defaultVal: '200 (1.22+)', recommendedVal: '200–500', description: 'Per-client tracked prepared statements; 0 disables tracking.' },
          { name: 'server_reset_query', defaultVal: 'DISCARD ALL', recommendedVal: 'unused in transaction mode', description: 'Only applied in session mode.' },
          { name: 'plan_cache_mode (PG)', defaultVal: 'auto', recommendedVal: 'auto', description: 'Server-side generic vs custom plan selection.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'Zero-Downtime PAUSE / RESUME / RELOAD During Maintenance',
      summary:
        'PgBouncer can hide short database interruptions from applications. PAUSE lets running transactions finish, then holds new queries in the client queue; you restart PostgreSQL, apply a minor update or complete a switchover, update the [databases] target and RELOAD, then RESUME — queued clients continue with only added latency instead of connection errors.',
      diagram: diagram({
        nodes: pickNodes(N, { admin: 'active', cl: 'locked', pgb: { state: 'locked', sublabel: 'PAUSED · queue 812' }, pool: { state: 'idle', cells: cells('empty', 10) }, maint: 'active' }),
        edges: [
          edge('admin', 'pgb', { label: 'PAUSE shop', tone: 'amber' }),
          edge('cl', 'pgb', { label: 'queued', tone: 'amber', animated: true }),
          edge('pgb', 'pool', { label: 'drained', tone: 'neutral', dashed: true }),
          edge('maint', 'pool', { label: 'restart', tone: 'violet', dashed: true }),
        ],
        packets: [
          packet('Lock', 'admin', 'pgb', 'PAUSE', { duration: 1.2 }),
          packet('Query', 'cl', 'pgb', 'hold', { delay: 0.5, duration: 1.2 }),
          packet('Heartbeat', 'maint', 'pool', 'restart', { delay: 1, duration: 1.4 }),
        ],
        callouts: [callout(20, 330, 'Apps see a 6-second pause, not 812 connection errors.', 'success', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Maintenance window without application errors',
        code: `psql -p 6432 -U pgbouncer pgbouncer -c "PAUSE shop;"
sudo systemctl restart postgresql-19          # minor update 19.1 → 19.2
pg_isready -h 10.4.0.10 -p 5432
psql -p 6432 -U pgbouncer pgbouncer -c "RELOAD;"
psql -p 6432 -U pgbouncer pgbouncer -c "RESUME shop;"`,
      },
      terminalOutput: `$ psql -p 6432 -U pgbouncer pgbouncer -c "PAUSE shop;"
PAUSE
$ sudo systemctl restart postgresql-19
$ pg_isready -h 10.4.0.10 -p 5432
10.4.0.10:5432 - accepting connections
$ psql -p 6432 -U pgbouncer pgbouncer -c "RELOAD;"
RELOAD
$ psql -p 6432 -U pgbouncer pgbouncer -c "RESUME shop;"
RESUME

-- pgbouncer.log
2026-12-16 18:02:11.004 UTC [812] LOG S-0x55d1: shop/app@10.4.0.10:5432 closing because: pause mode (age=812s)
2026-12-16 18:02:17.122 UTC [812] LOG C-0x55e2: shop/app@10.2.8.4:51220 resumed after 6.1s wait`,
      dbaNotes: {
        productionTip:
          'Keep pause windows shorter than query_wait_timeout and the application’s own timeouts. Combine with Patroni switchover for zero-error minor upgrades: PAUSE → switchover → RELOAD (new target) → RESUME.',
        pitfallWarning:
          'PAUSE waits for in-flight transactions; one long transaction blocks the pause indefinitely. Use SUSPEND only for PgBouncer binary upgrades, and KILL db for emergency failover where you cannot wait.',
        keyParameters: [
          { name: 'query_wait_timeout', defaultVal: '120s', recommendedVal: '15–60s', description: 'Max time a client waits in queue for a server connection.' },
          { name: 'server_check_query', defaultVal: 'select 1 (empty in 1.23+)', recommendedVal: 'default', description: 'Health check when reusing idle server connections.' },
          { name: 'so_reuseport', defaultVal: '0', recommendedVal: '1 for multi-process HA', description: 'Run several PgBouncer processes on one port for rolling restarts.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'Pgpool-II Read/Write Query Splitting & In-Memory Query Cache',
      summary:
        'Pgpool-II sits between clients and a primary/standby cluster and parses each statement: writes, DDL and anything in an explicit write transaction go to the primary; plain SELECTs are load-balanced across standbys by weight. It can also cache SELECT results in shared memory or memcached and invalidate them when the referenced tables change, and it monitors replication delay to avoid stale replicas.',
      diagram: diagram({
        nodes: pickNodes(N, { cl: 'active', ppool: 'active', prim: 'primary', rep1: 'standby', rep2: 'standby', qc: 'healthy' }),
        edges: [
          edge('cl', 'ppool', { tone: 'cyan', animated: true }),
          edge('ppool', 'prim', { label: 'INSERT/UPDATE', tone: 'amber', animated: true }),
          edge('ppool', 'rep1', { label: 'SELECT', tone: 'emerald', animated: true }),
          edge('ppool', 'rep2', { label: 'SELECT', tone: 'emerald', animated: true }),
          edge('ppool', 'qc', { label: 'cache hit', tone: 'violet', dashed: true }),
        ],
        packets: [
          packet('Query', 'ppool', 'prim', 'UPDATE', { duration: 1.3 }),
          packet('Query', 'ppool', 'rep1', 'SELECT', { delay: 0.4, duration: 1.3 }),
          packet('Query', 'ppool', 'rep2', 'SELECT', { delay: 0.8, duration: 1.3 }),
          packet('Row', 'qc', 'ppool', 'cached', { delay: 1.2, duration: 1.1 }),
        ],
        callouts: [callout(20, 330, 'delay_threshold stops routing reads to replicas lagging > 10 MB.', 'info', 220)],
      }),
      cliCommand: {
        language: 'conf',
        label: 'pgpool.conf — routing and cache',
        code: `backend_clustering_mode = 'streaming_replication'
backend_hostname0 = 'pg19-a'   backend_weight0 = 0
backend_hostname1 = 'pg19-b'   backend_weight1 = 1
backend_hostname2 = 'pg19-c'   backend_weight2 = 1
load_balance_mode = on
disable_load_balance_on_write = 'transaction'
delay_threshold_by_time = 1000      # ms of replay lag
memory_cache_enabled = on
memqcache_method = 'shmem'
memqcache_expire = 60`,
      },
      terminalOutput: `$ psql -h pgpool -p 9999 -U pgpool -c "SHOW pool_nodes;"
 node_id | hostname | port | status | pg_status | lb_weight |  role   | pg_role | select_cnt | load_balance_node | replication_delay
---------+----------+------+--------+-----------+-----------+---------+---------+------------+-------------------+-------------------
 0       | pg19-a   | 5432 | up     | up        | 0.000000  | primary | primary | 0          | false             | 0
 1       | pg19-b   | 5432 | up     | up        | 0.500000  | standby | standby | 4120887    | true              | 0
 2       | pg19-c   | 5432 | up     | up        | 0.500000  | standby | standby | 4098112    | false             | 0
(3 rows)

$ psql -h pgpool -p 9999 -U pgpool -c "SHOW pool_cache;" | head -4
 num_cache_hits | num_selects | cache_hit_ratio | num_hash_entries | used_hash_entries | num_cache_entries
----------------+-------------+-----------------+------------------+-------------------+-------------------
       21220441 |     8219003 |            0.72 |          1048576 |            188211 |            188211`,
      dbaNotes: {
        productionTip:
          'Use Pgpool-II when you need transparent read scaling for an app that cannot split connections itself. If the application can route reads (or use PG 19 WAIT FOR LSN for consistency), PgBouncer per node is simpler and faster.',
        pitfallWarning:
          'SQL parsing heuristics can misroute: functions with side effects called in SELECT, or reads immediately after writes outside a transaction, may hit a stale replica. Use /*NO LOAD BALANCE*/ comments or write_function_list for such cases.',
        keyParameters: [
          { name: 'load_balance_mode', defaultVal: 'on', recommendedVal: 'on', description: 'Distribute SELECTs to standbys by weight.' },
          { name: 'delay_threshold_by_time', defaultVal: '0', recommendedVal: '500–2000 ms', description: 'Skip standbys whose replay lag exceeds this.' },
          { name: 'memqcache_expire', defaultVal: '0', recommendedVal: '30–300s', description: 'Lifetime of cached query results.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'Monitoring PgBouncer SHOW POOLS, SHOW STATS and cl_waiting Queues',
      summary:
        'The pooler is a queue, so measure it like one. SHOW POOLS shows per-pool client states (cl_active, cl_waiting) and server states (sv_active, sv_idle, sv_used) plus maxwait. SHOW STATS gives average transaction time and average wait time. Sustained cl_waiting > 0 with high avg_wait_time means the pool is undersized or transactions are too long — fix the latter before enlarging the pool.',
      diagram: diagram({
        nodes: pickNodes(N, { cl: { state: 'locked', sublabel: 'cl_waiting 112' }, pgb: 'active', pool: { state: 'dirty', cells: cells('pinned', 10) }, mon: 'dirty', stats: 'active', prom: 'healthy' }),
        edges: [
          edge('cl', 'pgb', { label: 'queue', tone: 'rose', animated: true }),
          edge('pgb', 'pool', { label: 'all busy', tone: 'amber' }),
          edge('pgb', 'mon', { tone: 'cyan', dashed: true }),
          edge('pgb', 'stats', { tone: 'cyan', dashed: true }),
          edge('stats', 'prom', { tone: 'violet', animated: true }),
          edge('mon', 'prom', { tone: 'violet', animated: true }),
        ],
        packets: [
          packet('Metric', 'pgb', 'mon', 'maxwait 3s', { duration: 1.4 }),
          packet('Metric', 'stats', 'prom', 'avg_wait', { delay: 0.7, duration: 1.4 }),
        ],
        callouts: [callout(20, 330, 'Alert: cl_waiting > 0 for 1 min OR maxwait > 1 s.', 'warn', 210)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Read the pooler’s queue (admin console)',
        code: `-- psql -p 6432 -U pgbouncer pgbouncer
SHOW POOLS;
SHOW STATS_AVERAGES;
SHOW CLIENTS;`,
      },
      terminalOutput: `pgbouncer=# SHOW POOLS;
 database | user | cl_active | cl_waiting | cl_active_cancel_req | sv_active | sv_idle | sv_used | sv_tested | sv_login | maxwait | maxwait_us | pool_mode
----------+------+-----------+------------+----------------------+-----------+---------+---------+-----------+----------+---------+------------+-------------
 shop     | app  |      1388 |        112 |                    0 |        40 |       0 |       0 |         0 |        0 |       3 |     104112 | transaction
(1 row)

pgbouncer=# SHOW STATS_AVERAGES;
 database | xact_count | query_count | server_assignment_count | bytes_received | bytes_sent | xact_time | query_time | wait_time
----------+------------+-------------+-------------------------+----------------+------------+-----------+------------+-----------
 shop     |       1811 |        4120 |                    1811 |         812044 |    4120887 |     22112 |       8120 |    188201
(1 row)
-- xact_time 22 ms but wait_time 188 ms: clients wait 8× longer than they work → find long transactions first`,
      dbaNotes: {
        productionTip:
          'Correlate pooler wait_time with PostgreSQL pg_stat_activity: idle in transaction sessions holding server connections are the usual culprit. Only then raise default_pool_size, keeping the database-side active backend count bounded.',
        pitfallWarning:
          'A bigger pool can make things worse if the database is CPU- or lock-bound: more concurrent transactions, same throughput, higher latency. Use reserve_pool_size for bursts instead of permanently larger pools.',
        keyParameters: [
          { name: 'reserve_pool_size', defaultVal: '0', recommendedVal: '5–10', description: 'Extra server connections allowed when clients wait longer than reserve_pool_timeout.' },
          { name: 'stats_period', defaultVal: '60', recommendedVal: '15–60', description: 'Averaging window for SHOW STATS_AVERAGES.' },
          { name: 'log_pooler_errors', defaultVal: '1', recommendedVal: '1', description: 'Log errors sent to clients by PgBouncer itself.' },
        ],
      },
    },
  ],
};
