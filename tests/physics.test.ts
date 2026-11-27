import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { circleHit, crossed, segmentHit } from '../src/physics/collide';
import { collideFlipper, flipperTip, makeFlipper, stepFlipper } from '../src/physics/flipper';
import type { Ball, PhysEvent } from '../src/physics/types';
import { BALL_R, MAX_SPEED, World } from '../src/physics/world';
import { getTable, TABLE_IDS } from '../src/tables/index';

const idle = { left: false, right: false, plungerPull: 0, plungerRelease: false };

function ball(x: number, y: number, vx = 0, vy = 0): Ball {
  return { id: 1, p: { x, y }, v: { x: vx, y: vy }, r: BALL_R, layer: 'field', rampId: null, rampS: 0, rampSpeed: 0, saucerId: null, holdT: 0, inside: new Set(), trail: [], age: 0, still: 0 };
}

function run(w: World, steps: number, input = idle): PhysEvent[] {
  const out: PhysEvent[] = [];
  for (let i = 0; i < steps; i++) out.push(...w.step(input));
  return out;
}

describe('collisions élémentaires', () => {
  it('fait rebondir sur un segment avec restitution', () => {
    const b = ball(50, 5, 0, 1000);
    const hit = segmentHit(b, { x: 0, y: 10 }, { x: 100, y: 10 }, 0.5, 0);
    expect(hit).toBeCloseTo(1000);
    expect(b.v.y).toBeCloseTo(-500);
    expect(b.p.y).toBeCloseTo(10 - BALL_R);
  });
  it('ignore une bille qui s’éloigne', () => {
    const b = ball(50, 5, 0, -300);
    expect(segmentHit(b, { x: 0, y: 10 }, { x: 100, y: 10 }, 0.5, 0)).toBe(0);
  });
  it('donne une impulsion au champignon', () => {
    const b = ball(0, -30, 0, 200);
    const hit = circleHit(b, { x: 0, y: 0 }, 20, 0.5, 500);
    expect(hit).toBeGreaterThan(0);
    expect(b.v.y).toBeLessThan(-500);
  });
  it('détecte le sens de franchissement', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 10, y: 0 };
    expect(crossed({ x: 5, y: 5 }, { x: 5, y: -5 }, a, b)).toBe(1);
    expect(crossed({ x: 5, y: -5 }, { x: 5, y: 5 }, a, b)).toBe(-1);
    expect(crossed({ x: 20, y: 5 }, { x: 20, y: -5 }, a, b)).toBe(0);
  });
});

describe('batteurs', () => {
  const def = getTable('lagon');
  it('monte et redescend entre ses butées', () => {
    const f = makeFlipper(def.flippers[0]);
    f.pressed = true;
    for (let i = 0; i < 100; i++) stepFlipper(f, 1 / 480, true);
    expect(f.angle).toBeCloseTo(f.up);
    f.pressed = false;
    for (let i = 0; i < 200; i++) stepFlipper(f, 1 / 480, true);
    expect(f.angle).toBeCloseTo(f.rest);
  });
  it('reste baissé quand le TILT les coupe', () => {
    const f = makeFlipper(def.flippers[0]);
    f.pressed = true;
    for (let i = 0; i < 100; i++) stepFlipper(f, 1 / 480, false);
    expect(f.angle).toBeCloseTo(f.rest);
  });
  it('propulse la bille vers le haut quand il frappe', () => {
    const f = makeFlipper(def.flippers[0]);
    const tip = flipperTip(f);
    const b = ball((f.pivot.x + tip.x) / 2, (f.pivot.y + tip.y) / 2 - f.r0 - BALL_R + 1);
    f.pressed = true;
    let maxUp = 0;
    for (let i = 0; i < 40; i++) {
      stepFlipper(f, 1 / 480, true);
      collideFlipper(f, b);
      maxUp = Math.max(maxUp, -b.v.y);
    }
    expect(maxUp).toBeGreaterThan(900);
  });
});

describe('monde', () => {
  it('lance la bille depuis le couloir et la fait monter', () => {
    const w = new World(getTable('lagon'), new Rng(1));
    const b = w.spawnInPlunger();
    run(w, 200, { ...idle, plungerPull: 1 });
    const evs = run(w, 1, { ...idle, plungerRelease: true });
    expect(evs.some((e) => e.type === 'launch')).toBe(true);
    run(w, 200);
    expect(b.p.y).toBeLessThan(700);
  });
  it('remet une bille trop faible sur le lanceur', () => {
    const w = new World(getTable('lagon'), new Rng(1));
    const b = w.spawnInPlunger();
    w.launch(b, 0);
    run(w, 480 * 6);
    expect(b.layer).toBe('plunger');
  });
  it('signale une bille perdue entre les batteurs', () => {
    const w = new World(getTable('lagon'), new Rng(1));
    const b = w.spawnInPlunger();
    b.layer = 'field';
    b.p = { x: 280, y: 1060 };
    b.v = { x: 0, y: 300 };
    const evs = run(w, 200);
    expect(evs.some((e) => e.type === 'drain')).toBe(true);
    expect(w.balls).toHaveLength(0);
  });
  it('laisse monter la bille par la porte du couloir mais pas redescendre', () => {
    const w = new World(getTable('lagon'), new Rng(1));
    const b = w.spawnInPlunger();
    b.layer = 'field';
    b.p = { x: 570, y: 240 };
    b.v = { x: 0, y: 700 };
    run(w, 240);
    expect(b.p.x).toBeLessThan(560);
  });
  it('capture la bille dans le trou puis l’éjecte', () => {
    const def = getTable('lagon');
    const w = new World(def, new Rng(1));
    const s = def.saucers[0];
    const b = w.spawnInPlunger();
    b.layer = 'field';
    b.p = { x: s.c.x, y: s.c.y - 30 };
    b.v = { x: 0, y: 200 };
    const evs = run(w, 60);
    expect(evs.some((e) => e.type === 'saucer')).toBe(true);
    expect(b.layer).toBe('captured');
    const later = run(w, 480 * 2);
    expect(later.some((e) => e.type === 'saucerEject')).toBe(true);
  });
  it('fait tomber une cible puis relève la banque', () => {
    const def = getTable('neon');
    const w = new World(def, new Rng(1));
    const d = def.drops[0];
    const b = w.spawnInPlunger();
    b.layer = 'field';
    b.p = { x: (d.a.x + d.b.x) / 2, y: d.a.y + 40 };
    b.v = { x: 0, y: -900 };
    const evs = run(w, 40);
    expect(evs.some((e) => e.type === 'drop' && e.id === d.id)).toBe(true);
    expect(w.drops.find((x) => x.id === d.id)!.down).toBe(true);
    w.resetDropBank(d.bank);
    expect(w.drops.every((x) => !x.down)).toBe(true);
  });
  it('emmène une bille rapide sur la rampe et la repose en bas', () => {
    const def = getTable('lagon');
    const w = new World(def, new Rng(1));
    const r = def.ramps[0];
    const c = { x: (r.entry.a.x + r.entry.b.x) / 2, y: (r.entry.a.y + r.entry.b.y) / 2 };
    const b = w.spawnInPlunger();
    b.layer = 'field';
    b.p = { x: c.x + 6, y: c.y + 16 };
    b.v = { x: -400, y: -1500 };
    const evs = run(w, 480 * 3);
    expect(evs.some((e) => e.type === 'rampEnter')).toBe(true);
    expect(evs.some((e) => e.type === 'ramp')).toBe(true);
  });
  it('refuse une bille trop lente à l’entrée de la rampe', () => {
    const def = getTable('lagon');
    const w = new World(def, new Rng(1));
    const r = def.ramps[0];
    const c = { x: (r.entry.a.x + r.entry.b.x) / 2, y: (r.entry.a.y + r.entry.b.y) / 2 };
    const b = w.spawnInPlunger();
    b.layer = 'field';
    b.p = { x: c.x + 2, y: c.y + 6 };
    b.v = { x: -100, y: -300 };
    const evs = run(w, 20);
    expect(evs.some((e) => e.type === 'rampFail')).toBe(true);
    expect(b.layer).toBe('field');
  });
  it('conserve la quantité de mouvement entre deux billes', () => {
    const w = new World(getTable('lagon'), new Rng(1));
    const a = w.spawnInPlunger();
    const c = w.spawnInPlunger();
    a.layer = c.layer = 'field';
    a.p = { x: 250, y: 500 };
    c.p = { x: 250 + 2 * BALL_R - 2, y: 500 };
    a.v = { x: 400, y: 0 };
    c.v = { x: 0, y: 0 };
    w.step(idle);
    expect(a.v.x + c.v.x).toBeCloseTo(400 + 0, -1);
    expect(c.v.x).toBeGreaterThan(200);
  });
});

describe('étanchéité des tables', () => {
  it.each(TABLE_IDS)('%s : aucune bille ne traverse les murs, même à pleine vitesse', (id) => {
    const def = getTable(id);
    const rng = new Rng(9);
    let escapes = 0;
    for (let k = 0; k < 60; k++) {
      const w = new World(def, rng);
      const b = w.spawnInPlunger();
      b.layer = 'field';
      b.p = { x: 120 + rng.next() * 320, y: 200 + rng.next() * 500 };
      const a = rng.next() * Math.PI * 2;
      b.v = { x: Math.cos(a) * MAX_SPEED, y: Math.sin(a) * MAX_SPEED };
      for (let i = 0; i < 480 * 2 && w.balls.length; i++) {
        w.step(idle);
        for (const x of w.balls) {
          expect(Number.isFinite(x.p.x) && Number.isFinite(x.p.y)).toBe(true);
          if (x.layer === 'field' && (x.p.x < 0 || x.p.x > def.width || x.p.y < 0)) escapes++;
        }
      }
    }
    expect(escapes).toBe(0);
  });
});
