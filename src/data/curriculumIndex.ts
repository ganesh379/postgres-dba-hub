import type { DbaModule, ModulePart } from '../types/curriculum';
import { mod01 } from './modules/mod01';
import { mod02 } from './modules/mod02';
import { mod03 } from './modules/mod03';
import { mod04 } from './modules/mod04';
import { mod05 } from './modules/mod05';
import { mod06 } from './modules/mod06';
import { mod07 } from './modules/mod07';
import { mod08 } from './modules/mod08';
import { mod09 } from './modules/mod09';
import { mod10 } from './modules/mod10';
import { mod11 } from './modules/mod11';
import { mod12 } from './modules/mod12';

export const PART_META: Record<ModulePart, { label: string; short: string }> = {
  'core-pg19': { label: 'Part I · PostgreSQL 19 Documentation Internals', short: 'Part I' },
  ecosystem: { label: 'Part II · Production DBA Ecosystem', short: 'Part II' },
};

export const curriculum: DbaModule[] = [mod01, mod02, mod03, mod04, mod05, mod06, mod07, mod08, mod09, mod10, mod11, mod12];

export function findModuleBySlug(slug: string): DbaModule | undefined {
  return curriculum.find((m) => m.slug === slug || m.id === slug);
}

export const TOTAL_STEPS = curriculum.reduce((n, m) => n + m.steps.length, 0);
