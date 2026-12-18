export type StorageKind = 'nvme' | 'ebs' | 'hdd';
export type WorkloadKind = 'oltp' | 'mixed' | 'analytics';

export interface SizingInput {
  ramGb: number;
  vcpu: number;
  storage: StorageKind;
  workload: WorkloadKind;
  appConnections: number;
}

export interface SizingResult {
  sharedBuffers: string;
  effectiveCacheSize: string;
  workMem: string;
  maintenanceWorkMem: string;
  autovacuumWorkMem: string;
  ioMethod: 'worker' | 'sync';
  ioMinWorkers: number;
  ioMaxWorkers: number;
  effectiveIoConcurrency: number;
  randomPageCost: number;
  maxWalSize: string;
  minWalSize: string;
  walBuffers: string;
  checkpointCompletionTarget: number;
  autovacuumMaxWorkers: number;
  autovacuumVacuumCostLimit: number;
  pgBouncerPoolSize: number;
  pgMaxConnections: number;
  ramBreakdown: {
    sharedBuffersGb: number;
    osCacheEstGb: number;
    workAndMaintenanceGb: number;
  };
}

function formatMemMb(mb: number): string {
  if (mb >= 1024 && mb % 1024 === 0) return `${mb / 1024}GB`;
  if (mb >= 1024) return `${Math.round((mb / 1024) * 10) / 10}GB`;
  return `${Math.round(mb)}MB`;
}

export function calculatePg19Sizing(input: SizingInput): SizingResult {
  const ramGb = Math.max(2, Math.min(1024, input.ramGb));
  const vcpu = Math.max(1, Math.min(256, input.vcpu));
  const appConn = Math.max(10, Math.min(20000, input.appConnections));

  // Shared buffers: 25% RAM (cap 128GB practical sweet spot)
  const sharedBuffersGb = Math.min(128, Math.max(1, Math.round(ramGb * 0.25 * 2) / 2));
  const effectiveCacheSizeGb = Math.max(1, Math.round(ramGb * 0.75));

  // PgBouncer pool sizing: keep active PG backends lean (2x–4x vCPU)
  const poolBase = input.workload === 'oltp' ? vcpu * 3 : input.workload === 'mixed' ? vcpu * 2.5 : vcpu * 2;
  const pgBouncerPoolSize = Math.max(16, Math.min(120, Math.round(poolBase)));
  const pgMaxConnections = Math.max(100, Math.min(400, pgBouncerPoolSize + 40));

  // work_mem: scale safely with remaining RAM & workload
  const freeForWorkMb = Math.max(256, (ramGb - sharedBuffersGb) * 1024 * 0.25);
  const perBackendMb = freeForWorkMb / Math.max(16, pgBouncerPoolSize);
  const rawWorkMb =
    input.workload === 'analytics'
      ? Math.min(512, Math.max(32, perBackendMb * 1.5))
      : input.workload === 'mixed'
        ? Math.min(128, Math.max(16, perBackendMb))
        : Math.min(64, Math.max(8, perBackendMb * 0.75));
  const workMemMb = [8, 16, 24, 32, 48, 64, 96, 128, 256, 512].reduce((prev, cur) =>
    Math.abs(cur - rawWorkMb) < Math.abs(prev - rawWorkMb) ? cur : prev,
  );

  const maintMb = Math.min(2048, Math.max(256, Math.round((ramGb * 1024 * 0.05) / 128) * 128));
  const autoVacWorkMb = Math.min(1024, Math.max(128, Math.round(maintMb / 2)));

  // PG 19 Elastic AIO
  const ioMethod = input.storage === 'hdd' ? 'sync' : 'worker';
  const ioMinWorkers = input.storage === 'nvme' ? Math.max(2, Math.min(4, Math.floor(vcpu / 4))) : 2;
  const ioMaxWorkers =
    input.storage === 'nvme'
      ? Math.max(4, Math.min(24, vcpu))
      : input.storage === 'ebs'
        ? Math.max(4, Math.min(12, Math.ceil(vcpu * 0.75)))
        : 3;
  const effectiveIoConcurrency = input.storage === 'nvme' ? 32 : input.storage === 'ebs' ? 16 : 2;
  const randomPageCost = input.storage === 'hdd' ? 4.0 : 1.1;

  // WAL & checkpoints
  const maxWalGb = input.workload === 'oltp' ? Math.min(32, Math.max(8, Math.round(ramGb * 0.5))) : Math.min(64, Math.max(16, ramGb));
  const minWalGb = Math.max(1, Math.round(maxWalGb / 8));
  const walBuffersMb = ramGb >= 16 ? 32 : 16;

  // Autovacuum
  const autovacuumMaxWorkers = Math.max(3, Math.min(10, Math.ceil(vcpu / 2)));
  const autovacuumVacuumCostLimit = input.storage === 'nvme' ? 2500 : input.storage === 'ebs' ? 1200 : 200;

  const workAndMaintenanceGb = Math.round(((workMemMb * pgBouncerPoolSize + maintMb * 2) / 1024) * 10) / 10;
  const osCacheEstGb = Math.max(1, Math.round((ramGb - sharedBuffersGb - workAndMaintenanceGb) * 10) / 10);

  return {
    sharedBuffers: `${sharedBuffersGb}GB`,
    effectiveCacheSize: `${effectiveCacheSizeGb}GB`,
    workMem: formatMemMb(workMemMb),
    maintenanceWorkMem: formatMemMb(maintMb),
    autovacuumWorkMem: formatMemMb(autoVacWorkMb),
    ioMethod,
    ioMinWorkers,
    ioMaxWorkers,
    effectiveIoConcurrency,
    randomPageCost,
    maxWalSize: `${maxWalGb}GB`,
    minWalSize: `${minWalGb}GB`,
    walBuffers: `${walBuffersMb}MB`,
    checkpointCompletionTarget: 0.9,
    autovacuumMaxWorkers,
    autovacuumVacuumCostLimit,
    pgBouncerPoolSize: appConn > 100 ? pgBouncerPoolSize : Math.min(appConn, pgBouncerPoolSize),
    pgMaxConnections,
    ramBreakdown: {
      sharedBuffersGb,
      osCacheEstGb,
      workAndMaintenanceGb,
    },
  };
}

export function renderSizingConfig(res: SizingResult, input: SizingInput, format: 'conf' | 'alter'): string {
  if (format === 'alter') {
    return [
      `-- PostgreSQL 19 Production Config (${input.ramGb} GB RAM · ${input.vcpu} vCPU · ${input.storage.toUpperCase()} · ${input.workload.toUpperCase()})`,
      `-- Run in psql as superuser, then restart once for shared_buffers / io_method / max_connections`,
      `ALTER SYSTEM SET max_connections = ${res.pgMaxConnections};`,
      `ALTER SYSTEM SET shared_buffers = '${res.sharedBuffers}';`,
      `ALTER SYSTEM SET effective_cache_size = '${res.effectiveCacheSize}';`,
      `ALTER SYSTEM SET work_mem = '${res.workMem}';`,
      `ALTER SYSTEM SET maintenance_work_mem = '${res.maintenanceWorkMem}';`,
      `ALTER SYSTEM SET autovacuum_work_mem = '${res.autovacuumWorkMem}';`,
      `ALTER SYSTEM SET io_method = '${res.ioMethod}';`,
      `ALTER SYSTEM SET io_min_workers = ${res.ioMinWorkers};`,
      `ALTER SYSTEM SET io_max_workers = ${res.ioMaxWorkers};`,
      `ALTER SYSTEM SET effective_io_concurrency = ${res.effectiveIoConcurrency};`,
      `ALTER SYSTEM SET random_page_cost = ${res.randomPageCost};`,
      `ALTER SYSTEM SET wal_compression = 'lz4';`,
      `ALTER SYSTEM SET wal_buffers = '${res.walBuffers}';`,
      `ALTER SYSTEM SET max_wal_size = '${res.maxWalSize}';`,
      `ALTER SYSTEM SET min_wal_size = '${res.minWalSize}';`,
      `ALTER SYSTEM SET checkpoint_completion_target = ${res.checkpointCompletionTarget};`,
      `ALTER SYSTEM SET autovacuum_max_workers = ${res.autovacuumMaxWorkers};`,
      `ALTER SYSTEM SET autovacuum_vacuum_cost_limit = ${res.autovacuumVacuumCostLimit};`,
      `-- Recommended PgBouncer default_pool_size = ${res.pgBouncerPoolSize} (for ${input.appConnections} app connections)`,
    ].join('\n');
  }

  return [
    `# /var/lib/pgsql/19/data/postgresql.conf (RHEL / Rocky / AlmaLinux 9)`,
    `# Server: ${input.ramGb} GB RAM | ${input.vcpu} vCPU | ${input.storage.toUpperCase()} | ${input.workload.toUpperCase()} | ${input.appConnections} app connections`,
    ``,
    `# --- Connections & Memory ---`,
    `max_connections = ${res.pgMaxConnections}                  # Use PgBouncer (default_pool_size = ${res.pgBouncerPoolSize})`,
    `shared_buffers = '${res.sharedBuffers}'                  # 25% of RAM`,
    `effective_cache_size = '${res.effectiveCacheSize}'           # ~75% RAM planner hint`,
    `work_mem = '${res.workMem}'`,
    `maintenance_work_mem = '${res.maintenanceWorkMem}'`,
    `autovacuum_work_mem = '${res.autovacuumWorkMem}'`,
    ``,
    `# --- PG 19 Elastic Async I/O & Planner ---`,
    `io_method = '${res.ioMethod}'`,
    `io_min_workers = ${res.ioMinWorkers}`,
    `io_max_workers = ${res.ioMaxWorkers}`,
    `effective_io_concurrency = ${res.effectiveIoConcurrency}`,
    `random_page_cost = ${res.randomPageCost}`,
    ``,
    `# --- WAL, Checkpoints & Autovacuum ---`,
    `wal_compression = 'lz4'`,
    `wal_buffers = '${res.walBuffers}'`,
    `max_wal_size = '${res.maxWalSize}'`,
    `min_wal_size = '${res.minWalSize}'`,
    `checkpoint_completion_target = ${res.checkpointCompletionTarget}`,
    `autovacuum_max_workers = ${res.autovacuumMaxWorkers}`,
    `autovacuum_vacuum_cost_limit = ${res.autovacuumVacuumCostLimit}`,
  ].join('\n');
}
