import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  etcd: { label: 'etcd cluster (DCS)', sublabel: '/service/pg-prod/leader', x: 400, y: 60, w: 230, h: 62, kind: 'memory', tooltip: 'Distributed configuration store with Raft consensus (3 or 5 members). Holds the leader key with a TTL lease, cluster config and member states.', cells: cells('live', 3) },
  n1: { label: 'node1 · Patroni', sublabel: 'PG 19 primary', x: 140, y: 220, w: 170, h: 60, tooltip: 'Patroni agent managing local PostgreSQL. As leader it renews the /leader key every loop_wait seconds.' },
  n2: { label: 'node2 · Patroni', sublabel: 'replica · lag 0 B', x: 400, y: 220, w: 170, h: 60, tooltip: 'Replica: streams from the leader and watches the leader key.' },
  n3: { label: 'node3 · Patroni', sublabel: 'replica · lag 2 MB', x: 660, y: 220, w: 170, h: 60, tooltip: 'Replica in another AZ, slightly behind.' },
  hap: { label: 'HAProxy', sublabel: ':5000 rw · :5001 ro', x: 400, y: 390, w: 200, h: 56, tooltip: 'TCP load balancer health-checking each node’s Patroni REST API: GET /primary returns 200 only on the leader, GET /replica only on healthy replicas.' },
  app: { label: 'application', sublabel: 'host=haproxy:5000', x: 110, y: 390, w: 160, kind: 'client', tooltip: 'Apps connect to HAProxy, never directly to a node, so failover is transparent apart from reconnects.' },
  ro: { label: 'read clients', sublabel: 'haproxy:5001', x: 690, y: 390, w: 150, kind: 'client', tooltip: 'Read-only traffic routed to replicas.' },
};

export const mod10: DbaModule = {
  id: 'mod10',
  slug: 'patroni-etcd-haproxy',
  part: 'ecosystem',
  number: 10,
  title: 'Automated High Availability & Failover (Patroni + etcd + HAProxy)',
  subtitle: 'Leader leases in etcd, REST health checks in HAProxy, crash detection, leader election, promotion, traffic cutover and pg_rewind rejoin.',
  docsReference: 'Patroni 4.x docs · etcd v3.5 · HAProxy 3.x',
  pg19Highlights: [],
  steps: [
    {
      stepNumber: 1,
      title: 'Healthy Cluster Topology: Patroni Agent Heartbeats & /leader Key in etcd DCS',
      summary:
        'Each node runs a Patroni agent next to PostgreSQL. Every loop_wait (10 s) the leader’s agent renews the /leader key in etcd with a TTL (30 s); replicas see a live leader and keep streaming. etcd’s Raft consensus guarantees only one agent can hold the key, which is what prevents split-brain — PostgreSQL itself has no cluster membership.',
      diagram: diagram({
        nodes: pickNodes(N, { etcd: 'healthy', n1: 'primary', n2: 'standby', n3: 'standby', hap: 'idle', app: 'idle' }),
        edges: [
          edge('n1', 'etcd', { label: 'renew leader TTL 30s', tone: 'emerald', animated: true }),
          edge('n2', 'etcd', { label: 'watch', tone: 'cyan', dashed: true }),
          edge('n3', 'etcd', { label: 'watch', tone: 'cyan', dashed: true }),
          edge('n1', 'n2', { label: 'WAL', tone: 'amber', animated: true }),
        ],
        packets: [
          packet('Heartbeat', 'n1', 'etcd', 'leader=node1', { duration: 1.4 }),
          packet('Heartbeat', 'n2', 'etcd', 'member', { delay: 0.6, duration: 1.4 }),
          packet('Heartbeat', 'n3', 'etcd', 'member', { delay: 1, duration: 1.4 }),
          packet('WAL', 'n1', 'n2', 'stream', { delay: 0.3, duration: 1.6 }),
        ],
        callouts: [callout(560, 300, 'Rule: ttl ≥ loop_wait + 2 × retry_timeout.', 'info', 210)],
      }),
      cliCommand: {
        language: 'yaml',
        label: '/etc/patroni/patroni.yml (excerpt)',
        code: `scope: pg-prod
name: node1
restapi:
  listen: 0.0.0.0:8008
  connect_address: 10.4.0.11:8008
etcd3:
  hosts: 10.4.0.21:2379,10.4.0.22:2379,10.4.0.23:2379
bootstrap:
  dcs:
    ttl: 30
    loop_wait: 10
    retry_timeout: 10
    maximum_lag_on_failover: 1048576
    postgresql:
      use_pg_rewind: true
      parameters:
        wal_log_hints: on
        max_wal_senders: 10
postgresql:
  data_dir: /var/lib/pgsql/19/data
  bin_dir: /usr/pgsql-19/bin`,
      },
      terminalOutput: `$ patronictl -c /etc/patroni/patroni.yml list
+ Cluster: pg-prod (7441201188220410221) ----+-----------+----+-----------+
| Member | Host      | Role    | State     | TL | Lag in MB |
+--------+-----------+---------+-----------+----+-----------+
| node1  | 10.4.0.11 | Leader  | running   |  7 |           |
| node2  | 10.4.0.12 | Replica | streaming |  7 |         0 |
| node3  | 10.4.0.13 | Replica | streaming |  7 |         2 |
+--------+-----------+---------+-----------+----+-----------+

$ etcdctl get /service/pg-prod/leader
/service/pg-prod/leader
node1`,
      dbaNotes: {
        productionTip:
          'Run etcd on 3 dedicated small nodes (or 5 across 3 AZs) with fast disks for its WAL; DCS latency spikes cause unnecessary demotions. Never co-locate a single etcd member with the only database node.',
        pitfallWarning:
          'Do not edit postgresql.conf by hand on Patroni nodes — Patroni overwrites it. Change parameters with patronictl edit-config so all members stay consistent.',
        keyParameters: [
          { name: 'ttl', defaultVal: '30', recommendedVal: '30', description: 'Leader key lease; failover begins after it expires.' },
          { name: 'loop_wait', defaultVal: '10', recommendedVal: '10', description: 'Seconds between Patroni HA loop iterations.' },
          { name: 'retry_timeout', defaultVal: '10', recommendedVal: '10', description: 'Timeout for DCS and PostgreSQL operations before demoting the leader.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'HAProxy Health Checks (GET /primary vs. GET /replica) Routing App Traffic',
      summary:
        'HAProxy does not understand PostgreSQL roles; it asks Patroni. Each backend line has an HTTP check against port 8008: GET /primary returns 200 only on the current leader, GET /replica returns 200 only on healthy streaming replicas (optionally ?lag=1MB). Port 5000 therefore always points at exactly one writable node and port 5001 at readable replicas.',
      diagram: diagram({
        nodes: pickNodes(N, { etcd: 'healthy', n1: 'primary', n2: 'standby', n3: 'standby', hap: 'active', app: 'active', ro: 'active' }),
        edges: [
          edge('app', 'hap', { label: ':5000', tone: 'cyan', animated: true }),
          edge('ro', 'hap', { label: ':5001', tone: 'cyan', animated: true }),
          edge('hap', 'n1', { label: 'GET /primary 200', tone: 'emerald' }),
          edge('hap', 'n2', { label: 'GET /replica 200', tone: 'emerald', dashed: true }),
          edge('hap', 'n3', { label: 'GET /replica 200', tone: 'emerald', dashed: true }),
          edge('n1', 'etcd', { tone: 'emerald', dashed: true }),
        ],
        packets: [
          packet('Heartbeat', 'hap', 'n1', 'HTTP check', { duration: 1.2 }),
          packet('Query', 'hap', 'n1', 'INSERT', { delay: 0.5, duration: 1.3 }),
          packet('Query', 'hap', 'n2', 'SELECT', { delay: 0.9, duration: 1.3 }),
        ],
        callouts: [callout(20, 40, 'on-marked-down shutdown-sessions kills connections to a demoted node.', 'warn', 240)],
      }),
      cliCommand: {
        language: 'conf',
        label: '/etc/haproxy/haproxy.cfg',
        code: `listen primary
    bind *:5000
    option httpchk GET /primary
    http-check expect status 200
    default-server inter 2s fall 2 rise 2 on-marked-down shutdown-sessions
    server node1 10.4.0.11:5432 check port 8008
    server node2 10.4.0.12:5432 check port 8008
    server node3 10.4.0.13:5432 check port 8008

listen replicas
    bind *:5001
    balance leastconn
    option httpchk GET /replica?lag=16MB
    default-server inter 2s fall 2 rise 2
    server node1 10.4.0.11:5432 check port 8008
    server node2 10.4.0.12:5432 check port 8008
    server node3 10.4.0.13:5432 check port 8008`,
      },
      terminalOutput: `$ curl -s -o /dev/null -w "%{http_code}\\n" http://10.4.0.11:8008/primary
200
$ curl -s -o /dev/null -w "%{http_code}\\n" http://10.4.0.12:8008/primary
503
$ curl -s http://10.4.0.12:8008/replica | jq '{role, state, xlog: .xlog.replayed_location}'
{
  "role": "replica",
  "state": "running",
  "xlog": 81220419112
}

$ echo "show servers state primary" | socat stdio /run/haproxy/admin.sock | awk '{print $4, $6}'
node1 2
node2 0
node3 0`,
      dbaNotes: {
        productionTip:
          'Run two HAProxy instances with keepalived (VIP) or put them behind a cloud load balancer; alternatively use Patroni’s vip-manager or DNS callbacks. Set fall/rise and inter so detection is a few seconds.',
        pitfallWarning:
          'Checking only TCP port 5432 is wrong: a replica accepts connections too, and writes will fail with "cannot execute INSERT in a read-only transaction".',
        keyParameters: [
          { name: 'option httpchk GET /primary', defaultVal: 'n/a', recommendedVal: 'required', description: 'Route writes only to the Patroni leader.' },
          { name: 'GET /replica?lag=', defaultVal: 'no lag check', recommendedVal: '16MB or 1s', description: 'Exclude lagging replicas from read traffic.' },
          { name: 'inter / fall / rise', defaultVal: '2s / 3 / 2', recommendedVal: '2s / 2 / 2', description: 'Health-check interval and thresholds.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Primary Node Crash & etcd TTL Lease Expiration',
      summary:
        'node1’s host dies. Its Patroni agent stops renewing the leader key, HAProxy’s /primary check fails after fall × inter seconds, and writes start erroring. Patroni deliberately waits for the TTL to expire instead of reacting to a missed heartbeat: a network blip must not cause a failover. After at most ttl seconds etcd deletes the key, and every replica sees "no leader".',
      diagram: diagram({
        nodes: pickNodes(N, { etcd: { state: 'dirty', sublabel: 'leader TTL 30s → 0' }, n1: 'failed', n2: 'standby', n3: 'standby', hap: 'locked', app: 'locked' }),
        edges: [
          edge('n1', 'etcd', { label: 'renewal stopped', tone: 'rose', dashed: true }),
          edge('hap', 'n1', { label: 'GET /primary timeout', tone: 'rose', dashed: true }),
          edge('n2', 'etcd', { label: 'watch', tone: 'cyan', dashed: true }),
          edge('n3', 'etcd', { label: 'watch', tone: 'cyan', dashed: true }),
          edge('app', 'hap', { label: 'errors', tone: 'rose', animated: true }),
        ],
        packets: [
          packet('Heartbeat', 'hap', 'n1', 'no reply', { duration: 1.4 }),
          packet('Checkpoint', 'etcd', 'n2', 'key expired', { delay: 0.8, duration: 1.5 }),
          packet('Checkpoint', 'etcd', 'n3', 'key expired', { delay: 0.9, duration: 1.5 }),
        ],
        callouts: [callout(560, 300, 'Write downtime ≈ ttl + election + promote ≈ 30–40 s.', 'danger', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Watch the lease expire',
        code: `etcdctl lease list
etcdctl get /service/pg-prod/leader --write-out=json | jq '.kvs[0].lease'
watch -n1 "etcdctl get /service/pg-prod/leader --print-value-only"
journalctl -u patroni -f --no-pager   # on node2`,
      },
      terminalOutput: `$ watch -n1 "etcdctl get /service/pg-prod/leader --print-value-only"
Every 1.0s: etcdctl get ...                          etcd-1: Wed Dec 16 19:20:01 2026
node1
Every 1.0s: etcdctl get ...                          etcd-1: Wed Dec 16 19:20:29 2026
(empty)

# node2 patroni log
2026-12-16 19:20:11,402 INFO: no action. I am (node2), a secondary, and following a leader (node1)
2026-12-16 19:20:21,412 WARNING: Request failed to node1: GET http://10.4.0.11:8008/patroni (timed out)
2026-12-16 19:20:29,118 INFO: Got response from node3 http://10.4.0.13:8008/patroni: {"state": "running", "role": "replica", "xlog": {"received_location": 81220417112}}
2026-12-16 19:20:29,120 WARNING: Leader key is missing — starting leader race`,
      dbaNotes: {
        productionTip:
          'Use a watchdog (softdog/hardware) with Patroni so a hung leader that can no longer renew its key is fenced (rebooted) before the TTL expires — guaranteeing the old primary stops accepting writes.',
        pitfallWarning:
          'Lowering ttl to 10 s for faster failover makes the cluster sensitive to etcd or network hiccups and can cause flapping. Tune only after measuring DCS latency percentiles.',
        keyParameters: [
          { name: 'watchdog.mode', defaultVal: 'automatic', recommendedVal: 'required', description: 'Refuse to become leader without a working watchdog device.' },
          { name: 'ttl', defaultVal: '30', recommendedVal: '20–30', description: 'Main contributor to failover detection time.' },
          { name: 'master_start_timeout', defaultVal: '300', recommendedVal: '300', description: 'Time to wait for a crashed leader to recover locally before failing over.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'Distributed Leader Election Race & pg_ctl promote on the Best Standby',
      summary:
        'Each replica checks whether it is the healthiest candidate: it compares its received/replayed WAL position with the other members via the REST API and excludes itself if lag exceeds maximum_lag_on_failover or if it is tagged nofailover. The best candidate atomically creates the /leader key in etcd (compare-and-set — only one can win) and then promotes its PostgreSQL (pg_ctl promote), switching to a new timeline.',
      diagram: diagram({
        nodes: pickNodes(N, { etcd: { state: 'active', sublabel: 'CAS /leader = node2' }, n1: 'failed', n2: { state: 'active', sublabel: 'promoting → TL 8' }, n3: 'standby', hap: 'locked', app: 'locked' }),
        edges: [
          edge('n2', 'etcd', { label: 'create leader (wins)', tone: 'emerald', animated: true }),
          edge('n3', 'etcd', { label: 'create leader (loses)', tone: 'rose', dashed: true }),
          edge('n2', 'n3', { label: 'compare WAL pos', tone: 'cyan', dashed: true }),
        ],
        packets: [
          packet('LSN', 'n2', 'n3', '0/12E9A1F8', { duration: 1.2 }),
          packet('Lock', 'n2', 'etcd', 'CAS ok', { delay: 0.7, duration: 1.3 }),
          packet('Lock', 'n3', 'etcd', 'CAS fail', { delay: 0.9, duration: 1.3 }),
        ],
        callouts: [callout(20, 40, 'node3 (2 MB behind) yields to node2 (0 B lag).', 'success', 210)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Follow the election and promotion',
        code: `journalctl -u patroni --since "19:20:29" --no-pager | grep -E "race|promot|leader"
patronictl -c /etc/patroni/patroni.yml history pg-prod
psql -h 10.4.0.12 -c "SELECT pg_is_in_recovery(), timeline_id FROM pg_control_checkpoint();"`,
      },
      terminalOutput: `2026-12-16 19:20:29,131 INFO: I am the healthiest node (node2): my wal position 81220419112 >= 81220417112 (node3)
2026-12-16 19:20:29,144 INFO: acquired session lock as a leader
2026-12-16 19:20:29,145 INFO: promoted self to leader by acquiring session lock
server promoting
2026-12-16 19:20:30,402 INFO: cleared rewind state after becoming the leader
2026-12-16 19:20:31,010 INFO: no action. I am (node2), the leader with the lock

$ patronictl -c /etc/patroni/patroni.yml history pg-prod
+----+-------------+------------------------------+----------------------------------+------------+
| TL |         LSN | Reason                       | Timestamp                        | New Leader |
+----+-------------+------------------------------+----------------------------------+------------+
|  7 | 81220419112 | no recovery target specified | 2026-12-16T19:20:30.398812+00:00 | node2      |
+----+-------------+------------------------------+----------------------------------+------------+

$ psql -h 10.4.0.12 -c "SELECT pg_is_in_recovery(), timeline_id FROM pg_control_checkpoint();"
 pg_is_in_recovery | timeline_id
-------------------+-------------
 f                 |           8
(1 row)`,
      dbaNotes: {
        productionTip:
          'Use synchronous_mode: true in Patroni when you cannot lose committed transactions: only a synchronous standby may then win the election, guaranteeing zero data loss (RPO = 0).',
        pitfallWarning:
          'With asynchronous replication, transactions committed on node1 but not yet received by node2 are lost on failover. maximum_lag_on_failover bounds the loss but can also block automatic failover entirely.',
        keyParameters: [
          { name: 'maximum_lag_on_failover', defaultVal: '1048576 (1MB)', recommendedVal: 'per RPO', description: 'Replicas further behind than this are not eligible.' },
          { name: 'synchronous_mode', defaultVal: 'false', recommendedVal: 'true for RPO=0', description: 'Patroni manages synchronous_standby_names and restricts candidates.' },
          { name: 'tags.nofailover', defaultVal: 'false', recommendedVal: 'true on DR/analytics nodes', description: 'Exclude a member from leader races.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'HAProxy Instant Traffic Cutover to the New Primary',
      summary:
        'Within one or two health-check intervals HAProxy sees GET /primary return 200 on node2 and marks it UP for port 5000; node1 is already DOWN. Applications reconnect (their pools retry) and land on node2 automatically. node3’s Patroni reconfigures primary_conninfo to follow node2 on the new timeline, and read traffic continues on port 5001.',
      diagram: diagram({
        nodes: pickNodes(N, { etcd: { state: 'healthy', sublabel: 'leader = node2' }, n1: 'failed', n2: { state: 'primary', sublabel: 'PG 19 primary · TL 8' }, n3: { state: 'standby', sublabel: 'following node2' }, hap: 'active', app: 'active', ro: 'active' }),
        edges: [
          edge('app', 'hap', { label: ':5000', tone: 'cyan', animated: true }),
          edge('hap', 'n2', { label: 'GET /primary 200', tone: 'emerald', animated: true }),
          edge('hap', 'n1', { label: 'DOWN', tone: 'rose', dashed: true }),
          edge('n2', 'n3', { label: 'WAL TL 8', tone: 'amber', animated: true }),
          edge('n2', 'etcd', { label: 'renew', tone: 'emerald', dashed: true }),
          edge('ro', 'hap', { tone: 'cyan', dashed: true }),
        ],
        packets: [
          packet('Query', 'hap', 'n2', 'INSERT', { duration: 1.2 }),
          packet('WAL', 'n2', 'n3', 'stream', { delay: 0.5, duration: 1.4 }),
          packet('Heartbeat', 'n2', 'etcd', 'leader', { delay: 1, duration: 1.3 }),
        ],
        callouts: [callout(20, 40, 'Total write outage in this drill: 33 s.', 'success', 190)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Verify the cutover end to end',
        code: `patronictl -c /etc/patroni/patroni.yml list
psql "host=haproxy port=5000 dbname=shop user=app_rw" -Atc "SELECT inet_server_addr(), pg_is_in_recovery();"
echo "show stat" | socat stdio /run/haproxy/admin.sock | awk -F, '$1=="primary" {print $2, $18}'`,
      },
      terminalOutput: `$ patronictl -c /etc/patroni/patroni.yml list
+ Cluster: pg-prod (7441201188220410221) ----+-----------+----+-----------+
| Member | Host      | Role    | State     | TL | Lag in MB |
+--------+-----------+---------+-----------+----+-----------+
| node1  | 10.4.0.11 | Replica | stopped   |    |   unknown |
| node2  | 10.4.0.12 | Leader  | running   |  8 |           |
| node3  | 10.4.0.13 | Replica | streaming |  8 |         0 |
+--------+-----------+---------+-----------+----+-----------+

$ psql "host=haproxy port=5000 dbname=shop user=app_rw" -Atc "SELECT inet_server_addr(), pg_is_in_recovery();"
10.4.0.12|f

$ echo "show stat" | socat stdio /run/haproxy/admin.sock | awk -F, '$1=="primary" {print $2, $18}'
FRONTEND OPEN
node1 DOWN
node2 UP
node3 DOWN
BACKEND UP`,
      dbaNotes: {
        productionTip:
          'Practice failovers regularly (patronictl switchover for planned, kill -9 / power-off for unplanned) and measure end-to-end application error time, not just Patroni’s promotion time.',
        pitfallWarning:
          'Connection pools with long-lived connections and no validation keep hitting the dead node until TCP timeouts fire. Configure keepalives (tcp_keepalives_idle) and pool validation/timeouts on the client side.',
        keyParameters: [
          { name: 'tcp_keepalives_idle (client/server)', defaultVal: '0 (OS: 7200s)', recommendedVal: '30–60s', description: 'Detect dead peers quickly.' },
          { name: 'HAProxy timeout client/server', defaultVal: 'unset', recommendedVal: '30m', description: 'Idle TCP timeouts for long-lived DB connections.' },
          { name: 'target_session_attrs (libpq)', defaultVal: 'any', recommendedVal: 'read-write (multi-host DSN)', description: 'Alternative to HAProxy: libpq picks the writable host.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'pg_rewind Diverged WAL Healing & Rejoining the Old Primary as Standby',
      summary:
        'When node1 comes back, its data may contain WAL that was never replicated (it diverged from timeline 7 after the fork point). Instead of a full re-clone, Patroni runs pg_rewind: it finds the divergence point using the timeline history, copies only blocks changed since then from node2, and configures node1 to stream from the new leader. Requires wal_log_hints = on or data checksums.',
      diagram: diagram({
        nodes: pickNodes(N, { etcd: { state: 'healthy', sublabel: 'leader = node2' }, n1: { state: 'dirty', sublabel: 'pg_rewind → replica' }, n2: 'primary', n3: 'standby', hap: 'active', app: 'active', ro: 'active' }),
        edges: [
          edge('n2', 'n1', { label: 'changed blocks since fork', tone: 'violet', animated: true }),
          edge('n2', 'n3', { label: 'WAL', tone: 'amber', animated: true }),
          edge('hap', 'n2', { label: ':5000', tone: 'emerald' }),
          edge('n1', 'etcd', { label: 'rejoin', tone: 'cyan', dashed: true }),
        ],
        packets: [
          packet('Backup', 'n2', 'n1', '4.1 GB delta', { duration: 1.8 }),
          packet('WAL', 'n2', 'n3', 'stream', { delay: 0.6, duration: 1.4 }),
        ],
        callouts: [callout(20, 40, 'Rewind copied 4.1 GB instead of re-cloning 2.1 TB.', 'success', 210)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Rejoin the old primary',
        code: `sudo systemctl start patroni          # on node1; Patroni runs pg_rewind automatically

# Manual equivalent:
# pg_rewind --target-pgdata=/var/lib/pgsql/19/data \\
#   --source-server="host=10.4.0.12 user=rewind_user dbname=postgres" --progress

patronictl -c /etc/patroni/patroni.yml list`,
      },
      terminalOutput: `2026-12-16 19:41:02,881 INFO: Lock owner: node2; I am node1
2026-12-16 19:41:02,890 INFO: running pg_rewind from node2
pg_rewind: servers diverged at WAL location 12/E9A1F8 on timeline 7
pg_rewind: rewinding from last common checkpoint at 12/E00028 on timeline 7
pg_rewind: reading source file list
pg_rewind: reading target file list
pg_rewind: reading WAL in target
pg_rewind: need to copy 4211 MB (total source directory size is 2201338 MB)
4312055/4312055 kB (100%) copied
pg_rewind: creating backup label and updating control file
pg_rewind: Done!
2026-12-16 19:43:40,118 INFO: pg_rewind finished successfully
2026-12-16 19:43:44,512 INFO: starting as a secondary

$ patronictl -c /etc/patroni/patroni.yml list
+ Cluster: pg-prod (7441201188220410221) ----+-----------+----+-----------+
| Member | Host      | Role    | State     | TL | Lag in MB |
+--------+-----------+---------+-----------+----+-----------+
| node1  | 10.4.0.11 | Replica | streaming |  8 |         0 |
| node2  | 10.4.0.12 | Leader  | running   |  8 |           |
| node3  | 10.4.0.13 | Replica | streaming |  8 |         0 |
+--------+-----------+---------+-----------+----+-----------+`,
      dbaNotes: {
        productionTip:
          'Grant a dedicated rewind_user only the functions pg_rewind needs (pg_ls_dir, pg_stat_file, pg_read_binary_file with offsets) instead of using a superuser, and keep enough WAL (or a restore_command) so the target can find the fork point.',
        pitfallWarning:
          'Transactions that existed only on the old primary’s diverged WAL are discarded by pg_rewind. If they matter, extract them first (pg_waldump on node1) before rejoining.',
        keyParameters: [
          { name: 'use_pg_rewind', defaultVal: 'false', recommendedVal: 'true', description: 'Let Patroni rewind a diverged former leader automatically.' },
          { name: 'wal_log_hints', defaultVal: 'off', recommendedVal: 'on (or data checksums)', description: 'Required by pg_rewind to detect hint-bit-only page changes.' },
          { name: 'remove_data_directory_on_rewind_failure', defaultVal: 'false', recommendedVal: 'true with care', description: 'Fall back to a fresh basebackup if rewind fails.' },
        ],
      },
    },
  ],
};
