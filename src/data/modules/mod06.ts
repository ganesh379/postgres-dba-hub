import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  app: { label: 'application', sublabel: 'writes + reads', x: 90, y: 70, w: 140, kind: 'client', tooltip: 'Writes go to the primary; reads may be routed to standbys.' },
  pri: { label: 'primary', sublabel: 'pg19-a · TL 1', x: 260, y: 160, w: 150, h: 60, tooltip: 'Read-write server generating WAL.' },
  pwal: { label: 'pg_wal (primary)', sublabel: 'LSN 0/4A20180', x: 260, y: 320, w: 170, h: 62, kind: 'storage', tooltip: 'WAL files on the primary; kept until every slot / archiver / wal_keep_size no longer needs them.' },
  ws: { label: 'walsender', sublabel: 'state streaming', x: 470, y: 160, w: 140, tooltip: 'One walsender process per replication connection; reads WAL and streams it over the replication protocol.' },
  wr: { label: 'walreceiver', sublabel: 'standby side', x: 650, y: 80, w: 140, tooltip: 'Receives WAL, writes and flushes it to the standby’s pg_wal, reports write/flush/apply positions back.' },
  sp: { label: 'startup (replay)', sublabel: 'redo apply', x: 650, y: 230, w: 150, tooltip: 'The standby’s startup process continuously replays WAL, exactly like crash recovery that never ends.' },
  sby: { label: 'standby 1', sublabel: 'hot_standby on', x: 650, y: 370, w: 150, h: 60, tooltip: 'Read-only hot standby serving queries on the replayed state.' },
  slot: { label: 'slot s1_phys', sublabel: 'restart_lsn 0/31000000', x: 470, y: 320, w: 180, h: 62, kind: 'memory', tooltip: 'A replication slot makes the primary retain WAL from restart_lsn until the consumer confirms it — even while the consumer is offline.', cells: cells('dirty', 8, 'empty', 2) },
  sby2: { label: 'standby 2', sublabel: 'sync candidate', x: 650, y: 370, w: 150, h: 60, tooltip: 'Second standby, potential synchronous replica.' },
  sb1: { label: 's1 (sync)', sublabel: 'remote_apply', x: 650, y: 120, w: 140, tooltip: 'Current synchronous standby: commit waits for its confirmation.' },
  sb2: { label: 's2 (potential)', sublabel: 'async until s1 fails', x: 650, y: 300, w: 160, tooltip: 'Listed in FIRST 1 (s1, s2): takes over as synchronous if s1 disconnects.' },
  wait: { label: 'WAIT FOR LSN', sublabel: "mode 'standby_replay'", x: 470, y: 330, w: 180, kind: 'config', isPg19: true, tooltip: 'PG 19 SQL command executed on a standby: blocks until the given LSN has been replayed (or a timeout), giving read-your-writes consistency on replicas.' },
  rd: { label: 'read session', sublabel: 'on standby', x: 250, y: 330, w: 150, kind: 'client', tooltip: 'The read that must observe the user’s own write.' },
  wl: { label: 'wal_level = replica', sublabel: 'postgresql.conf', x: 140, y: 80, w: 180, kind: 'config', tooltip: 'Configured WAL level. Changing it to logical used to require a restart.' },
  ewl: { label: 'effective_wal_level', sublabel: 'replica → logical', x: 140, y: 230, w: 180, kind: 'config', isPg19: true, tooltip: 'PG 19 read-only GUC showing the WAL level actually in force. It becomes logical automatically while a logical slot exists, and drops back when none remain.' },
  ls: { label: 'logical slot', sublabel: 'cdc_slot · pgoutput', x: 420, y: 230, w: 170, kind: 'memory', isPg19: true, tooltip: 'Creating the first logical replication slot triggers the switch to logical-level WAL without a restart.', cells: cells('new', 5, 'empty', 5) },
  dec: { label: 'logical decoding', sublabel: 'walsender', x: 420, y: 370, w: 170, tooltip: 'Decodes WAL into row changes for subscribers or CDC tools.' },
  sub: { label: 'subscriber / CDC', sublabel: 'PG 20 or Debezium', x: 660, y: 370, w: 170, kind: 'external', tooltip: 'Consumer of the change stream.' },
  pub: { label: 'publication upg', sublabel: 'EXCEPT … · ALL SEQUENCES', x: 340, y: 210, w: 220, h: 60, kind: 'config', isPg19: true, tooltip: 'PG 19 publication covering all tables except listed ones, plus all sequences — the exact scope needed for a logical major-version upgrade.' },
  old: { label: 'PG 18 cluster', sublabel: 'source · read-write', x: 100, y: 210, w: 150, h: 60, tooltip: 'Existing production cluster being upgraded.' },
  newc: { label: 'PG 19 cluster', sublabel: 'subscriber', x: 640, y: 210, w: 150, h: 60, tooltip: 'Target cluster receiving initial copy then streaming changes; becomes primary at cutover.' },
  seqs: { label: 'sequences', sublabel: 'orders_id_seq …', x: 300, y: 370, w: 170, kind: 'memory', isPg19: true, tooltip: 'Sequence values were never replicated before; at cutover the new cluster would hand out duplicate IDs unless you synced them manually.', cells: cells('live', 6) },
  exc: { label: 'EXCEPT', sublabel: 'audit_log, tmp_import', x: 300, y: 70, w: 170, kind: 'config', isPg19: true, tooltip: 'Tables excluded from the publication (huge append-only audit data you migrate separately, scratch tables).' },
};

export const mod06: DbaModule = {
  id: 'mod06',
  slug: 'replication-wait-for-lsn-logical',
  part: 'core-pg19',
  number: 6,
  title: 'Streaming Replication, WAIT FOR LSN & Zero-Restart Logical Replication',
  subtitle: 'Physical streaming, slots, synchronous commit, read-your-writes on replicas, and PostgreSQL 19’s restart-free logical decoding and upgrade-ready publications.',
  docsReference: 'Official Docs Ch. 26, 29, 47, 48',
  pg19Highlights: ['WAIT FOR LSN on standbys', 'effective_wal_level (logical without restart)', 'FOR ALL SEQUENCES & EXCEPT publications'],
  steps: [
    {
      stepNumber: 1,
      title: 'Physical Streaming Replication (walsender → walreceiver → startup replay)',
      summary:
        'A standby connects with a replication connection; the primary forks a walsender that streams WAL as soon as it is written. On the standby, the walreceiver writes and fsyncs it to pg_wal, and the startup process replays it continuously. Every few seconds the walreceiver reports write, flush and replay LSNs, which the primary exposes in pg_stat_replication.',
      diagram: diagram({
        nodes: pickNodes(N, { app: 'active', pri: 'primary', pwal: 'healthy', ws: 'active', wr: 'active', sp: 'active', sby: 'standby' }),
        edges: [
          edge('app', 'pri', { label: 'writes', tone: 'cyan', animated: true }),
          edge('pri', 'pwal', { tone: 'amber' }),
          edge('pwal', 'ws', { label: 'read WAL', tone: 'amber' }),
          edge('ws', 'wr', { label: 'XLogData', tone: 'emerald', animated: true }),
          edge('wr', 'sp', { label: 'flushed', tone: 'emerald' }),
          edge('sp', 'sby', { label: 'replay', tone: 'cyan' }),
          edge('wr', 'ws', { label: 'feedback', tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('WAL', 'pwal', 'ws', '0/4A20180', { duration: 1.3 }),
          packet('WAL', 'ws', 'wr', 'stream', { delay: 0.5, duration: 1.4 }),
          packet('LSN', 'wr', 'ws', 'flush ack', { delay: 1.3, duration: 1.3 }),
        ],
        callouts: [callout(20, 400, 'replay_lag is what readers on the standby experience.', 'info', 230)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Build a standby and check streaming',
        code: `pg_basebackup -h pg19-a -U replicator -D /var/lib/pgsql/19/data \\
  -X stream -R -C -S s1_phys -c fast -P

sudo systemctl start postgresql-19

psql -h pg19-a -c "SELECT application_name, state, sync_state,
  sent_lsn, replay_lsn, write_lag, flush_lag, replay_lag
FROM pg_stat_replication;"`,
      },
      terminalOutput: `$ pg_basebackup -h pg19-a -U replicator -D /var/lib/pgsql/19/data -X stream -R -C -S s1_phys -c fast -P
waiting for checkpoint
41221810/41221810 kB (100%), 1/1 tablespace
$ sudo systemctl start postgresql-19
$ psql -h pg19-a -c "SELECT application_name, state, sync_state, ... FROM pg_stat_replication;"
 application_name |   state   | sync_state |  sent_lsn  | replay_lsn |    write_lag    |    flush_lag    |   replay_lag
------------------+-----------+------------+------------+------------+-----------------+-----------------+-----------------
 pg19-b           | streaming | async      | 0/4A20180  | 0/4A20120  | 00:00:00.000412 | 00:00:00.001102 | 00:00:00.002871
(1 row)`,
      dbaNotes: {
        productionTip:
          'Always create the standby with -C -S (a physical slot) or rely on WAL archiving as a fallback, so a standby that restarts does not discover its required WAL was recycled.',
        pitfallWarning:
          'Long queries on a hot standby can be cancelled by replay conflicts (vacuum cleanup on the primary). hot_standby_feedback = on avoids that but feeds the standby’s xmin back, causing bloat on the primary.',
        keyParameters: [
          { name: 'max_wal_senders', defaultVal: '10', recommendedVal: 'standbys + tools + 2', description: 'Maximum concurrent walsender processes.' },
          { name: 'wal_sender_timeout', defaultVal: '60s', recommendedVal: '30–60s', description: 'Terminates replication connections that stop responding.' },
          { name: 'hot_standby_feedback', defaultVal: 'off', recommendedVal: 'workload specific', description: 'Prevents replay-conflict cancellations at the cost of primary bloat.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'Physical Replication Slots & max_slot_wal_keep_size Disk Protection',
      summary:
        'A slot remembers restart_lsn, the oldest WAL its consumer still needs. If the standby goes down for a weekend, the primary keeps every WAL file since then — and pg_wal can fill the disk, taking the primary down. max_slot_wal_keep_size caps retained WAL: past the limit the slot is invalidated ("lost") and the standby must be rebuilt, but the primary survives.',
      diagram: diagram({
        nodes: pickNodes(N, {
          pri: 'primary',
          pwal: { state: 'dirty', sublabel: '412 GB retained!' },
          slot: { state: 'dirty', cells: cells('hot', 9, 'empty', 1) },
          ws: 'idle',
          sby: { state: 'failed', sublabel: 'offline 52h' },
          app: 'active',
        }),
        edges: [
          edge('app', 'pri', { tone: 'cyan', animated: true }),
          edge('pri', 'pwal', { label: 'WAL grows', tone: 'amber', animated: true }),
          edge('slot', 'pwal', { label: 'retain ≥ restart_lsn', tone: 'rose' }),
          edge('ws', 'sby', { label: 'disconnected', tone: 'rose', dashed: true }),
        ],
        packets: [packet('WAL', 'pri', 'pwal', '16MB seg', { duration: 1.2 }), packet('Lock', 'slot', 'pwal', 'pin WAL', { delay: 0.6, duration: 1.4 })],
        callouts: [callout(20, 400, 'Cap retention: max_slot_wal_keep_size = 200GB, alert at 50%.', 'warn', 250)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Monitor slot retention and protect the disk',
        code: `SELECT slot_name, slot_type, active, wal_status,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS retained,
       pg_size_pretty(safe_wal_size) AS safe_left,
       invalidation_reason, inactive_since
FROM   pg_replication_slots;

ALTER SYSTEM SET max_slot_wal_keep_size = '200GB';
ALTER SYSTEM SET idle_replication_slot_timeout = '2d';
SELECT pg_reload_conf();`,
      },
      terminalOutput: `postgres=# SELECT slot_name, slot_type, active, wal_status, ... FROM pg_replication_slots;
 slot_name | slot_type | active | wal_status | retained | safe_left | invalidation_reason |        inactive_since
-----------+-----------+--------+------------+----------+-----------+---------------------+-------------------------------
 s1_phys   | physical  | f      | extended   | 412 GB   |           |                     | 2026-12-14 09:12:40.112+00
 s2_phys   | physical  | t      | reserved   | 18 MB    |           |                     |
(2 rows)

postgres=# ALTER SYSTEM SET max_slot_wal_keep_size = '200GB';
ALTER SYSTEM
postgres=# SELECT pg_reload_conf();
 pg_reload_conf
----------------
 t
(1 row)

2026-12-16 16:02:00.118 UTC [4122] LOG:  invalidating obsolete replication slot "s1_phys"
2026-12-16 16:02:00.118 UTC [4122] DETAIL:  The slot's restart_lsn 3A/1000000 exceeds the limit by 225485783040 bytes.`,
      dbaNotes: {
        productionTip:
          'Set max_slot_wal_keep_size to what your pg_wal volume can absorb with margin, plus idle_replication_slot_timeout (PG 18+) to invalidate forgotten slots automatically. Alert on wal_status = extended / unreserved.',
        pitfallWarning:
          'An inactive logical slot also holds back catalog_xmin, causing catalog bloat. Drop slots of decommissioned consumers immediately with pg_drop_replication_slot().',
        keyParameters: [
          { name: 'max_slot_wal_keep_size', defaultVal: '-1 (unlimited)', recommendedVal: '50–70% of pg_wal volume', description: 'Max WAL retained for slots before invalidation.' },
          { name: 'idle_replication_slot_timeout', defaultVal: '0', recommendedVal: '1–3d', description: 'Invalidates slots inactive for longer than this (PG 18+).' },
          { name: 'wal_keep_size', defaultVal: '0', recommendedVal: '1–4GB', description: 'Extra WAL kept for slot-less standbys.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: "Synchronous Commit (synchronous_standby_names = 'FIRST 1 (...)') vs. Async Latency",
      summary:
        "With synchronous_standby_names = 'FIRST 1 (s1, s2)', a commit returns only after s1 confirms (s2 takes over if s1 is gone). synchronous_commit chooses what is confirmed: remote_write (in OS cache), on (flushed), or remote_apply (replayed — visible to readers). Each level adds a network round-trip plus the standby’s I/O to commit latency; async replication adds none but can lose recent commits on failover.",
      diagram: diagram({
        nodes: pickNodes(N, { app: 'active', pri: { state: 'locked', sublabel: 'commit waits SyncRep' }, ws: 'active', sb1: 'standby', sb2: 'idle' }),
        edges: [
          edge('app', 'pri', { label: 'COMMIT', tone: 'cyan' }),
          edge('pri', 'ws', { tone: 'amber' }),
          edge('ws', 'sb1', { label: 'WAL', tone: 'emerald', animated: true }),
          edge('sb1', 'pri', { label: 'apply ack', tone: 'emerald', dashed: true }),
          edge('ws', 'sb2', { label: 'async', tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('WAL', 'ws', 'sb1', 'commit rec', { duration: 1.3 }),
          packet('LSN', 'sb1', 'pri', 'applied', { delay: 0.8, duration: 1.3 }),
          packet('WAL', 'ws', 'sb2', 'async', { delay: 0.4, duration: 1.6 }),
        ],
        callouts: [callout(20, 300, 'Cross-AZ remote_apply adds ~1–3 ms per commit. Measure p99, not average.', 'warn', 240)],
      }),
      cliCommand: {
        language: 'conf',
        label: 'postgresql.conf on the primary',
        code: `synchronous_standby_names = 'FIRST 1 (s1, s2)'   # priority-based
#synchronous_standby_names = 'ANY 1 (s1, s2, s3)'  # quorum alternative
synchronous_commit = on          # remote_write | on | remote_apply
# per-transaction override for non-critical writes:
#   SET LOCAL synchronous_commit = local;`,
      },
      terminalOutput: `$ psql -c "SELECT pg_reload_conf();"
 pg_reload_conf
----------------
 t
(1 row)

$ psql -c "SELECT application_name, sync_priority, sync_state FROM pg_stat_replication;"
 application_name | sync_priority | sync_state
------------------+---------------+------------
 s1               |             1 | sync
 s2               |             2 | potential
(2 rows)

$ pgbench -c 32 -j 8 -T 60 -n bench | grep -E "latency average|tps"
latency average = 3.411 ms        # async: 1.212 ms
tps = 9381.220112 (without initial connection time)`,
      dbaNotes: {
        productionTip:
          'Use ANY 1 (s1, s2, s3) quorum commit across availability zones: any one healthy standby satisfies the commit, so a single slow standby does not stall writes.',
        pitfallWarning:
          'With one synchronous standby and no potential backup, losing that standby blocks every commit indefinitely. Always list at least two candidates or let your HA manager (e.g. Patroni synchronous_mode) manage the setting.',
        keyParameters: [
          { name: 'synchronous_standby_names', defaultVal: "''", recommendedVal: "'ANY 1 (...)' with ≥2 standbys", description: 'Which standbys must confirm commits.' },
          { name: 'synchronous_commit', defaultVal: 'on', recommendedVal: 'on (remote_apply for read-after-write)', description: 'Durability level the commit waits for.' },
          { name: 'wal_receiver_status_interval', defaultVal: '10s', recommendedVal: '1–10s', description: 'How often standbys report positions when idle.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: "WAIT FOR LSN '0/4A20180' WITH (mode 'standby_replay') for Read-Your-Writes",
      summary:
        "Async replicas are fast but stale: a user who just saved a profile may read the old one from a standby. In PostgreSQL 19 the application captures the commit LSN on the primary (pg_current_wal_insert_lsn()) and, on the standby, runs WAIT FOR LSN before its read. The command blocks only until that LSN is replayed (or the timeout elapses), so only the reads that need freshness pay for it.",
      isPg19New: true,
      pg19DeltaNote:
        'PG 16–18 offered either synchronous_commit = remote_apply (every commit waits on a standby) or application-side polling of pg_last_wal_replay_lsn() in a loop. PG 19’s WAIT FOR LSN is a single server-side wait integrated with replay, cheap and precise, enabling causal consistency on async replicas without slowing all writes.',
      diagram: diagram({
        nodes: pickNodes(N, {
          app: 'active',
          pri: 'primary',
          ws: 'active',
          sp: { state: 'active', x: 650, y: 200, sublabel: 'replayed 0/4A20120' },
          sby: { state: 'standby', x: 650, y: 360 },
          wait: 'active',
          rd: 'locked',
        }),
        edges: [
          edge('app', 'pri', { label: 'UPDATE … RETURNING lsn', tone: 'cyan' }),
          edge('pri', 'ws', { tone: 'amber', animated: true }),
          edge('ws', 'sp', { label: 'WAL', tone: 'emerald', animated: true }),
          edge('rd', 'wait', { label: 'WAIT FOR LSN', tone: 'emerald', isPg19: true }),
          edge('sp', 'wait', { label: 'replay ≥ target → wake', tone: 'emerald', dashed: true, isPg19: true }),
          edge('wait', 'sby', { label: 'then SELECT', tone: 'cyan', isPg19: true }),
        ],
        packets: [
          packet('LSN', 'app', 'pri', '0/4A20180', { duration: 1.3 }),
          packet('WAL', 'ws', 'sp', 'replay', { delay: 0.5, duration: 1.4 }),
          packet('LSN', 'sp', 'wait', 'reached', { delay: 1.2, duration: 1.3, isPg19: true }),
        ],
        callouts: [callout(20, 220, 'Waits ~2 ms instead of every commit paying remote_apply.', 'pg19', 200)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Read-your-writes on an async standby',
        code: `-- On the primary, after the write commits
SELECT pg_current_wal_insert_lsn();                 -- 0/4A20180

-- On the standby, before the dependent read
WAIT FOR LSN '0/4A20180' WITH (mode 'standby_replay', timeout '2s');
SELECT display_name FROM profiles WHERE user_id = 42;

-- Non-throwing variant for graceful fallback to the primary
WAIT FOR LSN '0/4A20180' WITH (mode 'standby_replay', timeout '50ms', no_throw);`,
      },
      terminalOutput: `primary=# SELECT pg_current_wal_insert_lsn();
 pg_current_wal_insert_lsn
---------------------------
 0/4A20180
(1 row)

standby=# WAIT FOR LSN '0/4A20180' WITH (mode 'standby_replay', timeout '2s');
 status
---------
 success
(1 row)

Time: 1.904 ms
standby=# SELECT display_name FROM profiles WHERE user_id = 42;
 display_name
--------------
 Ada L.
(1 row)

standby=# WAIT FOR LSN '0/9FFFFFF0' WITH (mode 'standby_replay', timeout '50ms', no_throw);
 status
---------
 timeout
(1 row)`,
      dbaNotes: {
        productionTip:
          'Store the commit LSN in the user’s session/cookie after writes and pass it to the read path; route to the primary if WAIT FOR LSN returns timeout. This gives per-user consistency while keeping replicas fully async.',
        pitfallWarning:
          'WAIT FOR LSN must run outside a transaction snapshot that is already taken on the standby (run it before the read transaction begins), otherwise the snapshot cannot see the newly replayed data.',
        keyParameters: [
          { name: "WAIT FOR LSN … mode", defaultVal: "'standby_replay'", recommendedVal: 'standby_replay for reads', description: 'Which position to wait for: replay (visible), write or flush on the standby, or primary flush.' },
          { name: 'WAIT FOR LSN … timeout', defaultVal: 'none (wait forever)', recommendedVal: '20–200ms', description: 'Bound the wait so slow replicas fall back to the primary.' },
          { name: 'max_standby_streaming_delay', defaultVal: '30s', recommendedVal: '30s', description: 'How long replay may be paused for conflicting queries — directly adds to WAIT FOR LSN time.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'Zero-Restart Logical Replication (wal_level = replica → effective_wal_level = logical)',
      summary:
        'Logical decoding needs extra information in WAL. Historically that meant wal_level = logical and a restart. In PostgreSQL 19 you can keep wal_level = replica: creating the first logical replication slot automatically raises the effective WAL level to logical (shown by the read-only effective_wal_level), and when the last logical slot is dropped it falls back to replica — all without a restart.',
      isPg19New: true,
      pg19DeltaNote:
        'In PG 16–18 enabling CDC (Debezium, logical replication, pglogical) on a running primary required changing wal_level to logical and restarting — a scheduled outage, often refused, so teams ran logical everywhere "just in case" and paid the extra WAL forever. PG 19 enables logical-level WAL on demand and only while logical slots exist.',
      diagram: diagram({
        nodes: pickNodes(N, { wl: 'healthy', ewl: 'active', ls: 'active', pri: { state: 'primary', x: 420, y: 90, sublabel: 'no restart' }, dec: 'active', sub: 'healthy' }),
        edges: [
          edge('wl', 'ewl', { label: 'baseline', tone: 'neutral', dashed: true }),
          edge('ls', 'ewl', { label: 'raises to logical', tone: 'emerald', isPg19: true }),
          edge('pri', 'ls', { label: 'pg_create_logical_replication_slot', tone: 'cyan', isPg19: true }),
          edge('ls', 'dec', { tone: 'amber' }),
          edge('dec', 'sub', { label: 'changes', tone: 'emerald', animated: true }),
        ],
        packets: [
          packet('Checkpoint', 'ls', 'ewl', 'logical', { duration: 1.5, isPg19: true }),
          packet('WAL', 'dec', 'sub', 'INSERT row', { delay: 0.8, duration: 1.4 }),
        ],
        callouts: [callout(560, 60, 'Uptime preserved: CDC enabled on a live primary in seconds.', 'pg19', 210)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Enable logical decoding without a restart',
        code: `SHOW wal_level;             -- replica
SHOW effective_wal_level;   -- replica

SELECT pg_create_logical_replication_slot('cdc_slot', 'pgoutput');

SHOW effective_wal_level;   -- logical

SELECT slot_name, plugin, active, confirmed_flush_lsn
FROM   pg_replication_slots WHERE slot_type = 'logical';`,
      },
      terminalOutput: `postgres=# SHOW wal_level;
 wal_level
-----------
 replica
(1 row)

postgres=# SHOW effective_wal_level;
 effective_wal_level
---------------------
 replica
(1 row)

postgres=# SELECT pg_create_logical_replication_slot('cdc_slot', 'pgoutput');
 pg_create_logical_replication_slot
------------------------------------
 (cdc_slot,0/4B0001C8)
(1 row)

2026-12-16 16:40:02.411 UTC [91022] LOG:  logical decoding is enabled upon creating a new logical replication slot
postgres=# SHOW effective_wal_level;
 effective_wal_level
---------------------
 logical
(1 row)`,
      dbaNotes: {
        productionTip:
          'Keep wal_level = replica as the baseline on PG 19; WAL volume grows only while a logical slot exists. Watch the extra WAL with pg_stat_wal before and after creating the slot.',
        pitfallWarning:
          'The automatic switch waits for in-progress transactions to finish before decoding can start; a long-running transaction delays slot creation. And an abandoned logical slot keeps the level at logical — and retains WAL — indefinitely.',
        keyParameters: [
          { name: 'wal_level', defaultVal: 'replica', recommendedVal: 'replica (PG 19)', description: 'Configured baseline. logical still works and forces logical WAL permanently.' },
          { name: 'effective_wal_level', defaultVal: 'read-only', recommendedVal: 'monitor', description: 'PG 19: level currently in force.' },
          { name: 'max_replication_slots', defaultVal: '10', recommendedVal: 'consumers + 2', description: 'Total physical + logical slots.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'FOR ALL SEQUENCES & EXCEPT Table Publications for Zero-Downtime Upgrades',
      summary:
        'Logical replication is the standard path for near-zero-downtime major upgrades: publish on the old cluster, subscribe from the new one, let it catch up, then switch traffic. PostgreSQL 19 removes two classic pain points: publications can include ALL SEQUENCES (subscribers synchronize sequence values), and FOR ALL TABLES can EXCEPT specific tables such as a giant audit log you migrate separately.',
      isPg19New: true,
      pg19DeltaNote:
        'In PG 16–18 sequences were never replicated: at cutover DBAs had to script setval() for every sequence (and miss some, causing duplicate-key errors). FOR ALL TABLES had no exclusion list, forcing long hand-maintained table lists that broke whenever a table was added. PG 19 adds FOR ALL SEQUENCES with ALTER SUBSCRIPTION … REFRESH SEQUENCES, and EXCEPT for table publications.',
      diagram: diagram({
        nodes: pickNodes(N, { old: 'primary', pub: 'active', newc: 'standby', seqs: 'active', exc: 'dirty', app: { state: 'active', x: 100, y: 70 } }),
        edges: [
          edge('app', 'old', { tone: 'cyan', animated: true }),
          edge('old', 'pub', { tone: 'amber' }),
          edge('pub', 'newc', { label: 'initial copy + stream', tone: 'emerald', animated: true, isPg19: true }),
          edge('seqs', 'newc', { label: 'REFRESH SEQUENCES', tone: 'violet', isPg19: true }),
          edge('exc', 'pub', { label: 'excluded', tone: 'rose', dashed: true, isPg19: true }),
          edge('old', 'seqs', { tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('Row', 'pub', 'newc', 'changes', { duration: 1.5, isPg19: true }),
          packet('LSN', 'seqs', 'newc', 'last_value', { delay: 0.7, duration: 1.4, isPg19: true }),
        ],
        callouts: [callout(560, 330, 'Cutover: stop writes → REFRESH SEQUENCES → repoint app. Seconds, not hours.', 'pg19', 220)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Upgrade-ready publication and subscription',
        code: `-- On the old cluster (publisher)
CREATE PUBLICATION upg
  FOR ALL TABLES EXCEPT (TABLE audit_log, TABLE tmp_import),
      ALL SEQUENCES;

-- On the PG 19 cluster (schema restored with pg_dump --schema-only)
CREATE SUBSCRIPTION upg_sub
  CONNECTION 'host=pg18-a dbname=shop user=replicator'
  PUBLICATION upg WITH (copy_data = true, streaming = parallel);

-- At cutover, after stopping writes on the old cluster
ALTER SUBSCRIPTION upg_sub REFRESH SEQUENCES;
SELECT last_value FROM orders_id_seq;`,
      },
      terminalOutput: `pg18=# CREATE PUBLICATION upg FOR ALL TABLES EXCEPT (TABLE audit_log, TABLE tmp_import), ALL SEQUENCES;
CREATE PUBLICATION
pg19=# CREATE SUBSCRIPTION upg_sub CONNECTION 'host=pg18-a dbname=shop user=replicator' PUBLICATION upg WITH (copy_data = true, streaming = parallel);
NOTICE:  created replication slot "upg_sub" on publisher
CREATE SUBSCRIPTION

pg19=# SELECT subname, received_lsn, latest_end_lsn, latest_end_time FROM pg_stat_subscription;
 subname | received_lsn | latest_end_lsn |        latest_end_time
---------+--------------+----------------+-------------------------------
 upg_sub | 3/1A0021F8   | 3/1A0021F8     | 2026-12-16 17:05:12.118+00
(1 row)

pg19=# ALTER SUBSCRIPTION upg_sub REFRESH SEQUENCES;
ALTER SUBSCRIPTION
pg19=# SELECT last_value FROM orders_id_seq;
 last_value
------------
   99120577
(1 row)`,
      dbaNotes: {
        productionTip:
          'Rehearse the cutover: measure catch-up lag, then script stop-writes → wait for lag 0 → REFRESH SEQUENCES → disable subscription → repoint connection strings (or PgBouncer). Keep the old cluster as a rollback target via a reverse subscription.',
        pitfallWarning:
          'Logical replication still does not replicate DDL or large objects. Freeze schema changes during the migration window and verify row counts / checksums per table before cutover.',
        keyParameters: [
          { name: 'max_logical_replication_workers', defaultVal: '4', recommendedVal: '8–16', description: 'Apply + tablesync workers available on the subscriber.' },
          { name: 'max_sync_workers_per_subscription', defaultVal: '2', recommendedVal: '4–8', description: 'Parallel initial table copies per subscription.' },
          { name: 'streaming (subscription)', defaultVal: 'parallel (PG 18+)', recommendedVal: 'parallel', description: 'Apply large in-progress transactions with parallel apply workers.' },
        ],
      },
    },
  ],
};
