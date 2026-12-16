import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  pg: { label: 'PG 19', sublabel: 'pg_stat_* views', x: 120, y: 200, w: 150, h: 60, tooltip: 'Cumulative statistics views: pg_stat_database, pg_stat_user_tables, pg_stat_replication, pg_stat_io, pg_stat_wal, pg_stat_lock (PG 19)…' },
  exp: { label: 'postgres_exporter', sublabel: ':9187/metrics', x: 360, y: 200, w: 180, tooltip: 'Connects as a pg_monitor role, runs collector queries and exposes Prometheus text-format metrics.' },
  prom: { label: 'Prometheus', sublabel: 'TSDB · scrape 15s', x: 620, y: 200, w: 170, h: 66, kind: 'storage', tooltip: 'Pulls /metrics every scrape_interval, stores time series, evaluates alert rules.', cells: cells('live', 8, 'empty', 2) },
  am: { label: 'Alertmanager', sublabel: 'PagerDuty / Slack', x: 620, y: 370, w: 170, kind: 'external', tooltip: 'Routes and deduplicates alerts fired by Prometheus rules.' },
  graf: { label: 'Grafana', sublabel: 'Golden Signals board', x: 400, y: 70, w: 180, kind: 'external', tooltip: 'Dashboards over Prometheus data.' },
  p1: { label: 'cache hit ratio', sublabel: '99.4 %', x: 140, y: 200, w: 160, kind: 'config', tooltip: 'blks_hit / (blks_hit + blks_read). Sudden drops mean the working set outgrew memory or a new scan-heavy query.' },
  p2: { label: 'TPS / commits', sublabel: '9.4k tps', x: 330, y: 200, w: 150, kind: 'config', tooltip: 'rate(xact_commit + xact_rollback). Watch rollback ratio too.' },
  p3: { label: 'replication lag', sublabel: 'replay 120 ms', x: 500, y: 200, w: 150, kind: 'config', tooltip: 'From pg_stat_replication replay_lag on the primary or now() - pg_last_xact_replay_timestamp() on standbys.' },
  p4: { label: 'bloat / dead tuples', sublabel: 'orders 18%', x: 670, y: 200, w: 160, kind: 'config', tooltip: 'n_dead_tup / n_live_tup per table and last autovacuum time — leading indicator of vacuum falling behind.' },
  p5: { label: 'saturation', sublabel: 'conns · locks · IO waits', x: 400, y: 360, w: 230, kind: 'config', tooltip: 'Active connections vs. limit, lock waits (pg_stat_lock), wait events, AIO queue depth.' },
  pmm: { label: 'PMM Server', sublabel: 'QAN · VictoriaMetrics', x: 620, y: 200, w: 180, h: 60, tooltip: 'Percona Monitoring and Management server: metrics + Query Analytics with ClickHouse storage.' },
  agent: { label: 'pmm-agent', sublabel: 'pg_stat_monitor', x: 360, y: 200, w: 170, tooltip: 'Agent on the DB host collecting metrics and query statistics from pg_stat_monitor or pg_stat_statements.' },
  q1: { label: 'SELECT … id = 42', sublabel: 'raw query', x: 120, y: 90, w: 170, kind: 'client', tooltip: 'Individual executions with different literals.' },
  q2: { label: 'SELECT … id = 97', sublabel: 'raw query', x: 120, y: 200, w: 170, kind: 'client', tooltip: 'Same shape, different constant.' },
  q3: { label: 'SELECT … id = $1', sublabel: 'fingerprint 0x7712…', x: 120, y: 320, w: 190, kind: 'config', tooltip: 'Normalized query (constants replaced) — the unit QAN aggregates latency, calls, rows and plans on.' },
  qan: { label: 'QAN top queries', sublabel: 'load · p99 · plans', x: 620, y: 360, w: 180, kind: 'external', tooltip: 'Query Analytics ranks fingerprints by total time (load) and shows histograms and example plans.' },
  src: { label: 'PG 19 primary', sublabel: 'effective_wal_level logical', x: 120, y: 200, w: 180, h: 60, tooltip: 'Source database; with PG 19 logical decoding switches on automatically when the Debezium slot is created.' },
  slot: { label: 'slot debezium', sublabel: 'pgoutput · publication dbz', x: 330, y: 200, w: 190, h: 62, kind: 'memory', tooltip: 'Logical replication slot retaining WAL until Debezium confirms offsets.', cells: cells('new', 6, 'empty', 4) },
  dbz: { label: 'Debezium connector', sublabel: 'Kafka Connect', x: 550, y: 200, w: 170, tooltip: 'Reads change events, converts to JSON/Avro envelopes (before/after/op/ts_ms/lsn) and commits source offsets.' },
  kafka: { label: 'Kafka topic', sublabel: 'shop.public.orders', x: 550, y: 360, w: 180, h: 62, kind: 'storage', tooltip: 'Partitioned log consumed by downstream services, search indexers, warehouses.', cells: cells('live', 9, 'empty', 1) },
  sink: { label: 'consumers', sublabel: 'search · DWH · cache', x: 300, y: 360, w: 170, kind: 'external', tooltip: 'Downstream systems kept in sync without dual writes.' },
  hb: { label: 'heartbeat table', sublabel: 'heartbeat.interval.ms', x: 330, y: 70, w: 180, kind: 'config', tooltip: 'Periodic writes so the slot advances even when captured tables are idle — prevents WAL buildup.' },
  emb: { label: 'query embedding', sublabel: 'vector(1536)', x: 110, y: 80, w: 160, kind: 'client', tooltip: 'Embedding of the user question produced by an embedding model.' },
  hnsw: { label: 'HNSW index', sublabel: 'm=16 · ef_construction=64', x: 400, y: 150, w: 220, h: 70, kind: 'memory', tooltip: 'Hierarchical Navigable Small World graph: greedy search from sparse upper layers down to the dense base layer. High recall, fast queries, slower builds, more memory.', cells: cells('hot', 2, 'live', 5, 'clean', 5) },
  ivf: { label: 'IVFFlat index', sublabel: 'lists=1000 · probes=10', x: 400, y: 320, w: 220, h: 70, kind: 'memory', tooltip: 'Inverted file: vectors clustered into lists around k-means centroids; queries scan only the nearest `probes` lists. Fast build, recall depends on probes and data drift.', cells: cells('pinned', 3, 'clean', 9) },
  topk: { label: 'top-k neighbours', sublabel: 'ORDER BY <=> LIMIT 5', x: 680, y: 230, w: 180, kind: 'config', tooltip: 'Approximate nearest neighbours by cosine distance (<=>), L2 (<->) or inner product (<#>).' },
  alert: { label: 'alert: p99 latency ↑', sublabel: 'shop API 1.8 s', x: 120, y: 70, w: 190, kind: 'external', tooltip: 'Symptom-based alert that starts the triage.' },
  we: { label: 'wait events', sublabel: 'Lock:transactionid 71%', x: 120, y: 220, w: 190, kind: 'memory', tooltip: 'Sampling pg_stat_activity wait_event_type/wait_event shows where sessions spend time: CPU (null), IO, Lock, LWLock, Client.', cells: cells('hot', 7, 'clean', 3) },
  blk: { label: 'blocking tree', sublabel: 'root pid 81220', x: 400, y: 220, w: 180, tooltip: 'pg_blocking_pids() builds the tree of who blocks whom; the root is the actionable session.' },
  root: { label: 'root cause', sublabel: 'idle in transaction 14 min', x: 660, y: 220, w: 200, kind: 'client', tooltip: 'A batch job opened a transaction, updated hot rows and stalled on an external call.' },
  fix: { label: 'remediate', sublabel: 'terminate + timeout', x: 660, y: 380, w: 180, kind: 'config', tooltip: 'Immediate: pg_terminate_backend(root). Durable: idle_in_transaction_session_timeout, code fix, alert on long transactions.' },
  pss: { label: 'pg_stat_statements', sublabel: 'calls · mean_exec_time', x: 400, y: 380, w: 200, kind: 'config', tooltip: 'Confirms which statements regressed and whether time is lock wait or execution.' },
};

export const mod12: DbaModule = {
  id: 'mod12',
  slug: 'observability-cdc-pgvector',
  part: 'ecosystem',
  number: 12,
  title: 'Observability, CDC & Core Extensions (Prometheus/Grafana, PMM, Debezium, pgvector)',
  subtitle: 'Metrics pipelines and golden signals, query analytics, change data capture to Kafka, vector search internals, and a wait-event-driven incident playbook.',
  docsReference: 'postgres_exporter · Grafana · PMM 3 · Debezium 3 · pgvector 0.8',
  pg19Highlights: ['pg_stat_lock & pg_stat_io feed dashboards', 'CDC without restart via effective_wal_level'],
  steps: [
    {
      stepNumber: 1,
      title: 'postgres_exporter Scraping pg_stat_* Views into a Prometheus Time-Series DB',
      summary:
        'postgres_exporter connects with a least-privilege pg_monitor role, queries the cumulative statistics views on every scrape and exposes them as Prometheus metrics (counters like pg_stat_database_xact_commit, gauges like pg_replication_lag_seconds). Prometheus stores the series, computes rates, and evaluates alert rules that Alertmanager routes to on-call.',
      diagram: diagram({
        nodes: pickNodes(N, { pg: 'primary', exp: 'active', prom: 'healthy', am: 'idle', graf: 'healthy' }),
        edges: [
          edge('exp', 'pg', { label: 'SELECT pg_stat_*', tone: 'cyan', animated: true }),
          edge('prom', 'exp', { label: 'GET /metrics', tone: 'violet', animated: true }),
          edge('prom', 'am', { label: 'alerts', tone: 'rose', dashed: true }),
          edge('graf', 'prom', { label: 'PromQL', tone: 'emerald', dashed: true }),
        ],
        packets: [
          packet('Metric', 'pg', 'exp', 'rows', { duration: 1.2 }),
          packet('Metric', 'exp', 'prom', 'samples', { delay: 0.6, duration: 1.3 }),
          packet('Metric', 'prom', 'graf', 'series', { delay: 1.1, duration: 1.3 }),
        ],
        callouts: [callout(20, 350, 'Never monitor as superuser: GRANT pg_monitor TO exporter.', 'warn', 230)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Least-privilege exporter and a first scrape',
        code: `psql -c "CREATE ROLE exporter LOGIN PASSWORD 'from-vault' CONNECTION LIMIT 3;" \\
     -c "GRANT pg_monitor TO exporter;"

export DATA_SOURCE_NAME="postgresql://exporter@localhost:5432/postgres?sslmode=require"
postgres_exporter --collector.stat_statements --collector.stat_wal_receiver &

curl -s localhost:9187/metrics | grep -E "^pg_up|^pg_stat_database_xact_commit\\{datname=\\"shop\\"" `,
      },
      terminalOutput: `CREATE ROLE
GRANT ROLE
ts=2026-12-16T21:30:01.112Z caller=main.go:144 level=info msg="Listening on" address=[::]:9187
ts=2026-12-16T21:30:01.114Z caller=collector.go:212 level=info msg="collector succeeded" name=stat_statements

$ curl -s localhost:9187/metrics | grep -E "^pg_up|^pg_stat_database_xact_commit\\{datname=\\"shop\\""
pg_up 1
pg_stat_database_xact_commit{datid="16384",datname="shop",server="localhost:5432"} 8.812204117e+09

$ promtool query instant http://prom:9090 'rate(pg_stat_database_xact_commit{datname="shop"}[5m])'
{datid="16384", datname="shop", instance="pg19-a:9187"} => 9381.2 @[1765920601]`,
      dbaNotes: {
        productionTip:
          'Scrape every 15–30 s; add custom queries for PG 19 views (pg_stat_lock, pg_stat_io, pg_aios counts) via the exporter’s queries file so dashboards cover lock and AIO pressure.',
        pitfallWarning:
          'Per-table and per-query collectors on databases with 50k tables or 5k distinct statements can create massive cardinality and slow scrapes. Filter by schema/top-N.',
        keyParameters: [
          { name: 'pg_monitor role', defaultVal: 'n/a', recommendedVal: 'grant to exporter', description: 'Predefined role with read access to all statistics views.' },
          { name: 'track_io_timing', defaultVal: 'off', recommendedVal: 'on', description: 'Needed for I/O time metrics.' },
          { name: 'scrape_interval', defaultVal: '1m', recommendedVal: '15–30s', description: 'Prometheus collection frequency.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'Grafana Golden Signals Dashboard (Cache Hit Ratio, Transaction Rate, Replication Lag, Bloat)',
      summary:
        'A useful PostgreSQL dashboard answers "is it healthy?" in five seconds: throughput (TPS, rollback ratio), latency (pg_stat_statements mean/p99 where available), errors (deadlocks, conflicts, checksum failures), saturation (connections, lock waits, I/O waits, AIO queue) and leading indicators (cache hit ratio, replication lag, dead tuples, transaction ID age, WAL rate).',
      diagram: diagram({
        nodes: pickNodes(N, { graf: 'active', p1: 'healthy', p2: 'healthy', p3: 'dirty', p4: 'dirty', p5: 'active' }),
        edges: [
          edge('graf', 'p1', { tone: 'emerald' }),
          edge('graf', 'p2', { tone: 'emerald' }),
          edge('graf', 'p3', { tone: 'amber' }),
          edge('graf', 'p4', { tone: 'amber' }),
          edge('graf', 'p5', { tone: 'cyan', dashed: true }),
        ],
        packets: [
          packet('Metric', 'graf', 'p3', 'lag', { duration: 1.3 }),
          packet('Metric', 'graf', 'p4', 'dead tup', { delay: 0.5, duration: 1.3 }),
          packet('Metric', 'graf', 'p1', 'hit %', { delay: 1, duration: 1.3 }),
        ],
        callouts: [callout(20, 380, 'Also graph age(datfrozenxid): wraparound is the outage nobody sees coming.', 'warn', 280)],
      }),
      cliCommand: {
        language: 'yaml',
        label: 'Prometheus alert rules (golden signals)',
        code: `groups:
  - name: postgres-golden-signals
    rules:
      - alert: PgCacheHitRatioLow
        expr: |
          sum by (datname) (rate(pg_stat_database_blks_hit[10m]))
          / sum by (datname) (rate(pg_stat_database_blks_hit[10m]) + rate(pg_stat_database_blks_read[10m])) < 0.98
        for: 15m
      - alert: PgReplicationLagHigh
        expr: pg_replication_lag_seconds > 30
        for: 2m
      - alert: PgXidWraparoundRisk
        expr: pg_database_age_datfrozenxid > 1.2e9
        for: 10m
      - alert: PgDeadTuplesHigh
        expr: pg_stat_user_tables_n_dead_tup / (pg_stat_user_tables_n_live_tup + 1) > 0.2
        for: 30m`,
      },
      terminalOutput: `$ promtool check rules /etc/prometheus/rules/postgres.yml
Checking /etc/prometheus/rules/postgres.yml
  SUCCESS: 4 rules found

$ curl -s http://prom:9090/api/v1/alerts | jq -r '.data.alerts[] | "\\(.labels.alertname) \\(.state) \\(.labels.relname // .labels.datname)"'
PgDeadTuplesHigh firing orders
PgReplicationLagHigh pending pg19-c`,
      dbaNotes: {
        productionTip:
          'Alert on symptoms (latency, errors, lag) and on hard limits (XID age, disk, connections); keep everything else as dashboard context. Version-control dashboards and rules alongside your Patroni/pgBackRest config.',
        pitfallWarning:
          'Cache hit ratio averaged over a day hides incidents and is meaningless on analytics replicas. Use rates over short windows and per-database panels.',
        keyParameters: [
          { name: 'autovacuum_freeze_max_age', defaultVal: '200000000', recommendedVal: 'default', description: 'XID age forcing anti-wraparound vacuum — alert well before 2 billion.' },
          { name: 'track_activity_query_size', defaultVal: '1024', recommendedVal: '4096', description: 'Longer query text in pg_stat_activity for dashboards.' },
          { name: 'Grafana refresh', defaultVal: 'off', recommendedVal: '30s', description: 'Dashboard auto-refresh interval.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Percona Monitoring & Management (PMM) Query Analytics (QAN) Fingerprinting',
      summary:
        'PMM pairs metrics with Query Analytics. pmm-agent reads pg_stat_monitor (or pg_stat_statements), which normalizes each statement into a fingerprint by replacing constants with placeholders. QAN aggregates calls, total and percentile latency, rows, buffer I/O and plans per fingerprint and time bucket, so the "top load" query and its regressions are visible immediately.',
      diagram: diagram({
        nodes: pickNodes(N, { q1: 'active', q2: 'active', q3: 'healthy', agent: 'active', pmm: 'healthy', qan: 'active' }),
        edges: [
          edge('q1', 'q3', { label: 'normalize', tone: 'cyan' }),
          edge('q2', 'q3', { label: 'normalize', tone: 'cyan' }),
          edge('q3', 'agent', { tone: 'violet', animated: true }),
          edge('agent', 'pmm', { label: 'gRPC', tone: 'emerald', animated: true }),
          edge('pmm', 'qan', { tone: 'emerald' }),
        ],
        packets: [
          packet('Query', 'q1', 'q3', 'id=42', { duration: 1.2 }),
          packet('Metric', 'agent', 'pmm', 'buckets', { delay: 0.6, duration: 1.3 }),
          packet('Metric', 'pmm', 'qan', 'p99', { delay: 1.1, duration: 1.3 }),
        ],
        callouts: [callout(330, 400, 'One fingerprint = 38% of DB load.', 'info', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Register PostgreSQL with PMM and inspect fingerprints',
        code: `pmm-admin add postgresql --username=pmm --password="$PMM_PG_PASS" \\
  --query-source=pgstatmonitor --service-name=pg19-a --host=127.0.0.1 --port=5432

psql -c "SELECT queryid, left(query, 50) AS fingerprint, calls,
         round(total_exec_time) AS total_ms, round(mean_exec_time, 2) AS mean_ms
  FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 3;"`,
      },
      terminalOutput: `PostgreSQL Service added.
Service ID  : /service_id/6e1b…
Service name: pg19-a
Table statistics collection enabled (the limit is 1000, the actual table count is 412).

       queryid        |                    fingerprint                     |   calls   | total_ms  | mean_ms
----------------------+----------------------------------------------------+-----------+-----------+---------
  7712290112384401977 | SELECT o.id, c.name FROM orders o JOIN customers c |  88120412 | 412204118 |    4.68
 -2201338810412204411 | UPDATE inventory SET qty = qty - $1 WHERE sku = $2 | 120441022 | 198812044 |    1.65
  4401220887120412203 | SELECT * FROM events WHERE ts >= $1 AND device_id  |   1204412 |  88120412 |   73.16
(3 rows)`,
      dbaNotes: {
        productionTip:
          'Set pg_stat_statements.max high enough (10000+) that fingerprints are not evicted, and use queryid as the join key across QAN, pg_stat_statements, auto_explain logs and pg_plan_advice stashes (Module 4).',
        pitfallWarning:
          'Queries built with literal IN lists of varying length or dynamic identifiers explode into thousands of fingerprints. PG 18+ squashes constant lists in IN clauses, but dynamic SQL still needs application fixes.',
        keyParameters: [
          { name: 'shared_preload_libraries', defaultVal: "''", recommendedVal: "'pg_stat_statements,pg_stat_monitor'", description: 'Load query statistics extensions (restart).' },
          { name: 'pg_stat_statements.max', defaultVal: '5000', recommendedVal: '10000', description: 'Distinct statements tracked.' },
          { name: 'pg_stat_monitor.pgsm_bucket_time', defaultVal: '60', recommendedVal: '60', description: 'Seconds per QAN aggregation bucket.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'Debezium Change Data Capture (CDC) Streaming Logical Replication Slots to Kafka',
      summary:
        'Debezium’s PostgreSQL connector creates a logical replication slot and a publication, takes an initial consistent snapshot, then streams every committed INSERT/UPDATE/DELETE from WAL as events (before/after images, op, LSN, commit timestamp) into Kafka topics per table. Offsets are committed back so the slot can release WAL. With PG 19, enabling this on a wal_level = replica primary needs no restart.',
      diagram: diagram({
        nodes: pickNodes(N, { src: 'primary', slot: 'active', dbz: 'active', kafka: 'healthy', sink: 'active', hb: 'idle' }),
        edges: [
          edge('src', 'slot', { label: 'decode WAL', tone: 'amber', animated: true }),
          edge('slot', 'dbz', { label: 'pgoutput', tone: 'emerald', animated: true }),
          edge('dbz', 'kafka', { label: 'events', tone: 'emerald', animated: true }),
          edge('kafka', 'sink', { tone: 'cyan', animated: true }),
          edge('dbz', 'slot', { label: 'confirm LSN', tone: 'violet', dashed: true }),
          edge('hb', 'src', { tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('WAL', 'src', 'slot', 'UPDATE', { duration: 1.2 }),
          packet('Row', 'dbz', 'kafka', 'op=u', { delay: 0.6, duration: 1.3 }),
          packet('LSN', 'dbz', 'slot', 'flush 1A/72', { delay: 1.2, duration: 1.3 }),
        ],
        callouts: [callout(560, 40, 'Monitor slot lag: a stopped connector retains WAL forever.', 'warn', 220)],
      }),
      cliCommand: {
        language: 'yaml',
        label: 'Debezium PostgreSQL connector (Kafka Connect)',
        code: `name: shop-cdc
config:
  connector.class: io.debezium.connector.postgresql.PostgresConnector
  database.hostname: pg19-a
  database.dbname: shop
  database.user: debezium
  plugin.name: pgoutput
  slot.name: debezium
  publication.name: dbz
  publication.autocreate.mode: filtered
  table.include.list: public.orders,public.order_items
  topic.prefix: shop
  heartbeat.interval.ms: 10000
  snapshot.mode: initial`,
      },
      terminalOutput: `$ curl -s localhost:8083/connectors/shop-cdc/status | jq -c '{c: .connector.state, t: [.tasks[].state]}'
{"c":"RUNNING","t":["RUNNING"]}

$ kcat -b kafka:9092 -t shop.public.orders -C -c 1 -e | jq -c '{op: .payload.op, before: .payload.before.status, after: .payload.after.status, lsn: .payload.source.lsn}'
{"op":"u","before":"pending","after":"shipped","lsn":112207446520}

$ psql -c "SELECT slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)) AS lag FROM pg_replication_slots WHERE slot_type = 'logical';"
 slot_name | active |  lag
-----------+--------+--------
 debezium  | t      | 412 kB
(1 row)`,
      dbaNotes: {
        productionTip:
          'Use a dedicated replication role with only REPLICATION and SELECT on captured tables, set REPLICA IDENTITY FULL only where before-images of all columns are required, and keep failover slots (PG 17+ failover = true with synchronized standbys) so CDC survives Patroni failovers.',
        pitfallWarning:
          'If the connector stops, the slot pins WAL until disk fills. Combine max_slot_wal_keep_size with alerts on slot lag; recovering an invalidated slot means a fresh snapshot.',
        keyParameters: [
          { name: 'max_slot_wal_keep_size', defaultVal: '-1', recommendedVal: 'bounded', description: 'Protects the primary from runaway CDC retention.' },
          { name: 'heartbeat.interval.ms', defaultVal: '0', recommendedVal: '10000', description: 'Advance the slot on idle captured tables.' },
          { name: 'sync_replication_slots', defaultVal: 'off', recommendedVal: 'on (standbys)', description: 'PG 17+: synchronize failover-enabled logical slots to standbys.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'pgvector HNSW & IVFFlat Vector Index Internals for AI Workloads',
      summary:
        'pgvector adds a vector type and approximate nearest-neighbour indexes. HNSW builds a multi-layer proximity graph: searches enter at the sparse top layer and greedily descend, exploring ef_search candidates at the bottom — high recall and low latency, but memory-hungry builds. IVFFlat clusters vectors around k-means centroids into lists and scans only the closest probes lists at query time — fast to build, recall depends on probes.',
      diagram: diagram({
        nodes: pickNodes(N, { emb: 'active', hnsw: 'active', ivf: 'healthy', topk: 'healthy' }),
        edges: [
          edge('emb', 'hnsw', { label: 'greedy descent', tone: 'emerald', animated: true }),
          edge('emb', 'ivf', { label: 'nearest centroids', tone: 'cyan', dashed: true }),
          edge('hnsw', 'topk', { label: 'ef_search=100', tone: 'emerald' }),
          edge('ivf', 'topk', { label: 'probes=10', tone: 'cyan', dashed: true }),
        ],
        packets: [
          packet('Query', 'emb', 'hnsw', '<=> q', { duration: 1.4 }),
          packet('Row', 'hnsw', 'topk', 'k=5', { delay: 0.8, duration: 1.3 }),
          packet('Query', 'emb', 'ivf', 'probe', { delay: 0.4, duration: 1.5 }),
        ],
        callouts: [callout(20, 330, 'Use iterative scans (0.8+) so WHERE filters do not starve the top-k.', 'info', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Build and tune vector indexes',
        code: `CREATE EXTENSION IF NOT EXISTS vector;
ALTER TABLE docs ADD COLUMN embedding vector(1536);

SET maintenance_work_mem = '8GB';
SET max_parallel_maintenance_workers = 7;
CREATE INDEX CONCURRENTLY docs_emb_hnsw ON docs
  USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);

SET hnsw.ef_search = 100;
SET hnsw.iterative_scan = relaxed_order;
EXPLAIN (ANALYZE, COSTS OFF)
SELECT id, title FROM docs
WHERE  tenant_id = 42
ORDER  BY embedding <=> $1::vector LIMIT 5;`,
      },
      terminalOutput: `CREATE EXTENSION
ALTER TABLE
SET
SET
NOTICE:  hnsw graph no longer fits into maintenance_work_mem after 6120441 tuples
DETAIL:  Building will take significantly more time.
HINT:  Increase maintenance_work_mem to speed up builds.
CREATE INDEX
Time: 1840221.442 ms (30:40.221)

                                  QUERY PLAN
------------------------------------------------------------------------------
 Limit (actual time=3.112..3.420 rows=5.00 loops=1)
   ->  Index Scan using docs_emb_hnsw on docs (actual time=3.110..3.417 rows=5.00 loops=1)
         Order By: (embedding <=> $1)
         Filter: (tenant_id = 42)
         Rows Removed by Filter: 188
 Planning Time: 0.121 ms
 Execution Time: 3.462 ms`,
      dbaNotes: {
        productionTip:
          'Give HNSW builds enough maintenance_work_mem to hold the graph (the NOTICE tells you when it spills), build with parallel workers, and consider halfvec(1536) to halve index size with negligible recall loss.',
        pitfallWarning:
          'Vector indexes are large and memory-sensitive: a 10M × 1536-dim HNSW index is tens of GB. Measure recall against exact search (SET enable_indexscan = off on a sample) before trusting tuning changes.',
        keyParameters: [
          { name: 'hnsw.ef_search', defaultVal: '40', recommendedVal: '64–200', description: 'Candidate list size at query time: recall vs latency.' },
          { name: 'ivfflat.probes', defaultVal: '1', recommendedVal: 'sqrt(lists)', description: 'Lists scanned per IVFFlat query.' },
          { name: 'hnsw.iterative_scan', defaultVal: 'off', recommendedVal: 'relaxed_order with filters', description: 'pgvector 0.8+: keep scanning until enough rows pass the WHERE filter.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'Automated Incident Triage Playbook Correlating Wait Events to Root Cause',
      summary:
        'When the p99 latency alert fires, follow the data: sample wait events in pg_stat_activity to see where time goes (here 71% Lock:transactionid), build the blocking tree with pg_blocking_pids() to find the root session, confirm the impacted statements in pg_stat_statements, then remediate — terminate the root, and prevent recurrence with timeouts and alerts. PG 19’s pg_stat_lock and default log_lock_waits make the post-mortem data available automatically.',
      diagram: diagram({
        nodes: pickNodes(N, { alert: 'failed', we: 'dirty', blk: 'active', root: 'locked', fix: 'healthy', pss: 'active' }),
        edges: [
          edge('alert', 'we', { label: '1. where is time?', tone: 'rose' }),
          edge('we', 'blk', { label: '2. who blocks?', tone: 'amber', animated: true }),
          edge('blk', 'root', { label: '3. root pid', tone: 'rose' }),
          edge('root', 'fix', { label: '4. terminate + prevent', tone: 'emerald' }),
          edge('blk', 'pss', { label: 'impact', tone: 'cyan', dashed: true }),
        ],
        packets: [
          packet('Metric', 'alert', 'we', 'sample', { duration: 1.2 }),
          packet('Lock', 'we', 'blk', 'Lock:txid', { delay: 0.5, duration: 1.3 }),
          packet('Lock', 'blk', 'root', 'pid 81220', { delay: 1, duration: 1.3 }),
          packet('Heartbeat', 'root', 'fix', 'kill', { delay: 1.5, duration: 1.2 }),
        ],
        callouts: [callout(20, 350, 'MTTR from 40 min to 4 min with a scripted playbook.', 'success', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Triage queries: wait profile → blocking tree → fix',
        code: `-- 1. Wait-event profile right now
SELECT coalesce(wait_event_type, 'CPU') AS type, coalesce(wait_event, 'running') AS event,
       count(*) AS sessions
FROM   pg_stat_activity WHERE state = 'active' AND backend_type = 'client backend'
GROUP  BY 1, 2 ORDER BY 3 DESC LIMIT 5;

-- 2. Root blockers (block others, are not blocked themselves)
SELECT pid, state, now() - xact_start AS xact_age, left(query, 40) AS last_query,
       cardinality(ARRAY(SELECT b FROM pg_stat_activity w, unnest(pg_blocking_pids(w.pid)) b WHERE b = a.pid)) AS blocking
FROM   pg_stat_activity a
WHERE  pid IN (SELECT unnest(pg_blocking_pids(pid)) FROM pg_stat_activity)
  AND  cardinality(pg_blocking_pids(pid)) = 0;

-- 3. Remediate and prevent
SELECT pg_terminate_backend(81220);
ALTER ROLE batch_job SET idle_in_transaction_session_timeout = '60s';`,
      },
      terminalOutput: `   type   |      event      | sessions
----------+-----------------+----------
 Lock     | transactionid   |      212
 CPU      | running         |       41
 IO       | DataFileRead    |       22
 LWLock   | LockManager     |       11
 Client   | ClientRead      |        4
(5 rows)

  pid  |        state        |    xact_age     |                last_query                | blocking
-------+---------------------+-----------------+------------------------------------------+----------
 81220 | idle in transaction | 00:14:02.881204 | UPDATE inventory SET qty = qty - 1 WHERE |      212
(1 row)

 pg_terminate_backend
----------------------
 t
(1 row)

ALTER ROLE
-- 20 s later: Lock waits 0, p99 back to 38 ms; alert resolved`,
      dbaNotes: {
        productionTip:
          'Turn this playbook into a script or runbook bot that snapshots pg_stat_activity, pg_locks, pg_stat_lock and pg_stat_statements into a table every incident (or every minute via pg_cron) — evidence survives after the fix.',
        pitfallWarning:
          'Terminating the root blocker rolls back its transaction; check what it was doing (it may be a long migration close to commit). Never terminate autovacuum workers doing anti-wraparound vacuum — they restart and the problem returns worse.',
        keyParameters: [
          { name: 'idle_in_transaction_session_timeout', defaultVal: '0', recommendedVal: '60s–5min', description: 'The single most effective guard against this incident class.' },
          { name: 'log_lock_waits', defaultVal: 'on (PG 19)', recommendedVal: 'on', description: 'Provides the lock-wait evidence trail.' },
          { name: 'log_min_duration_statement', defaultVal: '-1', recommendedVal: '500ms–1s', description: 'Logs slow statements for correlation.' },
        ],
      },
    },
  ],
};
