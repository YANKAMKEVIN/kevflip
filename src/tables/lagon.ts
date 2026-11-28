import { v } from '../core/vec';
import { AIM_FROM_RIGHT, chassis, dropBank, H, rampMouth, topLanes, W } from './chassis';
import type { TableDef } from './types';

/** Table 1 — Le Lagon des Corsaires : table d'initiation, une rampe, une épave, beaucoup de champignons. */
export function lagon(): TableDef {
  const accent = '#3ee6d0';
  const c = chassis(accent);
  const lanes = topLanes([230, 290, 350]);
  const bank = dropBank('tresor', v(470, 420), v(470, 560), 5, 'TRSOR', 16);
  const mouth = rampMouth('kraken', v(168, 572), AIM_FROM_RIGHT);
  return {
    id: 'lagon',
    name: 'Le Lagon des Corsaires',
    subtitle: 'Table d’initiation',
    guardian: 'Capitaine Maréa',
    guardianLine: 'Le Kraken dort sous l’épave. Réveille-le… et rafle le trésor.',
    art: 'table_lagon',
    portrait: 'gardien_lagon',
    theme: {
      primary: '#3ee6d0',
      secondary: '#ffcf5a',
      accent,
      rail: '#d9c08a',
      railGlow: 'rgba(62,230,208,0.55)',
      rubber: '#1b2a3a',
      playfieldTint: 'rgba(4,30,44,0.42)',
      dmd: '#ffb347',
      flipper: '#fff4d6',
      flipperRubber: '#e0463c',
      bumperCap: '#ffcf5a',
      bumperRing: '#3ee6d0',
    },
    width: W,
    height: H,
    walls: [...c.walls, ...lanes.walls, ...bank.walls, ...mouth.walls],
    oneWays: c.oneWays,
    posts: [...c.posts, ...mouth.posts],
    bumpers: [
      { id: 'bump-a', c: v(290, 205), r: 26 },
      { id: 'bump-b', c: v(228, 280), r: 26 },
      { id: 'bump-c', c: v(352, 280), r: 26 },
    ],
    slings: c.slings,
    drops: bank.drops,
    targets: [
      { id: 'perle-0', a: v(250, 430), b: v(276, 424), group: 'perle', label: 'P' },
      { id: 'perle-1', a: v(286, 422), b: v(312, 422), group: 'perle', label: 'R' },
      { id: 'perle-2', a: v(322, 424), b: v(348, 430), group: 'perle', label: 'L' },
    ],
    rollovers: [...c.rollovers, ...lanes.rollovers],
    gates: [
      { id: 'orb-l', a: v(10, 640), b: v(70, 640), shot: 'orbit-left', dir: 1 },
      { id: 'orb-r', a: v(486, 640), b: v(550, 640), shot: 'orbit-right', dir: 1 },
    ],
    spinners: [{ id: 'spin-l', a: v(12, 600), b: v(62, 600), shot: 'spinner' }],
    ramps: [
      {
        id: 'kraken',
        entry: mouth.entry,
        path: [v(168, 572), v(166, 440), v(150, 340), v(112, 285), v(66, 300), v(44, 380), v(46, 520), v(60, 650), v(80, 760), v(80, 780)],
        minSpeed: 680,
        exitSpeed: 260,
        shot: 'ramp:kraken',
        width: 36,
      },
    ],
    saucers: [{ id: 'epave', c: v(410, 390), r: 15, eject: v(-170, 300), shot: 'saucer' }],
    flippers: c.flippers,
    plunger: c.plunger,
    inserts: [
      ...c.inserts,
      { key: 'shot:ramp:kraken', c: v(167, 640), shape: 'arrow', angle: -Math.PI / 2, size: 15, color: accent, label: 'KRAKEN' },
      { key: 'shot:saucer', c: v(395, 470), shape: 'arrow', angle: -Math.PI / 2 - 0.25, size: 14, color: '#ffcf5a', label: 'ÉPAVE' },
      { key: 'shot:orbit-left', c: v(36, 700), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#7ad7ff' },
      { key: 'shot:orbit-right', c: v(518, 700), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#7ad7ff' },
      { key: 'shot:drop', c: v(430, 490), shape: 'arrow', angle: 0, size: 12, color: '#ffcf5a' },
      ...[1, 2, 3, 4, 5].map((n, i) => ({ key: `mission:${n}`, c: v(214 + i * 30, 790), shape: 'star' as const, size: 10, color: '#ffcf5a' })),
      { key: 'extraBall', c: v(274, 720), shape: 'round' as const, size: 11, color: '#ff8c42', label: 'EXTRA' },
    ],
    missions: [
      { id: 'abordage', name: 'Abordage', dmd: 'ABORDAGE', desc: 'Prends la rampe du Kraken 3 fois.', shots: ['ramp:*'], count: 3, time: 45, reward: 150_000 },
      { id: 'coffre', name: 'Coffre englouti', dmd: 'COFFRE ENGLOUTI', desc: 'Fais tomber 5 cibles TRÉSOR.', shots: ['drop'], count: 5, time: 45, reward: 200_000 },
      { id: 'tempete', name: 'Tempête', dmd: 'TEMPETE', desc: 'Frappe 25 champignons.', shots: ['bumper'], count: 25, time: 40, reward: 250_000 },
      { id: 'carte', name: 'La carte', dmd: 'LA CARTE', desc: 'Réussis 4 orbites ou spinners.', shots: ['orbit-*', 'spinner'], count: 4, time: 45, reward: 300_000 },
      { id: 'kraken', name: 'Le Kraken', dmd: 'LE KRAKEN', desc: 'Rampe ou épave : 5 tirs.', shots: ['ramp:*', 'saucer'], count: 5, time: 50, reward: 500_000 },
    ],
    wizard: { name: 'Fureur du Kraken', dmd: 'FUREUR DU KRAKEN', desc: 'Quatre billes, tout compte double.', time: 45, balls: 4 },
    rules: { topLanes: 'top', lockBank: 'tresor', missionSaucer: 'epave', jackpotShots: ['ramp:*', 'orbit-*'], lowerLanes: 'low' },
    unlock: null,
  };
}
