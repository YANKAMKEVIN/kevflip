import type { GameSummary } from '../rules/types';
import type { Profile, RecordEntry } from '../save/save';
import { allTables, getTable } from '../tables/index';
import { checkAchievements } from './achievements';
import type { NextGoal } from './praise';

export const RECORDS_PER_TABLE = 5;

/** Les quatre tables de départ des records : des scores de « maison » à battre. */
const HOUSE: Record<string, number[]> = {
  lagon: [900_000, 600_000, 400_000, 250_000, 120_000],
  forge: [1_200_000, 800_000, 550_000, 300_000, 150_000],
  jardin: [1_500_000, 1_000_000, 650_000, 400_000, 200_000],
  neon: [2_000_000, 1_300_000, 900_000, 500_000, 250_000],
};
const HOUSE_NAMES = ['MAR', 'BRM', 'LUN', 'VLT', 'KEV'];

export function records(p: Profile, tableId: string): RecordEntry[] {
  const own = p.records[tableId];
  if (own && own.length) return own;
  return (HOUSE[tableId] ?? HOUSE.lagon).map((score, i) => ({ initials: HOUSE_NAMES[i], score, date: 0 }));
}

export function bestScore(p: Profile, tableId: string): number {
  return Math.max(0, ...(p.records[tableId] ?? []).filter((r) => r.date > 0).map((r) => r.score));
}

/** Position (0..4) qu'obtiendrait ce score, ou -1 s'il n'entre pas au tableau. */
export function recordRank(p: Profile, tableId: string, score: number): number {
  const list = records(p, tableId);
  const i = list.findIndex((r) => score > r.score);
  if (i >= 0) return i;
  return list.length < RECORDS_PER_TABLE ? list.length : -1;
}

export function addRecord(p: Profile, tableId: string, initials: string, score: number, now = Date.now()): number {
  const rank = recordRank(p, tableId, score);
  if (rank < 0) return -1;
  const list = [...records(p, tableId)];
  const clean = (initials.toUpperCase().replace(/[^A-Z0-9]/g, '') + '___').slice(0, 3);
  list.splice(rank, 0, { initials: clean, score, date: now });
  p.records[tableId] = list.slice(0, RECORDS_PER_TABLE);
  p.lastInitials = clean;
  return rank;
}

export function isUnlocked(p: Profile, tableId: string): boolean {
  const t = getTable(tableId);
  if (!t.unlock) return true;
  return bestScore(p, t.unlock.table) >= t.unlock.score || (p.stats.perTable[tableId] ?? 0) > 0;
}

export function unlockedTables(p: Profile): string[] {
  return allTables()
    .filter((t) => isUnlocked(p, t.id))
    .map((t) => t.id);
}

/** Intègre une partie terminée : statistiques, succès, déblocages. Renvoie les nouveautés. */
export function recordGame(p: Profile, s: GameSummary): { achievements: string[]; unlocked: string[] } {
  const before = unlockedTables(p);
  const st = p.stats;
  st.games++;
  st.totalScore += s.score;
  st.ramps += s.ramps;
  st.jackpots += s.jackpots;
  st.superJackpots += s.superJackpots;
  st.multiballs += s.multiballs;
  st.missions += s.missions;
  st.wizards += s.wizards;
  st.skillShots += s.skillShots;
  st.extraBalls += s.extraBalls;
  st.tilts += s.tilts;
  st.bumpers += s.bumpers;
  st.bestCombo = Math.max(st.bestCombo, s.maxCombo);
  st.perTable[s.tableId] = (st.perTable[s.tableId] ?? 0) + 1;
  p.playTime += s.duration;
  p.resume = null;
  const achievements = checkAchievements(p, s);
  // Le record compte pour les déblocages même si les initiales ne sont pas encore saisies.
  const tmp: Profile = { ...p, records: { ...p.records, [s.tableId]: [...(p.records[s.tableId] ?? []), { initials: '---', score: s.score, date: Date.now() }] } };
  const unlocked = unlockedTables(tmp).filter((id) => !before.includes(id));
  return { achievements, unlocked };
}

/**
 * Prochain objectif après une partie à `score` points : la place suivante au tableau ou la table
 * à ouvrir depuis celle-ci, selon ce qui est le plus proche. À appeler avant d'inscrire le record.
 */
export function nextGoal(p: Profile, tableId: string, score: number): NextGoal {
  const goals: Exclude<NextGoal, { kind: 'sommet' }>[] = [];
  const list = records(p, tableId);
  const rank = recordRank(p, tableId, score);
  if (rank < 0) goals.push({ kind: 'entree', missing: list[list.length - 1].score - score + 1 });
  else if (rank > 0) goals.push({ kind: 'place', place: rank, missing: list[rank - 1].score - score + 1 });
  for (const t of allTables()) {
    if (t.unlock && t.unlock.table === tableId && score < t.unlock.score && !isUnlocked(p, t.id)) goals.push({ kind: 'table', name: t.name, missing: t.unlock.score - score });
  }
  if (!goals.length) return { kind: 'sommet' };
  return goals.reduce((a, b) => (b.missing < a.missing ? b : a));
}
