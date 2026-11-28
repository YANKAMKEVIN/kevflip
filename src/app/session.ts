import { Rng } from '../core/rng';
import { Autopilot } from '../bot/autopilot';
import { Game } from '../rules/game';
import type { GameSnapshot } from '../rules/types';
import type { PhysEvent } from '../physics/types';
import { PHYS_DT, World } from '../physics/world';
import type { TableDef } from '../tables/types';

export interface Controls {
  left: boolean;
  right: boolean;
  /** Lanceur tenu. */
  plunger: boolean;
}

/** Une partie en cours : monde physique + règles + entrée, avancés à pas fixe. Sans DOM. */
export class Session {
  readonly world: World;
  readonly game: Game;
  readonly rng: Rng;
  autopilot: Autopilot | null = null;
  /** Multiplicateur de vitesse (tests et démonstrations). */
  speed = 1;
  paused = false;
  controls: Controls = { left: false, right: false, plunger: false };
  /** Charge courante du lanceur (0..1). */
  pull = 0;
  private acc = 0;
  private prevL = false;
  private prevR = false;
  /** Dernier contact par élément (pour les éclairs du rendu). */
  readonly hits = new Map<string, number>();
  time = 0;
  /** Événements récents (rendu, son). */
  readonly recent: PhysEvent[] = [];

  constructor(def: TableDef, seed: number, balls: 3 | 5 = 3, snap?: GameSnapshot) {
    this.rng = new Rng(seed);
    this.world = new World(def, this.rng);
    this.game = new Game(def, this.world, this.rng, balls, snap);
  }

  /** Avance de dt secondes réelles. Renvoie le nombre de pas physiques effectués. */
  tick(dt: number): number {
    if (this.paused || this.game.phase === 'over') return 0;
    this.acc += Math.min(dt, 0.1) * this.speed;
    let steps = 0;
    const maxSteps = Math.ceil(0.1 * this.speed / PHYS_DT) + 1;
    while (this.acc >= PHYS_DT && steps < maxSteps) {
      this.acc -= PHYS_DT;
      this.stepOnce();
      steps++;
    }
    return steps;
  }

  stepOnce(): void {
    const dt = PHYS_DT;
    this.time += dt;
    let input;
    if (this.autopilot) {
      input = this.autopilot.decide(this.world, dt);
    } else {
      const c = this.controls;
      let release = false;
      const hasPlunger = !!this.world.plungerBall();
      if (c.plunger && hasPlunger) this.pull = Math.min(1, this.pull + dt / 0.9);
      else if (this.pull > 0) {
        release = hasPlunger;
        if (!hasPlunger) this.pull = 0;
      }
      input = { left: c.left, right: c.right, plungerPull: release ? 0 : this.pull, plungerRelease: release };
      if (release) this.pull = 0;
    }
    if (input.left && !this.prevL) this.game.laneChange(-1);
    if (input.right && !this.prevR) this.game.laneChange(1);
    if ((input.left && !this.prevL) || (input.right && !this.prevR)) this.game.fx.push({ type: 'sfx', name: 'flipper', vol: 0.8 });
    this.prevL = input.left;
    this.prevR = input.right;
    const events = this.world.step(input);
    for (const e of events) {
      this.hits.set(e.id, this.time);
      this.recent.push(e);
    }
    if (this.recent.length > 200) this.recent.splice(0, this.recent.length - 200);
    this.game.handle(events);
    this.game.update(dt);
  }

  /** Charge visuelle du lanceur. */
  plungerCharge(): number {
    return this.autopilot ? this.world.charge : this.pull;
  }
}
