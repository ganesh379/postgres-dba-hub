import type { DbaModule } from '../../types/curriculum';
import { callout, cells, diagram, edge, packet, pickNodes } from '../builders';
import type { NodeCatalog } from '../builders';

const N: NodeCatalog = {
  pg: { label: 'PG 19 primary', sublabel: '2.1 TB · stanza main', x: 120, y: 200, w: 170, h: 60, tooltip: 'Database host with pgBackRest installed; backups can also be taken from a standby with --backup-standby.' },
  pbr: { label: 'pgBackRest', sublabel: '--process-max=4', x: 380, y: 200, w: 170, h: 60, tooltip: 'Backup orchestrator: parallel compression, checksum validation of every page, manifest, encryption, resume of interrupted backups.' },
  w1: { label: 'worker 1', sublabel: 'zst', x: 380, y: 60, w: 110, tooltip: 'Parallel process compressing and uploading files.' },
  w2: { label: 'worker 2', sublabel: 'zst', x: 380, y: 340, w: 110, tooltip: 'Parallel process.' },
  repo: { label: 'repo1: S3 bucket', sublabel: 's3://pg-backups/main', x: 660, y: 200, w: 180, h: 66, kind: 'storage', tooltip: 'Backup repository (S3, GCS, Azure, NFS, SFTP). Holds backup sets, manifests and the WAL archive, optionally encrypted with AES-256.', cells: cells('live', 6, 'empty', 4) },
  full: { label: 'full (Sun)', sublabel: '2.1 TB → 640 GB zst', x: 200, y: 110, w: 180, h: 62, kind: 'storage', tooltip: 'Complete copy of all files. Base of the chain.', cells: cells('live', 10) },
  diff: { label: 'diff (Wed)', sublabel: 'changed since full', x: 420, y: 110, w: 170, h: 62, kind: 'storage', tooltip: 'Files changed since the last full. Restore needs full + this diff.', cells: cells('new', 4, 'empty', 6) },
  incr: { label: 'incr (Thu)', sublabel: 'changed since last backup', x: 640, y: 110, w: 180, h: 62, kind: 'storage', tooltip: 'Files changed since the previous backup of any type. Smallest, but restore needs the whole chain.', cells: cells('new', 2, 'empty', 8) },
  blk: { label: 'block incremental', sublabel: 'repo-block = y', x: 420, y: 310, w: 190, h: 62, kind: 'memory', tooltip: 'pgBackRest 2.46+: stores only changed blocks of large files (block maps), shrinking incrementals of huge tables with sparse updates.', cells: cells('clean', 7, 'new', 3) },
  wal: { label: 'pg_wal', sublabel: 'segment ready', x: 120, y: 200, w: 150, h: 60, kind: 'storage', tooltip: 'Completed 16MB segments are marked .ready in archive_status for the archiver.' },
  arch: { label: 'archiver', sublabel: 'archive_command', x: 330, y: 90, w: 160, tooltip: 'PostgreSQL archiver process calls archive_command (or archive_library) once per segment.' },
  spool: { label: 'async spool', sublabel: 'archive-push-queue-max', x: 330, y: 310, w: 180, h: 62, kind: 'memory', tooltip: 'With archive-async=y pgBackRest acknowledges quickly and pushes many segments in parallel from a local spool.', cells: cells('dirty', 5, 'empty', 5) },
  walrepo: { label: 'WAL archive', sublabel: 'lz4 · 16MB→3MB', x: 640, y: 200, w: 180, h: 66, kind: 'storage', tooltip: 'Compressed WAL segments; the source of truth for PITR and for standbys that fall behind.', cells: cells('live', 8, 'empty', 2) },
  cfg: { label: 'retention policy', sublabel: 'full=4 · diff=6', x: 140, y: 80, w: 170, kind: 'config', tooltip: 'repo1-retention-full keeps N full backups (and their dependent diff/incr). WAL needed by the oldest retained backup is kept.' },
  b1: { label: 'full #1', sublabel: 'expired', x: 140, y: 250, w: 120, h: 56, kind: 'storage', tooltip: 'Oldest backup beyond the retention count: removed with its dependent backups and the WAL only it needed.' },
  b2: { label: 'full #2', sublabel: 'kept', x: 300, y: 250, w: 120, h: 56, kind: 'storage', tooltip: 'Retained.' },
  b3: { label: 'full #3', sublabel: 'kept', x: 460, y: 250, w: 120, h: 56, kind: 'storage', tooltip: 'Retained.' },
  b4: { label: 'full #4', sublabel: 'kept', x: 620, y: 250, w: 120, h: 56, kind: 'storage', tooltip: 'Retained.' },
  b5: { label: 'full #5', sublabel: 'new', x: 620, y: 360, w: 120, h: 56, kind: 'storage', tooltip: 'New backup that pushes the window forward and triggers expiry.' },
  exp: { label: 'expire', sublabel: 'after backup', x: 380, y: 80, w: 140, tooltip: 'pgBackRest runs expire automatically after each successful backup.' },
  tgt: { label: 'restore target', sublabel: '--target-time 14:59:00', x: 120, y: 80, w: 200, kind: 'config', tooltip: 'PITR target just before the accidental DROP TABLE at 15:00:12.' },
  base: { label: 'base backup', sublabel: 'full + diff (02:00)', x: 120, y: 240, w: 170, h: 62, kind: 'storage', tooltip: 'Latest backup set taken before the target time.', cells: cells('live', 10) },
  replay: { label: 'startup replay', sublabel: 'restore_command', x: 400, y: 240, w: 170, tooltip: 'Recovery fetches each needed WAL segment from the archive and replays until the target, then pauses or promotes.' },
  newpg: { label: 'restored cluster', sublabel: 'TL 9 · 14:59:00', x: 660, y: 240, w: 170, h: 60, tooltip: 'Cluster recovered to the target, promoted onto a new timeline.' },
  walrepo2: { label: 'WAL archive', sublabel: '02:00 → 14:59', x: 400, y: 80, w: 170, h: 56, kind: 'storage', tooltip: 'Archived WAL between the backup and the target.' },
  wg: { label: 'WAL-G', sublabel: 'backup-push / wal-push', x: 380, y: 200, w: 180, h: 60, tooltip: 'Go-based archival tool: streaming compressed/encrypted backups to object storage, delta backups by page LSN, parallel WAL fetch with prefetch.' },
  gcs: { label: 'object storage', sublabel: 'gs://pg-walg/prod', x: 660, y: 200, w: 180, h: 66, kind: 'storage', tooltip: 'Backup and WAL storage. WAL-G stores base backups as tar partitions with a sentinel JSON.', cells: cells('live', 7, 'empty', 3) },
  delta: { label: 'delta backup', sublabel: 'pages with LSN > base', x: 380, y: 360, w: 200, h: 56, kind: 'memory', tooltip: 'WAL-G delta backups read page LSNs and include only pages changed since the referenced base backup.', cells: cells('new', 3, 'clean', 7) },
  verify: { label: 'verify', sublabel: 'wal-verify integrity timeline', x: 660, y: 360, w: 200, kind: 'config', tooltip: 'Checks there are no gaps in the archived WAL and the timeline history is consistent.' },
};

export const mod11: DbaModule = {
  id: 'mod11',
  slug: 'pgbackrest-walg-pitr',
  part: 'ecosystem',
  number: 11,
  title: 'Enterprise Backup & Point-In-Time Recovery (pgBackRest & WAL-G)',
  subtitle: 'Parallel backups to object storage, full/diff/incremental chains, asynchronous WAL archiving, retention, PITR and WAL-G delta backups.',
  docsReference: 'pgBackRest 2.5x user guide · WAL-G docs · PG Docs Ch. 25.3',
  pg19Highlights: [],
  steps: [
    {
      stepNumber: 1,
      title: 'pgBackRest Multi-Process Parallel Backup (--process-max=4) to S3/NFS Repository',
      summary:
        'pgBackRest copies the data directory with several worker processes in parallel, compressing (zstd/lz4) and checksumming every file, validating page checksums on the fly, and writing a manifest so restores and resumes know exactly what each backup contains. It coordinates with PostgreSQL via pg_backup_start/stop and ensures the WAL required for consistency is archived before declaring success.',
      diagram: diagram({
        nodes: pickNodes(N, { pg: 'primary', pbr: 'active', w1: 'active', w2: 'active', repo: 'healthy' }),
        edges: [
          edge('pg', 'pbr', { label: 'pg_backup_start', tone: 'cyan' }),
          edge('pbr', 'w1', { tone: 'emerald' }),
          edge('pbr', 'w2', { tone: 'emerald' }),
          edge('w1', 'repo', { label: 'zst + sha1', tone: 'emerald', animated: true }),
          edge('w2', 'repo', { tone: 'emerald', animated: true }),
          edge('pbr', 'repo', { label: 'manifest', tone: 'violet', dashed: true }),
        ],
        packets: [
          packet('Backup', 'w1', 'repo', 'base/16384/…', { duration: 1.6 }),
          packet('Backup', 'w2', 'repo', 'base/16384/…', { delay: 0.5, duration: 1.6 }),
          packet('Backup', 'pg', 'pbr', 'files', { delay: 0.2, duration: 1.2 }),
        ],
        callouts: [callout(20, 380, 'Throughput scales with process-max until network or repo is saturated.', 'info', 260)],
      }),
      cliCommand: {
        language: 'conf',
        label: '/etc/pgbackrest/pgbackrest.conf',
        code: `[global]
repo1-type=s3
repo1-s3-bucket=pg-backups
repo1-s3-endpoint=s3.eu-west-1.amazonaws.com
repo1-s3-region=eu-west-1
repo1-path=/main
repo1-cipher-type=aes-256-cbc
repo1-retention-full=4
repo1-bundle=y
repo1-block=y
process-max=4
compress-type=zst
compress-level=3
start-fast=y
archive-async=y
spool-path=/var/spool/pgbackrest

[main]
pg1-path=/var/lib/pgsql/19/data`,
      },
      terminalOutput: `$ sudo -u postgres pgbackrest --stanza=main stanza-create
P00   INFO: stanza-create command begin 2.55.0
P00   INFO: stanza-create for stanza 'main' on repo1
P00   INFO: stanza-create command end: completed successfully (612ms)

$ sudo -u postgres pgbackrest --stanza=main --type=full backup
P00   INFO: backup command begin 2.55.0: --process-max=4 --repo1-type=s3 --stanza=main --type=full
P00   INFO: execute non-exclusive backup start: backup begins after the requested immediate checkpoint completes
P00   INFO: backup start archive = 000000080000001300000012, lsn = 13/12000028
P00   INFO: check archive for prior segment 000000080000001300000011
P00   INFO: execute non-exclusive backup stop and wait for all WAL segments to archive
P00   INFO: backup stop archive = 0000000800000013000000A9, lsn = 13/A9000100
P00   INFO: new backup label = 20261216-020003F
P00   INFO: full backup size = 2.1TB, file total = 41220
P00   INFO: backup command end: completed successfully (1h12m41s)`,
      dbaNotes: {
        productionTip:
          'Take backups from a standby (backup-standby=y) to keep I/O off the primary, and run pgbackrest check daily: it verifies archiving works end to end by forcing a WAL switch and confirming the segment arrives.',
        pitfallWarning:
          'A backup is worthless until restored. Schedule automated restore tests (to a scratch host) and alert on failure — not just on backup failures.',
        keyParameters: [
          { name: 'process-max', defaultVal: '1', recommendedVal: '4–16', description: 'Parallel processes for compression/transfer.' },
          { name: 'compress-type', defaultVal: 'gz', recommendedVal: 'zst (lz4 for CPU-bound)', description: 'Compression algorithm for backup files.' },
          { name: 'repo1-cipher-type', defaultVal: 'none', recommendedVal: 'aes-256-cbc', description: 'Client-side encryption of the repository.' },
        ],
      },
    },
    {
      stepNumber: 2,
      title: 'Full vs. Differential vs. Incremental Block-Level Deltas',
      summary:
        'A full backup copies everything. A differential copies files changed since the last full; an incremental copies files changed since the last backup of any type. Restores need the full plus the chain. With repo-block (block incremental), pgBackRest stores only changed blocks of large files, so a 500 GB table with 1% of pages touched contributes ~5 GB instead of the whole file.',
      diagram: diagram({
        nodes: pickNodes(N, { full: 'healthy', diff: 'active', incr: 'active', blk: 'active', repo: { state: 'healthy', x: 660, y: 330 } }),
        edges: [
          edge('diff', 'full', { label: 'depends on', tone: 'neutral', dashed: true }),
          edge('incr', 'diff', { label: 'depends on', tone: 'neutral', dashed: true }),
          edge('blk', 'repo', { label: 'changed blocks only', tone: 'emerald', animated: true }),
          edge('incr', 'blk', { tone: 'violet' }),
        ],
        packets: [packet('Backup', 'blk', 'repo', '5 GB', { duration: 1.5 }), packet('Backup', 'incr', 'blk', 'block map', { delay: 0.6, duration: 1.3 })],
        callouts: [callout(20, 380, 'Typical schedule: weekly full, daily diff, hourly incr.', 'info', 260)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Take a differential and an incremental backup',
        code: `sudo -u postgres pgbackrest --stanza=main --type=diff backup
sudo -u postgres pgbackrest --stanza=main --type=incr backup
sudo -u postgres pgbackrest --stanza=main info`,
      },
      terminalOutput: `$ sudo -u postgres pgbackrest --stanza=main info
stanza: main
    status: ok
    cipher: aes-256-cbc

    db (current)
        wal archive min/max (19): 000000080000001300000012/000000080000001A0000004F

        full backup: 20261213-020003F
            timestamp start/stop: 2026-12-13 02:00:03+00 / 2026-12-13 03:12:44+00
            database size: 2.1TB, database backup size: 2.1TB
            repo1: backup size: 640.2GB

        diff backup: 20261213-020003F_20261216-020001D
            timestamp start/stop: 2026-12-16 02:00:01+00 / 2026-12-16 02:21:10+00
            database size: 2.1TB, database backup size: 142.8GB
            repo1: backup size: 39.1GB
            backup reference total: 1 full

        incr backup: 20261213-020003F_20261216-120002I
            timestamp start/stop: 2026-12-16 12:00:02+00 / 2026-12-16 12:03:51+00
            database size: 2.1TB, database backup size: 18.4GB
            repo1: backup size: 4.9GB
            backup reference total: 1 full, 1 diff`,
      dbaNotes: {
        productionTip:
          'Enable repo-bundle=y with repo-block=y: bundling small files reduces object-store request costs, and block incremental dramatically shrinks backups of large, sparsely updated tables.',
        pitfallWarning:
          'Long incremental chains increase restore time and the blast radius of one corrupt backup. Cap the chain with regular diffs/fulls and verify backups with pgbackrest verify.',
        keyParameters: [
          { name: 'repo1-block', defaultVal: 'n', recommendedVal: 'y', description: 'Block-level incremental backups (requires repo-bundle).' },
          { name: 'repo1-bundle', defaultVal: 'n', recommendedVal: 'y', description: 'Combine small files into bundles.' },
          { name: 'repo1-retention-diff', defaultVal: 'unset', recommendedVal: '6–7', description: 'Number of differential backups to keep.' },
        ],
      },
    },
    {
      stepNumber: 3,
      title: 'Asynchronous archive_command Pushing Compressed WAL Segments (zstd/lz4)',
      summary:
        'Continuous archiving makes PITR possible: each completed 16 MB WAL segment is handed to archive_command. Synchronous archiving of one segment at a time cannot keep up with busy clusters, so pgBackRest’s archive-async mode spools segments locally and pushes many in parallel, compressing with lz4/zstd. If archiving fails, .ready files accumulate and pg_wal grows — this must be alerted on.',
      diagram: diagram({
        nodes: pickNodes(N, { wal: 'active', arch: 'active', spool: 'dirty', walrepo: 'healthy' }),
        edges: [
          edge('wal', 'arch', { label: '.ready', tone: 'amber', animated: true }),
          edge('arch', 'spool', { label: 'archive-push (async)', tone: 'cyan' }),
          edge('spool', 'walrepo', { label: 'parallel lz4', tone: 'emerald', animated: true }),
          edge('arch', 'walrepo', { tone: 'neutral', dashed: true }),
        ],
        packets: [
          packet('WAL', 'wal', 'arch', 'seg 4F', { duration: 1.2 }),
          packet('WAL', 'spool', 'walrepo', 'seg 4D', { delay: 0.4, duration: 1.4 }),
          packet('WAL', 'spool', 'walrepo', 'seg 4E', { delay: 0.9, duration: 1.4 }),
        ],
        callouts: [callout(560, 330, 'Alert: pg_stat_archiver.failed_count rising or .ready > 50.', 'warn', 220)],
      }),
      cliCommand: {
        language: 'conf',
        label: 'postgresql.conf archiving settings',
        code: `archive_mode = on
archive_command = 'pgbackrest --stanza=main archive-push %p'
archive_timeout = 60            # force a segment switch at least every minute
restore_command = 'pgbackrest --stanza=main archive-get %f "%p"'
# pgbackrest.conf: archive-async=y, archive-push-queue-max=200GB, process-max=4`,
      },
      terminalOutput: `$ psql -c "SELECT archived_count, last_archived_wal, last_archived_time, failed_count, last_failed_wal FROM pg_stat_archiver;"
 archived_count |    last_archived_wal     |      last_archived_time       | failed_count | last_failed_wal
----------------+--------------------------+-------------------------------+--------------+-----------------
         812204 | 000000080000001A0000004E | 2026-12-16 20:11:02.418+00    |            0 |
(1 row)

$ ls /var/lib/pgsql/19/data/pg_wal/archive_status/ | grep -c ready
2

$ sudo -u postgres pgbackrest --stanza=main check
P00   INFO: check command begin 2.55.0
P00   INFO: check repo1 configuration (primary)
P00   INFO: check repo1 archive for WAL (primary)
P00   INFO: WAL segment 000000080000001A0000004F successfully archived to '/main/archive/main/19-1/...' on repo1
P00   INFO: check command end: completed successfully (1204ms)`,
      dbaNotes: {
        productionTip:
          'Set archive-push-queue-max: if the repository is unreachable for long, pgBackRest drops WAL (breaking PITR for that window) instead of filling pg_wal and crashing the primary — then alerts you. Availability beats a full disk.',
        pitfallWarning:
          'archive_command must return non-zero on failure and must never overwrite an existing segment with different content. Never use plain cp to NFS without fsync — partially written segments corrupt PITR.',
        keyParameters: [
          { name: 'archive_mode', defaultVal: 'off', recommendedVal: 'on', description: 'Enable WAL archiving (restart required).' },
          { name: 'archive_timeout', defaultVal: '0', recommendedVal: '60s', description: 'Bounds data loss window for low-traffic clusters.' },
          { name: 'archive-push-queue-max', defaultVal: 'unset', recommendedVal: '50% of pg_wal volume', description: 'Max spool size before pgBackRest drops WAL to protect the primary.' },
        ],
      },
    },
    {
      stepNumber: 4,
      title: 'Retention Policies (repo1-retention-full) & Automated Backup Expiry',
      summary:
        'Retention is defined in backups, not days: repo1-retention-full = 4 keeps four full backups and everything depending on them. After each successful backup pgBackRest runs expire: the oldest full and its diffs/incrs are removed, and WAL segments older than the oldest retained backup’s start are deleted (unless archive retention is configured differently). Your PITR window is therefore "back to the oldest retained full".',
      diagram: diagram({
        nodes: pickNodes(N, { cfg: 'active', exp: 'active', b1: 'failed', b2: 'healthy', b3: 'healthy', b4: 'healthy', b5: 'active' }),
        edges: [
          edge('cfg', 'exp', { label: 'keep 4 full', tone: 'violet' }),
          edge('exp', 'b1', { label: 'remove + WAL', tone: 'rose', dashed: true }),
          edge('b5', 'b4', { label: 'newest', tone: 'emerald', dashed: true }),
        ],
        packets: [packet('Checkpoint', 'exp', 'b1', 'expire', { duration: 1.4 }), packet('Backup', 'b5', 'b4', 'window →', { delay: 0.6, duration: 1.4 })],
        callouts: [callout(20, 380, 'Weekly fulls × 4 = ~28-day PITR window.', 'info', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Run and inspect expiry',
        code: `sudo -u postgres pgbackrest --stanza=main --type=full backup   # triggers expire
sudo -u postgres pgbackrest --stanza=main expire --dry-run
sudo -u postgres pgbackrest --stanza=main info --output=json | jq '.[0].backup | map(.label)'`,
      },
      terminalOutput: `P00   INFO: expire command begin 2.55.0: --repo1-retention-full=4 --stanza=main
P00   INFO: repo1: expire full backup set 20261115-020002F, 20261115-020002F_20261118-020001D, 20261115-020002F_20261119-120003I
P00   INFO: repo1: remove expired backup 20261115-020002F_20261119-120003I
P00   INFO: repo1: remove expired backup 20261115-020002F_20261118-020001D
P00   INFO: repo1: remove expired backup 20261115-020002F
P00   INFO: repo1: 19-1 remove archive, start = 000000070000000E00000001, stop = 000000070000000F000000C2
P00   INFO: expire command end: completed successfully (8412ms)

$ sudo -u postgres pgbackrest --stanza=main info --output=json | jq '.[0].backup | map(.label)'
[
  "20261122-020002F",
  "20261129-020003F",
  "20261206-020001F",
  "20261213-020003F"
]`,
      dbaNotes: {
        productionTip:
          'Use two repositories (repo1 local/NFS for fast restores with short retention, repo2 S3 in another region with long retention and object lock / immutability) to cover both speed and ransomware resilience.',
        pitfallWarning:
          'Time-based retention (repo1-retention-full-type=time) and manual deletion of objects in the bucket can silently break chains. Only remove backups through pgBackRest so manifests stay consistent.',
        keyParameters: [
          { name: 'repo1-retention-full', defaultVal: 'unset (warns)', recommendedVal: '2–4', description: 'Number of full backups (or days with -type=time) to keep.' },
          { name: 'repo1-retention-archive', defaultVal: 'follows full', recommendedVal: 'default', description: 'How many backups’ worth of WAL to keep for PITR.' },
          { name: 'repo2-type', defaultVal: 'n/a', recommendedVal: 's3 cross-region', description: 'Second repository for geo-redundancy.' },
        ],
      },
    },
    {
      stepNumber: 5,
      title: 'Point-In-Time Recovery (PITR): Base Backup + WAL Replay to --target-time',
      summary:
        'At 15:00:12 someone runs DROP TABLE invoices. PITR restores the most recent backup taken before the target, then the startup process fetches archived WAL with restore_command and replays it up to recovery_target_time = 14:59:00. With target-action=promote the cluster opens on a new timeline; with pause you can inspect the data first, then promote or move the target.',
      diagram: diagram({
        nodes: pickNodes(N, { tgt: 'active', base: 'healthy', walrepo2: 'healthy', replay: 'active', newpg: 'primary' }),
        edges: [
          edge('base', 'replay', { label: 'restore files', tone: 'cyan', animated: true }),
          edge('walrepo2', 'replay', { label: 'archive-get', tone: 'amber', animated: true }),
          edge('tgt', 'replay', { label: 'stop at 14:59:00', tone: 'violet', dashed: true }),
          edge('replay', 'newpg', { label: 'promote TL 9', tone: 'emerald' }),
        ],
        packets: [
          packet('Backup', 'base', 'replay', 'base', { duration: 1.4 }),
          packet('WAL', 'walrepo2', 'replay', 'seg …', { delay: 0.5, duration: 1.3 }),
          packet('LSN', 'replay', 'newpg', '14:59:00', { delay: 1.2, duration: 1.3 }),
        ],
        callouts: [callout(560, 360, 'Restore to a separate host, then copy the dropped table back.', 'success', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'Restore to just before the accident',
        code: `sudo systemctl stop postgresql-19
sudo -u postgres pgbackrest --stanza=main --delta \\
  --type=time "--target=2026-12-16 14:59:00+00" \\
  --target-action=promote --process-max=8 restore
sudo systemctl start postgresql-19
tail -n 6 /var/lib/pgsql/19/data/log/postgresql-Wed.log`,
      },
      terminalOutput: `P00   INFO: restore command begin 2.55.0: --delta --process-max=8 --stanza=main --target="2026-12-16 14:59:00+00" --target-action=promote --type=time
P00   INFO: repo1: restore backup set 20261213-020003F_20261216-120002I, recovery will start at 2026-12-16 12:00:02
P00   INFO: remove invalid files/links/paths from '/var/lib/pgsql/19/data'
P00   INFO: write updated /var/lib/pgsql/19/data/postgresql.auto.conf
P00   INFO: restore size = 2.1TB, file total = 41220
P00   INFO: restore command end: completed successfully (18m02s)

LOG:  starting point-in-time recovery to 2026-12-16 14:59:00+00
LOG:  restored log file "000000080000001A00000012" from archive
LOG:  redo starts at 1A/12000028
LOG:  recovery stopping before commit of transaction 99120412, time 2026-12-16 15:00:12.402+00
LOG:  selected new timeline ID: 9
LOG:  database system is ready to accept connections`,
      dbaNotes: {
        productionTip:
          'Find the exact target first: use pg_waldump on archived WAL (or log_statement = ddl logs) to get the LSN/xid of the destructive transaction and use --type=xid or --type=lsn with target-exclusive for precision.',
        pitfallWarning:
          'Restoring over production destroys everything after the target. Restore to a separate host or directory (--pg1-path) unless the whole cluster must roll back.',
        keyParameters: [
          { name: 'recovery_target_time / --target', defaultVal: 'unset', recommendedVal: 'just before incident', description: 'Point to stop replay (time, xid, lsn or name).' },
          { name: 'recovery_target_action', defaultVal: 'pause', recommendedVal: 'pause (inspect) then promote', description: 'What to do when the target is reached.' },
          { name: '--delta', defaultVal: 'off', recommendedVal: 'on for in-place restores', description: 'Reuse unchanged files already in the data directory (checksummed).' },
        ],
      },
    },
    {
      stepNumber: 6,
      title: 'WAL-G Streaming Cloud Backup & Delta Fetch Verification',
      summary:
        'WAL-G is a popular alternative for cloud-native setups: backup-push streams the data directory as compressed (lz4/zstd/brotli), optionally encrypted tar partitions directly to S3/GCS/Azure without local staging. Delta backups include only pages whose LSN is newer than the base. wal-push/wal-fetch archive and prefetch WAL in parallel, and wal-verify checks the archive has no gaps.',
      diagram: diagram({
        nodes: pickNodes(N, { pg: 'primary', wg: 'active', gcs: 'healthy', delta: 'active', verify: 'healthy' }),
        edges: [
          edge('pg', 'wg', { label: 'stream files', tone: 'cyan', animated: true }),
          edge('wg', 'gcs', { label: 'tar partitions', tone: 'emerald', animated: true }),
          edge('wg', 'delta', { label: 'LSN > base', tone: 'violet' }),
          edge('gcs', 'verify', { tone: 'cyan', dashed: true }),
        ],
        packets: [
          packet('Backup', 'wg', 'gcs', 'part_001.tar.zst', { duration: 1.5 }),
          packet('WAL', 'pg', 'wg', 'wal-push', { delay: 0.5, duration: 1.2 }),
          packet('Metric', 'gcs', 'verify', 'no gaps', { delay: 1.1, duration: 1.4 }),
        ],
        callouts: [callout(20, 330, 'WALG_DELTA_MAX_STEPS=6: up to 6 deltas between fulls.', 'info', 220)],
      }),
      cliCommand: {
        language: 'bash',
        label: 'WAL-G backup, list and verify',
        code: `export WALG_GS_PREFIX=gs://pg-walg/prod
export WALG_COMPRESSION_METHOD=zstd
export WALG_DELTA_MAX_STEPS=6
export WALG_UPLOAD_CONCURRENCY=8

wal-g backup-push /var/lib/pgsql/19/data
wal-g backup-list --detail
wal-g wal-verify integrity timeline`,
      },
      terminalOutput: `$ wal-g backup-push /var/lib/pgsql/19/data
INFO: 2026/12/16 21:00:01.120412 Doing delta backup from 0/1A2F000028 (base_000000080000001A0000002F)
INFO: 2026/12/16 21:00:01.212044 Starting part 1 ...
INFO: 2026/12/16 21:09:44.881220 Finished writing part 48.
INFO: 2026/12/16 21:09:45.002118 Wrote backup with name base_000000080000001A00000061_D_000000080000001A0000002F

$ wal-g backup-list --detail
name                                                     modified             wal_segment_backup_start start_time           finish_time          hostname    data_dir                 pg_version start_lsn    finish_lsn   is_permanent
base_000000080000001A0000002F                            2026-12-16T02:41:10Z 000000080000001A0000002F 2026-12-16T02:00:02Z 2026-12-16T02:41:09Z pg19-b      /var/lib/pgsql/19/data   190001     1A/2F000028  1A/3100A2F0  false
base_000000080000001A00000061_D_000000080000001A0000002F 2026-12-16T21:09:45Z 000000080000001A00000061 2026-12-16T21:00:01Z 2026-12-16T21:09:44Z pg19-b      /var/lib/pgsql/19/data   190001     1A/61000028  1A/61F01120  false

$ wal-g wal-verify integrity timeline
INFO: 2026/12/16 21:12:02.441210 Current WAL segment: 000000080000001A00000072
[wal-verify] integrity check status: OK
[wal-verify] timeline check status: OK`,
      dbaNotes: {
        productionTip:
          'Pick one tool per cluster and standardize: pgBackRest excels at block-incremental, multi-repo and verification workflows; WAL-G at lightweight, staging-free cloud streaming. Either way, automate monthly full restore drills.',
        pitfallWarning:
          'Delta backups depend on their base: deleting the base (wal-g delete without FIND_FULL) orphans deltas. Use wal-g delete retain FULL n --confirm, and mark important backups permanent.',
        keyParameters: [
          { name: 'WALG_DELTA_MAX_STEPS', defaultVal: '0', recommendedVal: '6', description: 'Number of delta backups allowed between full backups.' },
          { name: 'WALG_UPLOAD_CONCURRENCY', defaultVal: '16', recommendedVal: '8–32', description: 'Parallel upload streams.' },
          { name: 'WALG_PREFETCH_DIR / download concurrency', defaultVal: 'pg_wal/.wal-g/prefetch', recommendedVal: 'fast local disk', description: 'WAL prefetch during recovery for faster replay.' },
        ],
      },
    },
  ],
};
