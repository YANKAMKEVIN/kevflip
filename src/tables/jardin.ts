import { v } from '../core/vec';
import { AIM_FROM_LEFT, chassis, dropBank, H, rampMouth, topLanes, W } from './chassis';
import type { TableDef } from './types';

/** Table 3 — Le Jardin de Minuit : deux spinners, la mare centrale, deux banques de cibles, une liane qui traverse. */
export function jardin(): TableDef {
  const accent = '#c58cff';
  const c = chassis(accent);
  const lanes = topLanes([215, 265, 315, 365]);
  const left = dropBank('petale', v(96, 420), v(96, 504), 3, 'LUN', -14);
  const right = dropBank('pistil', v(464, 504), v(464, 420), 3, 'AIR', -14);
  const mouth = rampMouth('liane', v(398, 600), AIM_FROM_LEFT);
  return {
    id: 'jardin',
    name: 'Le Jardin de Minuit',
    subtitle: 'Spinners et lucioles',
    guardian: 'Lune',
    guardianLine: 'Les lucioles s’éveillent quand tu fais tourner les hélices.',
    art: 'table_jardin',
    portrait: 'gardien_jardin',
    theme: {
      primary: '#c58cff',
      secondary: '#7dffb2',
      accent,
      rail: '#b7c4d8',
      railGlow: 'rgba(197,140,255,0.55)',
      rubber: '#1d1430',
      playfieldTint: 'rgba(14,8,34,0.42)',
      dmd: '#b98cff',
      flipper: '#eef6ff',
      flipperRubber: '#2fbf7a',
      bumperCap: '#7dffb2',
      bumperRing: '#c58cff',
    },
    width: W,
    height: H,
    walls: [...c.walls, ...lanes.walls, ...left.walls, ...right.walls, ...mouth.walls],
    oneWays: c.oneWays,
    posts: [...c.posts, ...mouth.posts, { c: v(220, 600), r: 9 }],
    bumpers: [
      { id: 'bump-a', c: v(290, 205), r: 25 },
      { id: 'bump-b', c: v(222, 275), r: 25 },
      { id: 'bump-c', c: v(358, 275), r: 25 },
    ],
    slings: c.slings,
    drops: [...left.drops, ...right.drops],
    targets: [],
    rollovers: [...c.rollovers, ...lanes.rollovers],
    gates: [
      { id: 'orb-l', a: v(10, 660), b: v(60, 660), shot: 'orbit-left', dir: 1 },
      { id: 'orb-r', a: v(500, 660), b: v(550, 660), shot: 'orbit-right', dir: 1 },
    ],
    spinners: [
      { id: 'spin-l', a: v(12, 610), b: v(62, 610), shot: 'spinner' },
      { id: 'spin-r', a: v(498, 610), b: v(548, 610), shot: 'spinner' },
    ],
    ramps: [
      {
        id: 'liane',
        entry: mouth.entry,
        path: [v(398, 600), v(404, 470), v(420, 380), v(400, 330), v(330, 345), v(270, 380), v(190, 370), v(130, 330), v(90, 360), v(72, 470), v(76, 620), v(78, 720), v(80, 780)],
        minSpeed: 680,
        exitSpeed: 260,
        shot: 'ramp:liane',
        width: 34,
      },
    ],
    saucers: [{ id: 'mare', c: v(280, 470), r: 17, eject: v(-150, 280), shot: 'saucer' }],
    flippers: c.flippers,
    plunger: c.plunger,
    inserts: [
      ...c.inserts,
      { key: 'shot:ramp:liane', c: v(398, 670), shape: 'arrow', angle: -Math.PI / 2, size: 15, color: '#7dffb2', label: 'LIANE' },
      { key: 'shot:saucer', c: v(280, 540), shape: 'arrow', angle: -Math.PI / 2, size: 14, color: accent, label: 'MARE' },
      { key: 'shot:spinner', c: v(36, 720), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#7dffb2' },
      { key: 'shot:orbit-right', c: v(524, 720), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#7dffb2' },
      { key: 'shot:drop', c: v(150, 462), shape: 'arrow', angle: Math.PI, size: 12, color: accent },
      ...[1, 2, 3, 4, 5].map((n, i) => ({ key: `mission:${n}`, c: v(220 + i * 30, 790), shape: 'star' as const, size: 10, color: '#7dffb2' })),
      { key: 'extraBall', c: v(280, 720), shape: 'round' as const, size: 11, color: '#ff7ab8', label: 'EXTRA' },
    ],
    missions: [
      { id: 'lucioles', name: 'Lucioles', dmd: 'LUCIOLES', desc: 'Fais tourner les hélices 6 fois.', shots: ['spinner'], count: 6, time: 45, reward: 200_000 },
      { id: 'eclosion', name: 'Éclosion', dmd: 'ECLOSION', desc: 'Fais tomber 6 pétales.', shots: ['drop'], count: 6, time: 50, reward: 250_000 },
      { id: 'rosee', name: 'Rosée', dmd: 'ROSEE', desc: 'Plonge 3 fois dans la mare.', shots: ['saucer'], count: 3, time: 50, reward: 300_000 },
      { id: 'envol', name: 'Envol', dmd: 'ENVOL', desc: 'Prends la liane 3 fois.', shots: ['ramp:*'], count: 3, time: 45, reward: 400_000 },
      { id: 'nuit', name: 'Nuit blanche', dmd: 'NUIT BLANCHE', desc: 'Passe 10 couloirs.', shots: ['lane'], count: 10, time: 50, reward: 600_000 },
    ],
    wizard: { name: 'Pleine Lune', dmd: 'PLEINE LUNE', desc: 'Quatre billes au clair de lune, tout compte double.', time: 45, balls: 4 },
    rules: { topLanes: 'top', lockBank: 'petale', missionSaucer: 'mare', jackpotShots: ['ramp:*', 'spinner', 'orbit-*'], lowerLanes: 'low' },
    unlock: { table: 'forge', score: 600_000 },
  };
}
