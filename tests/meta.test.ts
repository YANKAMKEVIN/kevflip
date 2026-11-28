import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, checkAchievements } from '../src/meta/achievements';
import { addRecord, bestScore, isUnlocked, recordGame, recordRank, records, unlockedTables } from '../src/meta/progression';
import type { GameSummary } from '../src/rules/types';
import { newProfile } from '../src/save/save';

const summary = (o: Partial<GameSummary> = {}): GameSummary => ({ tableId: 'lagon', score: 0, missions: 0, wizards: 0, jackpots: 0, superJackpots: 0, multiballs: 0, ramps: 0, skillShots: 0, maxCombo: 0, extraBalls: 0, tilts: 0, bumpers: 0, duration: 60, ...o });

describe('records', () => {
  it('propose des records « maison » à battre', () => {
    const p = newProfile();
    expect(records(p, 'lagon')).toHaveLength(5);
    expect(recordRank(p, 'lagon', 50)).toBe(-1);
    expect(recordRank(p, 'lagon', 1_000_000)).toBe(0);
  });
  it('insère un record à la bonne place et nettoie les initiales', () => {
    const p = newProfile();
    expect(addRecord(p, 'lagon', 'k é!', 500_000, 9)).toBe(2);
    const list = records(p, 'lagon');
    expect(list).toHaveLength(5);
    expect(list[2]).toEqual({ initials: 'K__', score: 500_000, date: 9 });
    expect(bestScore(p, 'lagon')).toBe(500_000);
  });
});

describe('déblocages', () => {
  it('ouvre la table suivante au score demandé', () => {
    const p = newProfile();
    expect(unlockedTables(p)).toEqual(['lagon']);
    const news = recordGame(p, summary({ score: 450_000 }));
    expect(news.unlocked).toEqual(['forge']);
    addRecord(p, 'lagon', 'KEV', 450_000);
    expect(isUnlocked(p, 'forge')).toBe(true);
    expect(isUnlocked(p, 'jardin')).toBe(false);
  });
  it('met à jour les statistiques et efface la reprise', () => {
    const p = newProfile();
    p.resume = { tableId: 'lagon' } as never;
    recordGame(p, summary({ score: 10, ramps: 3, jackpots: 2, maxCombo: 4 }));
    expect(p.stats.games).toBe(1);
    expect(p.stats.ramps).toBe(3);
    expect(p.stats.bestCombo).toBe(4);
    expect(p.resume).toBeNull();
    expect(p.playTime).toBe(60);
  });
});

describe('succès', () => {
  it('a vingt succès aux identifiants uniques', () => {
    expect(ACHIEVEMENTS).toHaveLength(20);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(20);
  });
  it('débloque une seule fois', () => {
    const p = newProfile();
    p.stats.games = 1;
    const s = summary({ score: 1_200_000, jackpots: 1, multiballs: 1, maxCombo: 3 });
    const got = checkAchievements(p, s);
    expect(got).toEqual(expect.arrayContaining(['premiere', 'cent-mille', 'million', 'jackpot', 'multibille', 'combo3']));
    expect(checkAchievements(p, s)).toEqual([]);
  });
  it('globe-trotteur après les quatre tables', () => {
    const p = newProfile();
    for (const t of ['lagon', 'forge', 'jardin', 'neon']) recordGame(p, summary({ tableId: t }));
    expect(p.achievements).toContain('globe-trotteur');
  });
});
