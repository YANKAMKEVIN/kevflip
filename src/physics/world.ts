import { alongPoly, polyLength, type Vec } from '../core/vec';
import type { Rng } from '../core/rng';
import type { TableDef } from '../tables/types';
import { collideFlipper, makeFlipper, stepFlipper } from './flipper';
import { circleHit, crossed, segmentHit } from './collide';
import type { Ball, FlipperState, PhysEvent, PhysInput, Seg } from './types';

export const BALL_R = 11;
export const GRAVITY = 1250; // unités/s² le long du plateau incliné
export const MAX_SPEED = 2600;
export const PHYS_DT = 1 / 480;

const WALL_E: Record<string, number> = { rail: 0.45, metal: 0.4, guide: 0.4, rubber: 0.7 };

interface DropState {
  id: string;
  bank: string;
  a: Vec;
  b: Vec;
  down: boolean;
}

/**
 * Monde physique d'une table : billes, batteurs, éléments. Pas fixe (PHYS_DT),
 * déterministe pour un même générateur aléatoire.
 */
export class World {
  readonly def: TableDef;
  readonly segs: Seg[] = [];
  readonly flippers: FlipperState[];
  readonly drops: DropState[];
  balls: Ball[] = [];
  flippersEnabled = true;
  /** Rampes pré-calculées (longueur du trajet). */
  private rampLen = new Map<string, number>();
  private nextId = 1;
  private events: PhysEvent[] = [];
  private spinnerCd = new Map<string, number>();
  /** Dernière charge du lanceur (conservée jusqu'au relâchement). */
  charge = 0;
  private rng: Rng;

  constructor(def: TableDef, rng: Rng) {
    this.def = def;
    this.rng = rng;
    for (const w of def.walls) {
      const pts = w.points;
      const e = w.e ?? WALL_E[w.kind ?? 'rail'];
      const n = w.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < n; i++) this.segs.push({ a: pts[i], b: pts[(i + 1) % pts.length], e, kind: w.kind ?? 'rail' });
    }
    // Les côtés non actifs des triangles de slingshot sont des murs en caoutchouc.
    for (const s of def.slings) {
      const body = s.body;
      for (let i = 0; i < body.length; i++) {
        const a = body[i];
        const b = body[(i + 1) % body.length];
        const isFace = (a === s.a && b === s.b) || (a === s.b && b === s.a);
        if (!isFace) this.segs.push({ a, b, e: 0.5, kind: 'rubber' });
      }
    }
    this.flippers = def.flippers.map(makeFlipper);
    this.drops = def.drops.map((d) => ({ id: d.id, bank: d.bank, a: d.a, b: d.b, down: false }));
    for (const r of def.ramps) this.rampLen.set(r.id, polyLength(r.path));
  }

  /** Nouvelle bille posée sur le lanceur. */
  spawnInPlunger(): Ball {
    const b = this.makeBall({ ...this.def.plunger.rest }, { x: 0, y: 0 }, 'plunger');
    this.balls.push(b);
    return b;
  }

  /** Bille éjectée directement (multibille) depuis le haut du couloir de lancement. */
  autoLaunch(power = 0.85): Ball {
    const b = this.spawnInPlunger();
    this.launch(b, power);
    return b;
  }

  private makeBall(p: Vec, vel: Vec, layer: Ball['layer']): Ball {
    return { id: this.nextId++, p, v: vel, r: BALL_R, layer, rampId: null, rampS: 0, rampSpeed: 0, saucerId: null, holdT: 0, inside: new Set(), trail: [], age: 0, still: 0 };
  }

  launch(b: Ball, charge: number): void {
    const pl = this.def.plunger;
    const power = pl.minPower + (pl.maxPower - pl.minPower) * Math.max(0, Math.min(1, charge));
    b.layer = 'field';
    b.v = { x: 0, y: -power * (0.985 + this.rng.next() * 0.03) };
    b.age = 0;
    this.emit({ type: 'launch', id: 'plunger', ballId: b.id, speed: power, at: { ...b.p } });
  }

  resetDropBank(bank: string): void {
    for (const d of this.drops) if (d.bank === bank) d.down = false;
  }

  dropBankDown(bank: string): boolean {
    return this.drops.filter((d) => d.bank === bank).every((d) => d.down);
  }

  /** Secousse : petite impulsion sur toutes les billes en jeu. */
  nudge(dir: -1 | 1): void {
    for (const b of this.balls) {
      if (b.layer !== 'field') continue;
      b.v.x += dir * 110;
      b.v.y -= 70;
    }
  }

  private emit(e: PhysEvent): void {
    this.events.push(e);
  }

  /** Avance la simulation d'un pas fixe et renvoie les événements produits. */
  step(input: PhysInput): PhysEvent[] {
    this.events = [];
    const dt = PHYS_DT;
    for (const f of this.flippers) {
      f.pressed = f.side === 'left' ? input.left : input.right;
      stepFlipper(f, dt, this.flippersEnabled);
    }
    for (const [k, t] of this.spinnerCd) this.spinnerCd.set(k, t - dt);
    for (const b of this.balls) {
      b.age += dt;
      if (b.layer === 'plunger') {
        if (input.plungerPull > 0) this.charge = input.plungerPull;
        b.p = { ...this.def.plunger.rest };
        if (input.plungerRelease) {
          this.launch(b, this.charge);
          this.charge = 0;
        }
        continue;
      }
      if (b.layer === 'ramp') {
        this.stepRamp(b, dt);
        continue;
      }
      if (b.layer === 'captured') {
        b.holdT -= dt;
        if (b.holdT <= 0) this.ejectSaucer(b);
        continue;
      }
      this.stepBall(b, dt);
    }
    this.collideBalls();
    this.drainCheck();
    return this.events;
  }

  private stepBall(b: Ball, dt: number): void {
    const prev = { x: b.p.x, y: b.p.y };
    b.v.y += GRAVITY * dt;
    const sp = Math.hypot(b.v.x, b.v.y);
    if (sp > MAX_SPEED) {
      b.v.x *= MAX_SPEED / sp;
      b.v.y *= MAX_SPEED / sp;
    }
    b.p.x += b.v.x * dt;
    b.p.y += b.v.y * dt;
    const d = this.def;

    for (const s of this.segs) {
      const hit = segmentHit(b, s.a, s.b, s.e, 0.002);
      if (hit > 120) this.emit({ type: 'wall', id: s.kind, ballId: b.id, speed: hit, at: { ...b.p } });
    }
    for (const o of d.oneWays) {
      // Normale gauche de a→b : passage libre dans ce sens.
      const nx = o.b.y - o.a.y;
      const ny = -(o.b.x - o.a.x);
      if (b.v.x * nx + b.v.y * ny < 0 && (prev.x - o.a.x) * nx + (prev.y - o.a.y) * ny > 0) segmentHit(b, o.a, o.b, 0.3, 0);
    }
    for (const p of d.posts) {
      const hit = circleHit(b, p.c, p.r, 0.6, 0);
      if (hit > 120) this.emit({ type: 'post', id: 'post', ballId: b.id, speed: hit, at: { ...b.p } });
    }
    for (const bu of d.bumpers) {
      const hit = circleHit(b, bu.c, bu.r, 0.5, bu.kick ?? 520);
      if (hit > 0) this.emit({ type: 'bumper', id: bu.id, ballId: b.id, speed: hit, at: { ...bu.c } });
    }
    for (const s of d.slings) {
      const before = { x: b.v.x, y: b.v.y };
      const hit = segmentHit(b, s.a, s.b, 0.6, 0);
      if (hit > 0) {
        if (hit > 70) {
          const nx = s.b.y - s.a.y;
          const ny = -(s.b.x - s.a.x);
          const l = Math.hypot(nx, ny);
          const sign = (b.p.x - s.a.x) * nx + (b.p.y - s.a.y) * ny > 0 ? 1 : -1;
          b.v.x += (sign * nx * (s.kick ?? 430)) / l;
          b.v.y += (sign * ny * (s.kick ?? 430)) / l;
          this.emit({ type: 'sling', id: s.id, ballId: b.id, speed: hit, at: { ...b.p } });
        } else if (Math.hypot(before.x, before.y) > 120) {
          this.emit({ type: 'wall', id: 'rubber', ballId: b.id, speed: hit, at: { ...b.p } });
        }
      }
    }
    for (const dr of this.drops) {
      if (dr.down) continue;
      const hit = segmentHit(b, dr.a, dr.b, 0.35, 0);
      if (hit > 60) {
        dr.down = true;
        this.emit({ type: 'drop', id: dr.id, ballId: b.id, speed: hit, at: { ...b.p }, extra: dr.bank });
      }
    }
    for (const t of d.targets) {
      const hit = segmentHit(b, t.a, t.b, 0.4, 0);
      if (hit > 60) this.emit({ type: 'target', id: t.id, ballId: b.id, speed: hit, at: { ...b.p }, extra: t.group });
    }
    for (const f of this.flippers) {
      const hit = collideFlipper(f, b);
      if (hit > 150) this.emit({ type: 'flipper', id: f.id, ballId: b.id, speed: hit, at: { ...b.p }, n: f.omega });
    }
    // Capteurs ronds (passages) : déclenchement à l'entrée.
    for (const r of d.rollovers) {
      const inside = Math.hypot(b.p.x - r.c.x, b.p.y - r.c.y) < r.r;
      if (inside && !b.inside.has(r.id)) {
        b.inside.add(r.id);
        this.emit({ type: 'rollover', id: r.id, ballId: b.id, speed: Math.hypot(b.v.x, b.v.y), at: { ...r.c }, extra: r.group });
      } else if (!inside) b.inside.delete(r.id);
    }
    for (const g of d.gates) {
      const c = crossed(prev, b.p, g.a, g.b);
      if (c !== 0 && (g.dir === 0 || c === g.dir)) this.emit({ type: 'gate', id: g.id, ballId: b.id, speed: Math.hypot(b.v.x, b.v.y), at: { ...b.p }, extra: g.shot });
    }
    for (const s of d.spinners) {
      if (crossed(prev, b.p, s.a, s.b) !== 0 && (this.spinnerCd.get(s.id) ?? 0) <= 0) {
        const speed = Math.hypot(b.v.x, b.v.y);
        this.spinnerCd.set(s.id, 0.25);
        this.emit({ type: 'spinner', id: s.id, ballId: b.id, speed, at: { ...b.p }, n: Math.max(1, Math.round(speed / 140)), extra: s.shot });
      }
    }
    for (const r of d.ramps) {
      if (crossed(prev, b.p, r.entry.a, r.entry.b) === 1) {
        const speed = Math.hypot(b.v.x, b.v.y);
        if (speed >= r.minSpeed) {
          b.layer = 'ramp';
          b.rampId = r.id;
          b.rampS = 0;
          b.rampSpeed = Math.max(speed * 0.75, 650);
          this.emit({ type: 'rampEnter', id: r.id, ballId: b.id, speed, at: { ...b.p }, extra: r.shot });
          return;
        }
        // Trop lente : elle retombe de l'embouchure.
        b.v.x *= -0.35;
        b.v.y *= -0.35;
        b.p = prev;
        this.emit({ type: 'rampFail', id: r.id, ballId: b.id, speed, at: { ...b.p }, extra: r.shot });
      }
    }
    for (const s of d.saucers) {
      const dd = Math.hypot(b.p.x - s.c.x, b.p.y - s.c.y);
      if (dd < s.r && Math.hypot(b.v.x, b.v.y) < 1500) {
        b.layer = 'captured';
        b.saucerId = s.id;
        b.holdT = 0.9;
        b.p = { ...s.c };
        b.v = { x: 0, y: 0 };
        this.emit({ type: 'saucer', id: s.id, ballId: b.id, speed: 0, at: { ...s.c }, extra: s.shot });
        return;
      }
    }
    this.watchStill(b, dt);
    if (!Number.isFinite(b.p.x) || !Number.isFinite(b.p.y)) this.rescue(b);
    else if (b.p.x < -40 || b.p.x > d.width + 40 || b.p.y < -60) this.rescue(b);
  }

  /** Bille immobile : retour au lanceur dans le couloir, sinon petite secousse automatique. */
  private watchStill(b: Ball, dt: number): void {
    const sp = Math.hypot(b.v.x, b.v.y);
    b.still = sp < 25 ? b.still + dt : 0;
    const pl = this.def.plunger;
    if (b.p.x > pl.laneX0 && b.p.y > pl.rest.y - 60 && b.still > 0.25) {
      b.layer = 'plunger';
      b.still = 0;
      b.v = { x: 0, y: 0 };
      return;
    }
    if ((b.still > 2.5 && b.p.y < this.def.height - 170) || b.still > 6) {
      b.still = 0;
      b.v = { x: (this.rng.next() - 0.5) * 300, y: -350 };
    }
  }

  /** Filet de sécurité : une bille hors du plateau (ne devrait jamais arriver) revient au lanceur. */
  private rescue(b: Ball): void {
    b.layer = 'plunger';
    b.p = { ...this.def.plunger.rest };
    b.v = { x: 0, y: 0 };
    this.launch(b, 0.8);
  }

  /** Durée de maintien dans le trou, ajustée par les règles (missions, verrou). */
  holdIn(ballId: number, seconds: number): void {
    const b = this.balls.find((x) => x.id === ballId);
    if (b && b.layer === 'captured') b.holdT = Math.max(b.holdT, seconds);
  }

  private ejectSaucer(b: Ball): void {
    const s = this.def.saucers.find((x) => x.id === b.saucerId);
    b.layer = 'field';
    b.saucerId = null;
    if (!s) return;
    const jitter = (this.rng.next() - 0.5) * 60;
    b.v = { x: s.eject.x + jitter, y: s.eject.y };
    // Sortir la bille du capteur pour ne pas la recapturer immédiatement.
    const l = Math.hypot(s.eject.x, s.eject.y) || 1;
    b.p = { x: s.c.x + (s.eject.x / l) * (s.r + 3), y: s.c.y + (s.eject.y / l) * (s.r + 3) };
    this.emit({ type: 'saucerEject', id: s.id, ballId: b.id, speed: l, at: { ...b.p } });
  }

  private stepRamp(b: Ball, dt: number): void {
    const r = this.def.ramps.find((x) => x.id === b.rampId);
    if (!r) {
      b.layer = 'field';
      return;
    }
    b.rampSpeed = Math.max(420, b.rampSpeed - 260 * dt);
    b.rampS += b.rampSpeed * dt;
    const at = alongPoly(r.path, b.rampS);
    b.p = at.p;
    b.v = { x: at.dir.x * b.rampSpeed, y: at.dir.y * b.rampSpeed };
    if (at.done || b.rampS >= (this.rampLen.get(r.id) ?? 0)) {
      b.layer = 'field';
      b.rampId = null;
      b.v = { x: at.dir.x * r.exitSpeed, y: at.dir.y * r.exitSpeed };
      b.inside.clear();
      this.emit({ type: 'ramp', id: r.id, ballId: b.id, speed: b.rampSpeed, at: { ...b.p }, extra: r.shot });
    }
  }

  private collideBalls(): void {
    const bs = this.balls;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (a.layer !== 'field') continue;
      for (let j = i + 1; j < bs.length; j++) {
        const c = bs[j];
        if (c.layer !== 'field') continue;
        const dx = c.p.x - a.p.x;
        const dy = c.p.y - a.p.y;
        const d = Math.hypot(dx, dy);
        const min = a.r + c.r;
        if (d >= min || d < 1e-6) continue;
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        a.p.x -= nx * push;
        a.p.y -= ny * push;
        c.p.x += nx * push;
        c.p.y += ny * push;
        const rel = (c.v.x - a.v.x) * nx + (c.v.y - a.v.y) * ny;
        if (rel < 0) {
          const j2 = -rel * 0.95;
          a.v.x -= nx * j2;
          a.v.y -= ny * j2;
          c.v.x += nx * j2;
          c.v.y += ny * j2;
        }
      }
    }
  }

  private drainCheck(): void {
    const h = this.def.height;
    const keep: Ball[] = [];
    for (const b of this.balls) {
      if (b.layer === 'field' && b.p.y > h + 20) this.emit({ type: 'drain', id: 'drain', ballId: b.id, speed: 0, at: { ...b.p } });
      else keep.push(b);
    }
    this.balls = keep;
  }

  ballsInPlay(): number {
    return this.balls.filter((b) => b.layer !== 'plunger').length;
  }

  plungerBall(): Ball | null {
    return this.balls.find((b) => b.layer === 'plunger') ?? null;
  }
}
