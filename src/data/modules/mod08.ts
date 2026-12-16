import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  cli: { label: 'client 10.4.2.17', sublabel: 'user app_rw · db shop', x: 100, y: 200, w: 170, kind: 'client', tooltip: 'Incoming connection: connection type (local/host/hostssl), database, user and source address are matched against pg_hba.conf.' },
  h1: { label: '1: local all postgres peer', sublabel: 'no match (TCP)', x: 420, y: 60, w: 270, kind: 'config', tooltip: 'Unix-socket rule — skipped for TCP connections.' },
  h2: { label: '2: hostssl shop app_rw 10.0.0.0/8 scram-sha-256', sublabel: 'MATCH → stop', x: 440, y: 140, w: 350, kind: 'config', tooltip: 'First matching line wins. Authentication method is decided here; later lines are never consulted even if auth fails.' },
  h3: { label: '3: hostssl all +dba 10.9.0.0/16 cert', sublabel: 'not evaluated', x: 420, y: 220, w: 300, kind: 'config', tooltip: 'Group membership (+role) matching for DBAs using client certificates.' },
  h4: { label: '4: host all all 0.0.0.0/0 reject', sublabel: 'catch-all', x: 420, y: 300, w: 270, kind: 'config', tooltip: 'Explicit reject at the end documents intent and blocks anything unmatched.' },
  rbac: { label: 'RBAC', sublabel: 'app_rw ∈ app_write ∈ pg_read_all_data?', x: 420, y: 395, w: 290, kind: 'memory', tooltip: 'After authentication, privileges come from GRANTs on objects and role membership. Prefer group roles and predefined roles (pg_read_all_data, pg_monitor, pg_maintain).', cells: cells('live', 4, 'empty', 4) },
  c2: { label: 'libpq client', sublabel: 'SCRAM-SHA-256', x: 120, y: 200, w: 160, kind: 'client', tooltip: 'Client proves knowledge of the password without sending it, using salted iterated hashing (RFC 5802/7677).' },
  srv: { label: 'backend', sublabel: 'pg_authid.rolpassword', x: 640, y: 200, w: 170, tooltip: 'Server stores SCRAM-SHA-256$<iter>:<salt>$<StoredKey>:<ServerKey>; it never stores or sees the plain password.' },
  m1: { label: 'client-first', sublabel: 'n,,n=,r=nonceC', x: 380, y: 70, w: 160, kind: 'page', tooltip: 'Client nonce.' },
  m2: { label: 'server-first', sublabel: 'r=nonceC+S,s=salt,i=4096', x: 380, y: 150, w: 200, kind: 'page', tooltip: 'Server nonce, salt and iteration count.' },
  m3: { label: 'client-final', sublabel: 'ClientProof', x: 380, y: 230, w: 160, kind: 'page', tooltip: 'Proof derived from the salted password; channel binding (tls-server-end-point) ties it to the TLS session.' },
  m4: { label: 'server-final', sublabel: 'v=ServerSignature', x: 380, y: 310, w: 170, kind: 'page', tooltip: 'Mutual authentication: the client verifies the server also knows the verifier.' },
  warn: { label: 'password warnings', sublabel: 'MD5 deprecated · expiring', x: 640, y: 360, w: 200, kind: 'config', isPg19: true, tooltip: 'PG 19 warns at login when a role’s password expires within password_expiration_warning_threshold, alongside the MD5 deprecation warnings introduced in PG 18.' },
  tls: { label: 'TLS ClientHello', sublabel: 'SNI = billing.db.corp', x: 110, y: 120, w: 170, kind: 'client', isPg19: true, tooltip: 'With sslsni=1 (libpq default), the client sends the target host name in the TLS SNI extension.' },
  tls2: { label: 'TLS ClientHello', sublabel: 'SNI = crm.db.corp', x: 110, y: 290, w: 170, kind: 'client', isPg19: true, tooltip: 'Another client reaching the same IP:port with a different host name.' },
  hosts: { label: 'pg_hosts.conf', sublabel: 'hostname → cert/key/CA', x: 380, y: 200, w: 190, h: 66, kind: 'config', isPg19: true, tooltip: 'PG 19 config file mapping SNI host names to server certificate, key and CA files, so one server presents the right certificate per name.', cells: cells('live', 3, 'empty', 5) },
  certA: { label: 'billing.db.corp.crt', sublabel: 'CN/SAN match', x: 660, y: 120, w: 190, kind: 'page', isPg19: true, tooltip: 'Certificate served for the billing host name.' },
  certB: { label: 'crm.db.corp.crt', sublabel: 'CN/SAN match', x: 660, y: 290, w: 190, kind: 'page', isPg19: true, tooltip: 'Certificate served for the CRM host name.' },
  oauth: { label: 'OAuth validator', sublabel: 'oauth_validator_libraries', x: 380, y: 380, w: 210, kind: 'external', tooltip: 'PG 18+ OAuth 2.0 bearer-token authentication: a loadable validator module checks tokens from your IdP (method oauth in pg_hba.conf).' },
  db: { label: 'production cluster', sublabel: '2.1 TB', x: 110, y: 220, w: 160, h: 60, tooltip: 'Source cluster being backed up.' },
  dump: { label: 'pg_dump -Fd -j 8', sublabel: 'logical · per-object', x: 400, y: 100, w: 190, tooltip: 'Logical backup: SQL-level, portable across versions and architectures, selective restore, but slow to restore (indexes rebuilt) and no PITR.' },
  dumpdir: { label: 'dump dir/', sublabel: 'toc.dat + 8 workers', x: 660, y: 100, w: 160, h: 62, kind: 'storage', tooltip: 'Directory format: one file per table, enables parallel dump and pg_restore -j.', cells: cells('live', 8) },
  bb: { label: 'pg_basebackup', sublabel: 'physical · -X stream', x: 400, y: 330, w: 190, tooltip: 'Physical copy of the data directory plus WAL needed for consistency. Fast restore, PITR with archived WAL, same major version only. PG 17+ supports incremental backups.' },
  bbdir: { label: 'base.tar.zst', sublabel: '+ pg_wal.tar · manifest', x: 660, y: 330, w: 170, h: 62, kind: 'storage', tooltip: 'Tar output with a backup_manifest for pg_verifybackup.', cells: cells('clean', 8) },
  old: { label: 'PG 18 data dir', sublabel: '/pg/18/data', x: 130, y: 120, w: 170, h: 62, kind: 'storage', tooltip: 'Old cluster, shut down cleanly for the upgrade.' },
  newd: { label: 'PG 19 data dir', sublabel: '/pg/19/data', x: 650, y: 120, w: 170, h: 62, kind: 'storage', tooltip: 'New cluster initialized with compatible locale/encoding/checksum settings.' },
  pgup: { label: 'pg_upgrade --link', sublabel: 'schema dump + hard links', x: 390, y: 120, w: 200, tooltip: 'Restores the schema into the new cluster with pg_dump/pg_restore, then hard-links (or clones/copies/swaps) every relation file — minutes even for TBs.' },
  locks: { label: 'max_locks_per_transaction', sublabel: '64 → 128 default', x: 390, y: 300, w: 230, kind: 'config', isPg19: true, tooltip: 'PG 19 doubles the default. pg_upgrade’s schema restore takes a lock per object in one transaction; databases with tens of thousands of tables/partitions used to fail with "out of shared memory".' },
  inode: { label: 'shared inodes', sublabel: 'old + new → same files', x: 650, y: 300, w: 180, kind: 'memory', tooltip: 'With --link both clusters reference the same files: once the new cluster starts, the old one must never be started again.', cells: cells('pinned', 8) },
  vdb: { label: 'vacuumdb', sublabel: '--analyze-in-stages', x: 130, y: 120, w: 170, tooltip: 'Generates statistics in three passes (target 1, 10, default) so the planner gets usable estimates within seconds.' },
  st1: { label: 'stage 1', sublabel: 'target 1', x: 380, y: 60, w: 130, tooltip: 'Minimal statistics — enough to avoid catastrophic plans.' },
  st2: { label: 'stage 2', sublabel: 'target 10', x: 380, y: 160, w: 130, tooltip: 'Better histograms.' },
  st3: { label: 'stage 3', sublabel: 'full target', x: 380, y: 260, w: 130, tooltip: 'Production-quality statistics.' },
  ck: { label: 'pg_amcheck', sublabel: 'heap + btree verify', x: 130, y: 330, w: 170, tooltip: 'Verifies heap and B-tree structural integrity across a database; checksum failures surface as errors.' },
  nc: { label: 'PG 19 cluster', sublabel: 'open for traffic', x: 650, y: 200, w: 170, h: 60, tooltip: 'Upgraded cluster serving production after statistics and integrity checks.' },
};

export const mod08: DbaModule = {
  id: 'mod08',
  slug: 'security-backup-upgrade',
  part: 'core-pg19',
  number: 8,
  title: 'Security (SCRAM/OAuth/SNI), Backup & pg_upgrade',
  subtitle: 'Authentication from pg_hba.conf to SCRAM and OAuth, TLS SNI routing, logical vs. physical backups, and fast major upgrades to PostgreSQL 19.',
  docsReference: 'Official Docs Ch. 20, 21, 25, App. G',
  pg19Highlights: ['Password expiration warnings + MD5 deprecation', 'TLS SNI via pg_hosts.conf', 'max_locks_per_transaction default 128'],
  steps: [
    {
      stepNumber: 1,
      title: 'pg_hba.conf Top-Down Rule Matching & Least-Privilege RBAC',
      summary:
        'For every connection attempt the postmaster scans pg_hba.conf from top to bottom and uses the first line whose connection type, database, user and address all match. That line alone decides the authentication method; there is no fall-through if authentication fails. After login, what the user can do is governed by GRANTs and role membership — model it with group roles and predefined roles.',
      diagram: diagram({
        nodes: pickNodes(N, { cli: 'active', h1: 'idle', h2: 'healthy', h3: 'idle', h4: 'idle', rbac: 'active' }),
        edges: [
          edge('cli', 'h1', { label: 'skip', tone: 'neutral', dashed: true }),
          edge('cli', 'h2', { label: 'first match', tone: 'emerald', animated: true }),
          edge('h2', 'rbac', { label: 'then privileges', tone: 'cyan' }),
        ],
        packets: [packet('Query', 'cli', 'h2', 'startup', { duration: 1.4 }), packet('Lock', 'h2', 'rbac', 'GRANTs', { delay: 0.8, duration: 1.4 })],
        callouts: [callout(20, 330, 'Order matters: put specific rules first, a reject catch-all last.', 'info', 200)],
      }),
      cliCommand: {
        language: 'conf',
        label: 'pg_hba.conf — least privilege, top to bottom',
        code: `# TYPE   DATABASE  USER       ADDRESS        METHOD
local    all       postgres                  peer
hostssl  shop      app_rw     10.0.0.0/8     scram-sha-256
hostssl  all       +dba       10.9.0.0/16    cert clientcert=verify-full
hostssl  all       all        10.0.0.0/8     oauth issuer="https://idp.corp" scope="openid pg"
host     all       all        0.0.0.0/0      reject
host     all       all        ::/0           reject`,
      },
      terminalOutput: `$ psql -c "SELECT pg_reload_conf();"
 pg_reload_conf
----------------
 t
(1 row)

$ psql -c "SELECT line_number, type, database, user_name, address, auth_method, error FROM pg_hba_file_rules;"
 line_number |  type   | database | user_name |  address   |  auth_method  | error
-------------+---------+----------+-----------+------------+---------------+-------
           2 | local   | {all}    | {postgres}|            | peer          |
           3 | hostssl | {shop}   | {app_rw}  | 10.0.0.0   | scram-sha-256 |
           4 | hostssl | {all}    | {+dba}    | 10.9.0.0   | cert          |
           5 | hostssl | {all}    | {all}     | 10.0.0.0   | oauth         |
           6 | host    | {all}    | {all}     | 0.0.0.0    | reject        |
           7 | host    | {all}    | {all}     | ::         | reject        |
(6 rows)

$ psql "host=pg19-a dbname=shop user=intern sslmode=disable"
psql: error: connection to server at "pg19-a" (10.4.0.10), port 5432 failed: FATAL:  pg_hba.conf rejects connection for host "10.4.2.30", user "intern", database "shop", no encryption`,
      dbaNotes: {
        productionTip:
          'Validate every change with SELECT * FROM pg_hba_file_rules WHERE error IS NOT NULL before reloading, and grant application roles via groups: GRANT app_write TO app_rw; never grant directly to individual login roles.',
        pitfallWarning:
          '"trust" for host connections, even on a "private" network, means anyone who can reach the port is a superuser. Also revoke CREATE on schema public in older databases (default since PG 15).',
        keyParameters: [
          { name: 'listen_addresses', defaultVal: 'localhost', recommendedVal: 'specific interfaces', description: 'Which interfaces accept TCP connections.' },
          { name: 'ssl', defaultVal: 'off', recommendedVal: 'on', description: 'Enable TLS; use hostssl lines to require it.' },
          { name: 'password_encryption', defaultVal: 'scram-sha-256', recommendedVal: 'scram-sha-256', description: 'Hash method for new passwords.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'SCRAM-SHA-256 Handshake & MD5 Deprecation Warnings + Password Expiration Thresholds',
      summary:
        'SCRAM-SHA-256 is a four-message challenge/response: nonces are exchanged, the server sends salt and iteration count, the client sends a proof derived from the salted password, and the server answers with its own signature — mutual authentication with no reusable secret on the wire. PostgreSQL 19 adds proactive warnings when a password is about to expire, complementing the MD5 deprecation warnings that push remaining MD5 users to migrate.',
      isPg19New: true,
      pg19DeltaNote:
        'Through PG 17, a role with VALID UNTIL simply stopped working at expiry — users found out when logins failed. PG 18 deprecated MD5 and started warning on MD5 password use. PG 19 adds password_expiration_warning_threshold: clients receive a WARNING at login during the final days before VALID UNTIL, so rotations happen before outages.',
      diagram: diagram({
        nodes: pickNodes(N, { c2: 'active', srv: 'healthy', m1: 'active', m2: 'active', m3: 'active', m4: 'healthy', warn: 'dirty' }),
        edges: [
          edge('c2', 'm1', { tone: 'cyan' }),
          edge('m1', 'srv', { tone: 'cyan', animated: true }),
          edge('srv', 'm2', { tone: 'emerald' }),
          edge('m2', 'c2', { tone: 'emerald', animated: true }),
          edge('c2', 'm3', { tone: 'cyan' }),
          edge('m3', 'srv', { tone: 'cyan', animated: true }),
          edge('srv', 'm4', { tone: 'emerald' }),
          edge('srv', 'warn', { label: 'expires in 5 days', tone: 'amber', isPg19: true }),
        ],
        packets: [
          packet('Query', 'c2', 'm1', 'nonce', { duration: 1 }),
          packet('Query', 'm2', 'c2', 'salt,i', { delay: 0.6, duration: 1.2 }),
          packet('Lock', 'm3', 'srv', 'proof', { delay: 1.2, duration: 1.2 }),
          packet('Metric', 'srv', 'warn', 'WARNING', { delay: 1.8, duration: 1.2, isPg19: true }),
        ],
        callouts: [callout(20, 380, 'Migrate MD5 hashes: re-set passwords with password_encryption = scram-sha-256.', 'warn', 280)],
      }),
      cliCommand: {
        language: 'sql',
        label: 'Audit MD5 users and configure expiry warnings',
        code: `SELECT rolname,
       CASE WHEN rolpassword LIKE 'md5%' THEN 'MD5 (deprecated)'
            WHEN rolpassword LIKE 'SCRAM-SHA-256$%' THEN 'SCRAM' END AS hash,
       rolvaliduntil
FROM   pg_authid WHERE rolcanlogin ORDER BY 2;

ALTER SYSTEM SET password_expiration_warning_threshold = '7d';
SELECT pg_reload_conf();

ALTER ROLE app_rw VALID UNTIL '2026-12-21';
\\password app_rw`,
      },
      terminalOutput: `postgres=# SELECT rolname, CASE ... END AS hash, rolvaliduntil FROM pg_authid WHERE rolcanlogin ORDER BY 2;
  rolname   |       hash       |     rolvaliduntil
------------+------------------+------------------------
 legacy_etl | MD5 (deprecated) |
 app_rw     | SCRAM            | 2026-12-21 00:00:00+00
 grafana    | SCRAM            | 2027-03-01 00:00:00+00
(3 rows)

postgres=# ALTER SYSTEM SET password_expiration_warning_threshold = '7d';
ALTER SYSTEM

$ psql "host=pg19-a dbname=shop user=app_rw"
WARNING:  password for role "app_rw" will expire in 4 days
HINT:  Change the password with ALTER ROLE or \\password before 2026-12-21 00:00:00+00.
psql (19.1)
SSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off, ALPN: postgresql)

$ psql "host=pg19-a dbname=shop user=legacy_etl"
WARNING:  authenticated with an MD5-encrypted password
DETAIL:  MD5 password support is deprecated and will be removed in a future release of PostgreSQL.`,
      dbaNotes: {
        productionTip:
          'Use channel_binding=require in client connection strings with SCRAM over TLS to defeat man-in-the-middle proxies, and rotate application passwords with overlapping dual roles or an IdP-backed OAuth flow.',
        pitfallWarning:
          'Changing password_encryption does not rehash existing passwords — every MD5 user must set a new password. Very old drivers (pre-2018 JDBC, some ODBC) do not support SCRAM; upgrade them first.',
        keyParameters: [
          { name: 'password_expiration_warning_threshold', defaultVal: '7d', recommendedVal: '7–14d', description: 'PG 19: window before VALID UNTIL during which logins emit a warning.' },
          { name: 'md5_password_warnings', defaultVal: 'on', recommendedVal: 'on', description: 'PG 18+: warn when MD5 passwords are set or used.' },
          { name: 'scram_iterations', defaultVal: '4096', recommendedVal: '4096–10000', description: 'PBKDF2 iterations for new SCRAM verifiers (PG 16+).' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'OAuth 2.0 Validator Modules & TLS SNI Multi-Host Routing via pg_hosts.conf',
      summary:
        'PG 18 introduced OAuth 2.0 bearer-token authentication: pg_hba method oauth plus a validator module that checks tokens from your identity provider. PostgreSQL 19 adds TLS Server Name Indication support: pg_hosts.conf maps the host name the client asked for to a certificate/key pair, so one server (or one IP behind a load balancer) can serve billing.db.corp and crm.db.corp with proper certificates and verify-full on both.',
      isPg19New: true,
      pg19DeltaNote:
        'In PG 16–18 a server had exactly one ssl_cert_file/ssl_key_file. Hosting several DNS names required a SAN certificate listing all names (re-issued for every new tenant) or a TLS-terminating proxy. PG 19 reads pg_hosts.conf and selects the certificate based on SNI at handshake time.',
      diagram: diagram({
        nodes: pickNodes(N, { tls: 'active', tls2: 'active', hosts: 'active', certA: 'healthy', certB: 'healthy', oauth: 'standby' }),
        edges: [
          edge('tls', 'hosts', { label: 'SNI billing', tone: 'cyan', animated: true, isPg19: true }),
          edge('tls2', 'hosts', { label: 'SNI crm', tone: 'cyan', animated: true, isPg19: true }),
          edge('hosts', 'certA', { tone: 'emerald', isPg19: true }),
          edge('hosts', 'certB', { tone: 'emerald', isPg19: true }),
          edge('hosts', 'oauth', { label: 'then auth', tone: 'violet', dashed: true }),
        ],
        packets: [
          packet('Query', 'tls', 'hosts', 'ClientHello', { duration: 1.3, isPg19: true }),
          packet('Lock', 'hosts', 'certA', 'cert', { delay: 0.6, duration: 1.3, isPg19: true }),
          packet('Lock', 'hosts', 'certB', 'cert', { delay: 1.1, duration: 1.3, isPg19: true }),
        ],
        callouts: [callout(560, 380, 'One endpoint, many verified host names.', 'pg19', 200)],
      }),
      cliCommand: {
        language: 'conf',
        label: 'pg_hosts.conf (PG 19) + OAuth settings',
        code: `# pg_hosts.conf — hostname        cert file                     key file                     CA file
billing.db.corp    /etc/pg/tls/billing.crt     /etc/pg/tls/billing.key     /etc/pg/tls/ca.crt
crm.db.corp        /etc/pg/tls/crm.crt         /etc/pg/tls/crm.key         /etc/pg/tls/ca.crt
*                  /etc/pg/tls/default.crt     /etc/pg/tls/default.key     /etc/pg/tls/ca.crt

# postgresql.conf
ssl = on
oauth_validator_libraries = 'corp_oidc_validator'`,
      },
      terminalOutput: `$ psql -c "SELECT pg_reload_conf();"
 pg_reload_conf
----------------
 t
(1 row)

$ openssl s_client -connect 10.4.0.10:5432 -starttls postgres -servername crm.db.corp </dev/null 2>/dev/null | grep subject=
subject=CN = crm.db.corp

$ psql "host=billing.db.corp dbname=billing sslmode=verify-full sslrootcert=/etc/ssl/corp-ca.crt"
psql (19.1)
SSL connection (protocol: TLSv1.3, cipher: TLS_AES_256_GCM_SHA384, compression: off, ALPN: postgresql)

$ psql "host=crm.db.corp dbname=crm oauth_issuer=https://idp.corp oauth_client_id=psql-cli"
Visit https://idp.corp/device and enter the code: QXTR-8812
psql (19.1)
crm=>`,
      dbaNotes: {
        productionTip:
          'Use sslmode=verify-full in every client connection string; with SNI each tenant can get its own short-lived certificate from ACME/internal PKI and be rotated with a simple reload.',
        pitfallWarning:
          'OAuth validator modules run inside the server: only install vetted modules, keep them updated, and restrict which roles may use oauth in pg_hba.conf (map IdP identities with pg_ident.conf).',
        keyParameters: [
          { name: 'ssl_min_protocol_version', defaultVal: 'TLSv1.2', recommendedVal: 'TLSv1.3', description: 'Oldest TLS version accepted.' },
          { name: 'oauth_validator_libraries', defaultVal: "''", recommendedVal: 'vetted module', description: 'PG 18+: validator modules for OAuth bearer tokens.' },
          { name: 'sslsni (libpq)', defaultVal: '1', recommendedVal: '1', description: 'Client sends the host name via SNI — required for PG 19 pg_hosts.conf routing.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'pg_dump Parallel Directory Format vs. pg_basebackup Physical Streaming Backup',
      summary:
        'pg_dump produces a logical, consistent snapshot of one database (in REPEATABLE READ): portable across versions and selective on restore, but restore re-inserts data and rebuilds indexes, and it cannot do point-in-time recovery. pg_basebackup copies the whole cluster physically while it runs, plus the WAL needed to make it consistent: restore is a file copy, and with archived WAL you can replay to any point in time.',
      diagram: diagram({
        nodes: pickNodes(N, { db: 'primary', dump: 'active', dumpdir: 'healthy', bb: 'active', bbdir: 'healthy' }),
        edges: [
          edge('db', 'dump', { label: 'SQL COPY ×8', tone: 'cyan', animated: true }),
          edge('dump', 'dumpdir', { tone: 'cyan' }),
          edge('db', 'bb', { label: 'replication protocol', tone: 'emerald', animated: true }),
          edge('bb', 'bbdir', { tone: 'emerald' }),
        ],
        packets: [
          packet('Row', 'db', 'dump', 'COPY', { duration: 1.4 }),
          packet('Backup', 'db', 'bb', 'files', { delay: 0.4, duration: 1.4 }),
          packet('WAL', 'db', 'bb', 'WAL', { delay: 1, duration: 1.4 }),
        ],
        callouts: [callout(20, 380, 'Use both: physical for DR/PITR, logical for migrations & single-table restores.', 'info', 280)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Parallel logical dump vs. physical base backup',
        code: `# Logical: parallel directory format, 8 jobs
pg_dump -h pg19-a -d shop -Fd -j 8 -Z zstd:3 -f /backup/shop_$(date +%F)
pg_restore -l /backup/shop_2026-12-16 | head -5

# Physical: compressed tar with streamed WAL + manifest
pg_basebackup -h pg19-a -U replicator -D /backup/base_$(date +%F) \\
  -Ft -X stream --compress=server-zstd:5 -c fast -P
pg_verifybackup -F t /backup/base_2026-12-16`,
      },
      terminalOutput: `$ time pg_dump -h pg19-a -d shop -Fd -j 8 -Z zstd:3 -f /backup/shop_2026-12-16
real    41m12.880s
$ pg_restore -l /backup/shop_2026-12-16 | head -5
;
; Archive created at 2026-12-16 02:00:03 UTC
;     dbname: shop
;     TOC Entries: 8812
;     Dump Version: 1.16-0

$ pg_basebackup -h pg19-a -U replicator -D /backup/base_2026-12-16 -Ft -X stream --compress=server-zstd:5 -c fast -P
2201338810/2201338810 kB (100%), 1/1 tablespace
$ pg_verifybackup -F t /backup/base_2026-12-16
backup successfully verified`,
      dbaNotes: {
        productionTip:
          'Use pg_basebackup --incremental (PG 17+) with pg_combinebackup for large clusters, or a dedicated tool like pgBackRest (Module 11). Always run pg_verifybackup and periodically perform full restore drills.',
        pitfallWarning:
          'pg_dump does not include roles or tablespaces (use pg_dumpall --globals-only), and a long pg_dump holds a snapshot that blocks VACUUM cleanup for its whole duration — dump from a replica if possible.',
        keyParameters: [
          { name: 'pg_dump -j', defaultVal: '1', recommendedVal: 'CPU cores / 2', description: 'Parallel jobs (directory format only).' },
          { name: 'summarize_wal', defaultVal: 'off', recommendedVal: 'on for incremental', description: 'Required for pg_basebackup --incremental (PG 17+).' },
          { name: 'max_wal_senders', defaultVal: '10', recommendedVal: '≥ standbys + 2 backups', description: 'pg_basebackup -X stream uses two replication connections.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'pg_upgrade --link Hard-Link In-Place Major Upgrade & Doubled max_locks_per_transaction = 128',
      summary:
        'pg_upgrade migrates a cluster between major versions without dumping data: it restores only the schema into a freshly initialized PG 19 cluster, then hard-links every relation file (--link), so a multi-TB upgrade takes minutes. The schema restore holds a lock per object in one transaction — the reason clusters with tens of thousands of tables/partitions used to fail. PostgreSQL 19 doubles the default max_locks_per_transaction to 128.',
      isPg19New: true,
      pg19DeltaNote:
        'With the PG 16–18 default of 64, the shared lock table (max_locks_per_transaction × (max_connections + max_prepared_transactions)) was often too small for pg_upgrade/pg_dump on heavily partitioned schemas, producing "out of shared memory — increase max_locks_per_transaction" mid-upgrade. PG 19 starts at 128, so most large schemas upgrade without tuning; PG 18 already preserved optimizer statistics across pg_upgrade and added --swap mode.',
      diagram: diagram({
        nodes: pickNodes(N, { old: 'standby', pgup: 'active', newd: 'primary', locks: 'active', inode: 'active' }),
        edges: [
          edge('old', 'pgup', { label: 'schema dump', tone: 'cyan', animated: true }),
          edge('pgup', 'newd', { label: 'restore schema', tone: 'cyan' }),
          edge('old', 'inode', { label: 'link()', tone: 'emerald', dashed: true }),
          edge('newd', 'inode', { label: 'link()', tone: 'emerald', dashed: true }),
          edge('locks', 'pgup', { label: '1 lock / object', tone: 'violet', isPg19: true }),
        ],
        packets: [
          packet('Query', 'old', 'pgup', 'DDL', { duration: 1.3 }),
          packet('Backup', 'pgup', 'newd', 'catalog', { delay: 0.6, duration: 1.3 }),
          packet('Lock', 'locks', 'pgup', '128', { delay: 1, duration: 1.3, isPg19: true }),
        ],
        callouts: [callout(20, 220, '2.1 TB upgraded in 4 min with --link.', 'success', 180)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Check, then upgrade with hard links',
        code: `sudo systemctl stop postgresql-18
/usr/pgsql-19/bin/initdb -D /pg/19/data --locale-provider=builtin --locale=C.UTF-8 -k

/usr/pgsql-19/bin/pg_upgrade \\
  -b /usr/pgsql-18/bin -B /usr/pgsql-19/bin \\
  -d /pg/18/data -D /pg/19/data \\
  --link --jobs=8 --check

/usr/pgsql-19/bin/pg_upgrade -b /usr/pgsql-18/bin -B /usr/pgsql-19/bin \\
  -d /pg/18/data -D /pg/19/data --link --jobs=8`,
      },
      terminalOutput: `Performing Consistency Checks
-----------------------------
Checking cluster versions                                     ok
Checking database connection settings                         ok
Checking for prepared transactions                            ok
Checking for contrib/isn with bigint-passing mismatch         ok
Checking for valid logical replication slots                  ok
Checking data type usage                                      ok

*Clusters are compatible*

Performing Upgrade
------------------
Setting locale and encoding for new cluster                   ok
Analyzing all rows in the new cluster                         ok
Restoring database schemas in the new cluster                 ok   (48212 relations)
Adding ".old" suffix to old global/pg_control                 ok
Linking user relation files                                   ok
Restoring statistics                                          ok
Setting next OID for new cluster                              ok
Sync data directory to disk                                   ok

Upgrade Complete
----------------
real    3m58.102s`,
      dbaNotes: {
        productionTip:
          'Run --check days ahead, take a verified physical backup right before, and keep a standby on the old version until the new cluster is validated: with --link, the old cluster cannot be started once the new one has run.',
        pitfallWarning:
          'Extensions must be installed for PG 19 on the server before pg_upgrade, and physical standbys must be rebuilt or upgraded with the rsync --size-only procedure from the docs — they cannot just follow the upgraded primary.',
        keyParameters: [
          { name: 'max_locks_per_transaction', defaultVal: '128 (was 64)', recommendedVal: '256 for >50k relations', description: 'PG 19 doubled default; sizing for the shared lock table.' },
          { name: 'pg_upgrade --jobs', defaultVal: '1', recommendedVal: 'CPU cores', description: 'Parallel schema restore and linking across databases/tablespaces.' },
          { name: 'pg_upgrade transfer mode', defaultVal: '--copy', recommendedVal: '--link / --clone / --swap', description: 'How relation files reach the new cluster.' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'Post-Upgrade vacuumdb --analyze-in-stages & Checksum Verification',
      summary:
        'Right after the upgrade, run vacuumdb --analyze-in-stages to build statistics quickly in three passes (PG 18+ pg_upgrade already restores most stats; --missing-stats-only fills the gaps such as extended statistics). Then verify integrity: pg_amcheck checks heap and B-tree structure, and with checksums enabled any corrupted page surfaces immediately — before users rely on the new cluster.',
      diagram: diagram({
        nodes: pickNodes(N, { vdb: 'active', st1: 'healthy', st2: 'active', st3: 'idle', ck: 'active', nc: 'primary' }),
        edges: [
          edge('vdb', 'st1', { tone: 'emerald' }),
          edge('st1', 'st2', { tone: 'emerald', animated: true }),
          edge('st2', 'st3', { tone: 'neutral', dashed: true }),
          edge('st3', 'nc', { label: 'good plans', tone: 'emerald' }),
          edge('ck', 'nc', { label: 'verify', tone: 'cyan', animated: true }),
        ],
        packets: [
          packet('Metric', 'vdb', 'st1', 'target 1', { duration: 1.2 }),
          packet('Metric', 'st1', 'st2', 'target 10', { delay: 0.6, duration: 1.2 }),
          packet('Checkpoint', 'ck', 'nc', 'amcheck', { delay: 1.1, duration: 1.4 }),
        ],
        callouts: [callout(560, 330, 'Open traffic after stage 1–2; stage 3 can finish under load.', 'info', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Post-upgrade statistics and integrity checks',
        code: `sudo systemctl start postgresql-19

vacuumdb --all --analyze-in-stages --missing-stats-only --jobs=8

pg_amcheck --all --jobs=8 --heapallindexed --progress

psql -c "SHOW data_checksums;" -c "SELECT datname, checksum_failures FROM pg_stat_database WHERE checksum_failures > 0;"

./delete_old_cluster.sh   # only after validation + new backup`,
      },
      terminalOutput: `$ vacuumdb --all --analyze-in-stages --missing-stats-only --jobs=8
vacuumdb: processing database "shop": Generating minimal optimizer statistics (1 target)
vacuumdb: processing database "shop": Generating medium optimizer statistics (10 targets)
vacuumdb: processing database "shop": Generating default (full) optimizer statistics

$ pg_amcheck --all --jobs=8 --heapallindexed --progress
48212/48212 relations (100%), 268812044/268812044 pages (100%)

$ psql -c "SHOW data_checksums;" -c "SELECT datname, checksum_failures FROM pg_stat_database WHERE checksum_failures > 0;"
 data_checksums
----------------
 on
(1 row)

 datname | checksum_failures
---------+-------------------
(0 rows)`,
      dbaNotes: {
        productionTip:
          'Reset pg_stat_statements after the upgrade and compare top queries against a pre-upgrade baseline over the first day; use pg_plan_advice (Module 4) to pin any regressed critical query while you investigate.',
        pitfallWarning:
          'Do not run delete_old_cluster.sh until you have a fresh backup of the new cluster — it is your only rollback path besides a standby still on the old version.',
        keyParameters: [
          { name: 'vacuumdb --missing-stats-only', defaultVal: 'n/a', recommendedVal: 'use after PG 18+ upgrades', description: 'Analyze only relations/columns lacking statistics.' },
          { name: 'pg_amcheck --heapallindexed', defaultVal: 'off', recommendedVal: 'on (slower, thorough)', description: 'Verifies every heap tuple has a matching index entry.' },
          { name: 'checksum_failures (pg_stat_database)', defaultVal: '0', recommendedVal: 'alert on > 0', description: 'Counter of detected page checksum failures.' },
        ],
      },
    },
  ],
};
