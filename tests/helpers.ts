import { Rng } from '../src/core/rng';
import { Game } from '../src/rules/game';
import type { PhysEvent, PhysEventType } from '../src/physics/types';
import { World } from '../src/physics/world';
import { getTable } from '../src/tables/index';

export function ev(type: PhysEventType, id: string, extra?: string, n?: number, ballId = 1): PhysEvent {
  return { type, id, ballId, speed: 900, at: { x: 300, y: 400 }, extra, n };
}

/** Partie prête à recevoir des événements injectés, bille lancée. */
export function setup(tableId = 'lagon', balls = 3) {
  const def = getTable(tableId);
  const rng = new Rng(42);
  const world = new World(def, rng);
  const game = new Game(def, world, rng, balls);
  const ball = world.plungerBall()!;
  world.launch(ball, 1);
  game.handle([ev('launch', 'plunger', undefined, undefined, ball.id)]);
  return { def, world, game, rng, ball };
}

/** Fait sortir toutes les billes du plateau et signale les pertes. */
export function drainAll(world: World, game: Game): void {
  const ids = world.balls.map((b) => b.id);
  world.balls = [];
  for (const id of ids) game.handle([ev('drain', 'drain', undefined, undefined, id)]);
}

export function advance(game: Game, seconds: number, step = 0.05): void {
  for (let t = 0; t < seconds; t += step) game.update(step);
}
