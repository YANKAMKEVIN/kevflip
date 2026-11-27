import { describe, expect, it } from 'vitest';
import { Session } from '../src/app/session';
import { Autopilot } from '../src/bot/autopilot';
import { addRecord, isUnlocked, recordGame } from '../src/meta/progression';
import { memoryStorage, SaveStore } from '../src/save/save';
import { getTable, TABLE_IDS } from '../src/tables/index';

/** Joue une partie entière avec le pilote automatique ; vérifie qu'aucune bille ne reste bloquée. */
function playOut(id: string, seed: number): Session {
  const s = new Session(getTable(id), seed);
  s.autopilot = new Autopilot(s.rng);
  let t = 0;
  let stuck = 0;
  while (s.game.phase !== 'over' && t < 2400) {
    s.tick(0.05);
    t += 0.05;
    const anyMoving = s.world.balls.some((b) => b.layer !== 'field' || Math.hypot(b.v.x, b.v.y) > 20);
    stuck = anyMoving || s.world.balls.length === 0 ? 0 : stuck + 0.05;
    expect(stuck).toBeLessThan(8);
    for (const b of s.world.balls) expect(Number.isFinite(b.p.x) && Number.isFinite(b.p.y)).toBe(true);
  }
  return s;
}

describe('parcours complet simulé', () => {
  it.each(TABLE_IDS)('%s : une partie de 3 billes se termine avec des points', (id) => {
    const s = playOut(id, 11);
    expect(s.game.phase).toBe('over');
    expect(s.game.score).toBeGreaterThan(0);
    expect(s.game.summary.duration).toBeGreaterThan(10);
  });

  it('enchaîne les quatre tables, enregistre records et succès, et relit la sauvegarde', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    const p = store.read().profile;
    for (const id of TABLE_IDS) {
      // Si la table n'est pas encore ouverte par le jeu du bot, on fixe un record suffisant sur la précédente.
      const t = getTable(id);
      if (!isUnlocked(p, id) && t.unlock) addRecord(p, t.unlock.table, 'BOT', t.unlock.score);
      expect(isUnlocked(p, id)).toBe(true);
      const s = playOut(id, 21);
      recordGame(p, { ...s.game.summary, score: s.game.score });
      addRecord(p, id, 'BOT', s.game.score);
      store.write(p);
    }
    const back = store.read().profile;
    expect(back.stats.games).toBe(4);
    expect(back.achievements).toContain('premiere');
    expect(back.achievements).toContain('globe-trotteur');
    for (const id of TABLE_IDS) expect(back.stats.perTable[id]).toBe(1);
  });
});
