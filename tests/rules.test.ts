import { describe, expect, it } from 'vitest';
import { BALL_SAVE_LAUNCH, BONUS_PHASE, Game } from '../src/rules/game';
import { matches, matchesAny, shotOf } from '../src/rules/shots';
import { Rng } from '../src/core/rng';
import { World } from '../src/physics/world';
import { getTable } from '../src/tables/index';
import { advance, drainAll, ev, setup } from './helpers';

describe('tirs', () => {
  it('traduit les événements en tirs', () => {
    expect(shotOf(ev('ramp', 'kraken', 'ramp:kraken'))).toBe('ramp:kraken');
    expect(shotOf(ev('gate', 'orb-l', 'orbit-left'))).toBe('orbit-left');
    expect(shotOf(ev('wall', 'rail'))).toBeNull();
  });
  it('compare les motifs', () => {
    expect(matches('ramp:kraken', 'ramp:*')).toBe(true);
    expect(matches('orbit-left', 'orbit-*')).toBe(true);
    expect(matches('bumper', 'drop')).toBe(false);
    expect(matchesAny('spinner', ['drop', 'spinner'])).toBe(true);
  });
});

describe('score et bonus', () => {
  it('compte les champignons et accumule le bonus', () => {
    const { game } = setup();
    for (let i = 0; i < 10; i++) game.handle([ev('bumper', 'bump-a')]);
    expect(game.score).toBe(10_000);
    expect(game.bonusBase).toBe(500);
  });
  it('augmente le multiplicateur en allumant les trois passages du haut', () => {
    const { game } = setup();
    advance(game, 6); // fenêtre du skill shot passée
    for (const id of ['top-0', 'top-1', 'top-2']) game.handle([ev('rollover', id, 'top')]);
    expect(game.bonusMult).toBe(2);
    expect(game.lit.size).toBe(0);
  });
  it('fait tourner les passages allumés avec les batteurs', () => {
    const { game } = setup();
    advance(game, 6);
    game.handle([ev('rollover', 'top-0', 'top')]);
    game.laneChange(1);
    expect(game.lit.has('top-1')).toBe(true);
    expect(game.lit.has('top-0')).toBe(false);
  });
  it('récompense le skill shot sur le passage qui clignote', () => {
    const { game } = setup();
    const target = `top-${game.skillLane}`;
    expect(game.light(`lane:${target}`)).toBe(2);
    game.handle([ev('rollover', target, 'top')]);
    expect(game.summary.skillShots).toBe(1);
    expect(game.score).toBeGreaterThanOrEqual(50_000);
  });
  it('enchaîne les combos rampe → orbite', () => {
    const { game } = setup();
    game.handle([ev('ramp', 'kraken', 'ramp:kraken')]);
    advance(game, 1);
    game.handle([ev('gate', 'orb-l', 'orbit-left')]);
    expect(game.combo).toBe(1);
    expect(game.summary.maxCombo).toBe(2);
  });
});

describe('multibille', () => {
  it('banque complète → verrou → trois billes verrouillées → multibille et jackpots', () => {
    const { game, world, def } = setup();
    const bank = def.drops.filter((d) => d.bank === def.rules.lockBank);
    for (let lock = 1; lock <= 3; lock++) {
      for (const d of bank) {
        world.drops.find((x) => x.id === d.id)!.down = true;
        game.handle([ev('drop', d.id, d.bank)]);
      }
      expect(game.lockLit).toBe(true);
      expect(game.light('shot:saucer')).toBe(2);
      advance(game, 1.5);
      game.handle([ev('saucer', def.rules.missionSaucer, 'saucer')]);
    }
    expect(game.multiball).toBe(true);
    expect(world.balls.length).toBeGreaterThanOrEqual(3);
    expect(game.light('shot:ramp:kraken')).toBe(2);
    for (let i = 0; i < 3; i++) game.handle([ev('ramp', 'kraken', 'ramp:kraken')]);
    expect(game.summary.jackpots).toBe(3);
    expect(game.superLit).toBe(true);
    game.handle([ev('saucer', def.rules.missionSaucer, 'saucer')]);
    expect(game.summary.superJackpots).toBe(1);
  });
  it('finit le multibille quand il ne reste qu’une bille', () => {
    const { game, world, def } = setup();
    game.locked = 2;
    game.lockLit = true;
    game.handle([ev('saucer', def.rules.missionSaucer, 'saucer')]);
    expect(game.multiball).toBe(true);
    advance(game, 20); // sauvegarde de bille écoulée
    const keep = world.balls[0];
    const others = world.balls.slice(1).map((b) => b.id);
    world.balls = [keep];
    for (const id of others) game.handle([ev('drain', 'drain', undefined, undefined, id)]);
    expect(game.multiball).toBe(false);
    expect(game.phase).toBe('play');
  });
});

describe('missions', () => {
  it('démarre au trou, progresse et rapporte sa récompense', () => {
    const { game, def } = setup();
    game.handle([ev('saucer', def.rules.missionSaucer, 'saucer')]);
    expect(game.mission?.index).toBe(0);
    const m = def.missions[0];
    const before = game.score;
    for (let i = 0; i < m.count; i++) game.handle([ev('ramp', 'kraken', 'ramp:kraken')]);
    expect(game.mission).toBeNull();
    expect(game.missionsDone).toBe(1);
    expect(game.score - before).toBeGreaterThanOrEqual(m.reward);
  });
  it('échoue quand le temps est écoulé', () => {
    const { game, def } = setup();
    game.handle([ev('saucer', def.rules.missionSaucer, 'saucer')]);
    advance(game, def.missions[0].time + 1);
    expect(game.mission).toBeNull();
    expect(game.missionsDone).toBe(0);
  });
  it('donne une extra ball à la troisième mission et ouvre le mode final à la cinquième', () => {
    const { game, def, world } = setup();
    for (let k = 0; k < def.missions.length; k++) {
      game.handle([ev('saucer', def.rules.missionSaucer, 'saucer')]);
      const m = def.missions[k];
      const shot = m.shots[0].replace('*', 'kraken');
      const type = shot.startsWith('ramp') ? 'ramp' : shot === 'drop' ? 'target' : shot === 'bumper' ? 'bumper' : shot === 'spinner' ? 'spinner' : 'gate';
      for (let i = 0; i < m.count; i++) {
        if (type === 'ramp') game.handle([ev('ramp', 'kraken', shot)]);
        else if (shot === 'drop') game.handle([ev('drop', 'tresor-0', 'tresor')]);
        else if (type === 'gate') game.handle([ev('gate', 'orb-l', 'orbit-left')]);
        else game.handle([ev(type, 'x')]);
        world.resetDropBank('tresor');
      }
      if (k === 2) expect(game.extraBalls).toBe(1);
    }
    expect(game.wizardReady).toBe(true);
    game.handle([ev('saucer', def.rules.missionSaucer, 'saucer')]);
    expect(game.wizardT).toBeGreaterThan(0);
    expect(game.modeMult()).toBe(2);
    advance(game, def.wizard.time + 1);
    expect(game.cycle).toBe(1);
    expect(game.missionsDone).toBe(0);
  });
});

describe('billes, sauvegarde de bille, tilt, fin de partie', () => {
  it('resservit la bille pendant la sauvegarde', () => {
    const { game, world } = setup();
    expect(game.ballSaveT).toBe(BALL_SAVE_LAUNCH);
    drainAll(world, game);
    expect(game.phase).toBe('play');
    expect(world.balls).toHaveLength(1);
    advance(game, 1);
    expect(world.balls[0].layer).toBe('field');
  });
  it('compte le bonus puis passe à la bille suivante', () => {
    const { game, world } = setup();
    advance(game, BALL_SAVE_LAUNCH + 1);
    for (let i = 0; i < 4; i++) game.handle([ev('bumper', 'bump-a')]);
    drainAll(world, game);
    expect(game.phase).toBe('bonus');
    expect(game.lastBonus).toBe(200);
    advance(game, BONUS_PHASE + 0.1);
    expect(game.ball).toBe(2);
    expect(game.phase).toBe('plunge');
  });
  it('déclenche le TILT au troisième avertissement et annule le bonus', () => {
    const { game, world } = setup();
    advance(game, BALL_SAVE_LAUNCH + 1);
    game.handle([ev('bumper', 'bump-a')]);
    for (let i = 0; i < 12 && !game.tilted; i++) game.nudge(1);
    expect(game.tilted).toBe(true);
    expect(world.flippersEnabled).toBe(false);
    const s = game.score;
    game.handle([ev('bumper', 'bump-a')]);
    expect(game.score).toBe(s);
    drainAll(world, game);
    expect(game.lastBonus).toBe(0);
  });
  it('termine la partie après la dernière bille', () => {
    const { game, world } = setup();
    for (let b = 0; b < 3; b++) {
      if (!world.plungerBall() && world.balls.length === 0) break;
      const pb = world.plungerBall();
      if (pb) {
        world.launch(pb, 1);
        game.handle([ev('launch', 'plunger', undefined, undefined, pb.id)]);
      }
      advance(game, BALL_SAVE_LAUNCH + 1);
      drainAll(world, game);
      advance(game, BONUS_PHASE + 0.1);
    }
    expect(game.phase).toBe('over');
    expect(game.summary.duration).toBeGreaterThan(0);
  });
  it('reprend une partie depuis un instantané', () => {
    const { game, def, world } = setup();
    game.handle([ev('bumper', 'bump-a')]);
    advance(game, BALL_SAVE_LAUNCH + 1);
    drainAll(world, game);
    advance(game, BONUS_PHASE + 0.1);
    const snap = game.snapshot();
    const rng = new Rng(1);
    const g2 = new Game(def, new World(def, rng), rng, 3, snap);
    expect(g2.ball).toBe(2);
    expect(g2.score).toBe(game.score);
    expect(g2.phase).toBe('plunge');
  });
  it('allume les lampes selon l’état', () => {
    const { game } = setup();
    expect(game.light('shootAgain')).toBe(1);
    expect(game.light('mult:2')).toBe(0);
    expect(game.light('mult:1')).toBe(1);
    expect(game.light('inconnu')).toBe(0);
  });
  it.each(['lagon', 'forge', 'jardin', 'neon'])('%s : démarre avec le message de la table', (id) => {
    const rng = new Rng(1);
    const def = getTable(id);
    const g = new Game(def, new World(def, rng), rng);
    expect(g.messages[0].big).toBe(def.name.toUpperCase());
  });
});
