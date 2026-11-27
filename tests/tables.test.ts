import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { matches } from '../src/rules/shots';
import { World } from '../src/physics/world';
import { allTables, getTable, TABLE_IDS } from '../src/tables/index';

/** Tous les tirs que la géométrie d'une table peut produire. */
function shotsOf(id: string): string[] {
  const t = getTable(id);
  return ['bumper', 'sling', 'lane', ...(t.drops.length ? ['drop'] : []), ...(t.targets.length ? ['target'] : []), ...(t.spinners.length ? ['spinner'] : []), ...(t.saucers.length ? ['saucer'] : []), ...t.gates.map((g) => g.shot), ...t.ramps.map((r) => r.shot)];
}

describe.each(TABLE_IDS)('table %s', (id) => {
  const t = getTable(id);
  it('a des identifiants uniques', () => {
    const ids = [...t.bumpers, ...t.slings, ...t.drops, ...t.targets, ...t.rollovers, ...t.gates, ...t.spinners, ...t.ramps, ...t.saucers, ...t.flippers].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('a une géométrie finie et dans le cadre', () => {
    for (const w of t.walls)
      for (const p of w.points) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(t.width);
      }
  });
  it('a cinq missions réalisables avec ses propres tirs', () => {
    expect(t.missions).toHaveLength(5);
    const shots = shotsOf(id);
    for (const m of t.missions) {
      expect(m.shots.some((p) => shots.some((s) => matches(s, p)))).toBe(true);
      expect(m.count).toBeGreaterThan(0);
      expect(m.reward).toBeGreaterThan(0);
    }
  });
  it('a des lampes de tir reliées à de vrais tirs', () => {
    const shots = shotsOf(id);
    for (const i of t.inserts.filter((x) => x.key.startsWith('shot:'))) expect(shots).toContain(i.key.slice(5));
  });
  it('relie le trou des missions et la banque du verrou', () => {
    expect(t.saucers.map((s) => s.id)).toContain(t.rules.missionSaucer);
    expect(t.drops.some((d) => d.bank === t.rules.lockBank)).toBe(true);
  });
  it('fait commencer chaque rampe à son embouchure', () => {
    for (const r of t.ramps) {
      const c = { x: (r.entry.a.x + r.entry.b.x) / 2, y: (r.entry.a.y + r.entry.b.y) / 2 };
      expect(Math.hypot(r.path[0].x - c.x, r.path[0].y - c.y)).toBeLessThan(2);
      expect(r.path[r.path.length - 1].y).toBeGreaterThan(700);
    }
  });
  it('permet d’atteindre chaque rampe depuis un batteur en roulant depuis un couloir', () => {
    const reached = new Set<string>();
    for (const side of ['left', 'right'] as const)
      for (let k = 0; k <= 40; k++) {
        const w = new World(t, new Rng(k + 1));
        const b = w.spawnInPlunger();
        b.layer = 'field';
        b.p = side === 'left' ? { x: 80, y: 880 } : { x: 480, y: 880 };
        b.v = { x: 0, y: 150 };
        const at = 200 + k * 7;
        for (let i = 0; i < 480 * 3 && w.balls.length; i++) {
          const press = i > at && i < at + 150;
          for (const e of w.step({ left: press && side === 'left', right: press && side === 'right', plungerPull: 0, plungerRelease: false })) if (e.type === 'rampEnter') reached.add(e.id);
        }
      }
    for (const r of t.ramps) expect(reached).toContain(r.id);
  });
});

it('ordonne la progression des quatre tables', () => {
  const ts = allTables();
  expect(ts[0].unlock).toBeNull();
  for (let i = 1; i < ts.length; i++) expect(ts[i].unlock?.table).toBe(ts[i - 1].id);
});
