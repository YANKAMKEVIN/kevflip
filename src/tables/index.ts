import { forge } from './forge';
import { jardin } from './jardin';
import { lagon } from './lagon';
import { neon } from './neon';
import type { TableDef } from './types';

export const TABLE_IDS = ['lagon', 'forge', 'jardin', 'neon'] as const;
export type TableId = (typeof TABLE_IDS)[number];

const builders: Record<TableId, () => TableDef> = { lagon, forge, jardin, neon };
const cache = new Map<string, TableDef>();

export function getTable(id: string): TableDef {
  const known = (TABLE_IDS as readonly string[]).includes(id) ? (id as TableId) : 'lagon';
  let t = cache.get(known);
  if (!t) {
    t = builders[known]();
    cache.set(known, t);
  }
  return t;
}

export const allTables = (): TableDef[] => TABLE_IDS.map(getTable);
