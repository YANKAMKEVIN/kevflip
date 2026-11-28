import { v } from '../core/vec';
import { AIM_FROM_LEFT, AIM_FROM_RIGHT, chassis, dropBank, H, rampMouth, topLanes, W } from './chassis';
import type { TableDef } from './types';

/** Table 2 — La Forge Céleste : deux rampes croisées, un batteur haut, quatre champignons en losange. */
export function forge(): TableDef {
  const accent = '#ff8a3d';
  const c = chassis(accent);
  const lanes = topLanes([230, 290, 350]);
  const bank = dropBank('fer', v(78, 400), v(78, 486), 3, 'FER', -14);
  const ml = rampMouth('coulee', v(178, 590), AIM_FROM_RIGHT);
  const mr = rampMouth('soufflet', v(384, 590), AIM_FROM_LEFT);
  return {
    id: 'forge',
    name: 'La Forge Céleste',
    subtitle: 'Deux rampes, un batteur haut',
    guardian: 'Orfèvre Bram',
    guardianLine: 'Chaque étoile se forge au marteau. Chauffe le creuset !',
    art: 'table_forge',
    portrait: 'gardien_forge',
    theme: {
      primary: '#ff8a3d',
      secondary: '#ffd36b',
      accent,
      rail: '#c98b4a',
      railGlow: 'rgba(255,138,61,0.55)',
      rubber: '#2a1a14',
      playfieldTint: 'rgba(20,10,40,0.45)',
      dmd: '#ff7a2f',
      flipper: '#ffe7c2',
      flipperRubber: '#3b2a8a',
      bumperCap: '#ff8a3d',
      bumperRing: '#ffd36b',
    },
    width: W,
    height: H,
    walls: [...c.walls, ...lanes.walls, ...bank.walls, ...ml.walls, ...mr.walls],
    oneWays: c.oneWays,
    posts: [...c.posts, ...ml.posts, ...mr.posts],
    bumpers: [
      { id: 'bump-a', c: v(290, 180), r: 23 },
      { id: 'bump-b', c: v(238, 240), r: 23 },
      { id: 'bump-c', c: v(342, 240), r: 23 },
      { id: 'bump-d', c: v(290, 300), r: 23 },
    ],
    slings: c.slings,
    drops: bank.drops,
    targets: [
      { id: 'enclume-0', a: v(240, 450), b: v(266, 444), group: 'enclume', label: 'E' },
      { id: 'enclume-1', a: v(277, 442), b: v(303, 442), group: 'enclume', label: 'N' },
      { id: 'enclume-2', a: v(314, 444), b: v(340, 450), group: 'enclume', label: 'C' },
    ],
    rollovers: [...c.rollovers, ...lanes.rollovers],
    gates: [
      { id: 'orb-l', a: v(10, 640), b: v(60, 640), shot: 'orbit-left', dir: 1 },
      { id: 'orb-r', a: v(500, 640), b: v(550, 640), shot: 'orbit-right', dir: 1 },
    ],
    spinners: [{ id: 'spin-r', a: v(500, 600), b: v(550, 600), shot: 'spinner' }],
    ramps: [
      {
        id: 'coulee',
        entry: ml.entry,
        path: [v(178, 590), v(180, 460), v(200, 380), v(250, 345), v(330, 345), v(400, 330), v(450, 360), v(475, 450), v(480, 600), v(482, 720), v(486, 780)],
        minSpeed: 680,
        exitSpeed: 260,
        shot: 'ramp:coulee',
        width: 34,
      },
      {
        id: 'soufflet',
        entry: mr.entry,
        path: [v(384, 590), v(388, 470), v(380, 400), v(330, 370), v(230, 370), v(150, 340), v(100, 360), v(80, 450), v(76, 560), v(76, 700), v(74, 780)],
        minSpeed: 680,
        exitSpeed: 260,
        shot: 'ramp:soufflet',
        width: 34,
      },
    ],
    saucers: [{ id: 'creuset', c: v(150, 260), r: 15, eject: v(200, 160), shot: 'saucer' }],
    flippers: [...c.flippers, { id: 'flip-u', side: 'right', pivot: v(505, 470), length: 58, r0: 10, r1: 6, rest: Math.PI - 0.55, up: Math.PI + 0.35 }],
    plunger: c.plunger,
    inserts: [
      ...c.inserts,
      { key: 'shot:ramp:coulee', c: v(178, 660), shape: 'arrow', angle: -Math.PI / 2, size: 15, color: accent, label: 'COULÉE' },
      { key: 'shot:ramp:soufflet', c: v(384, 660), shape: 'arrow', angle: -Math.PI / 2, size: 15, color: '#ffd36b', label: 'SOUFFLET' },
      { key: 'shot:saucer', c: v(178, 320), shape: 'arrow', angle: -Math.PI / 2 - 0.6, size: 13, color: '#ffd36b', label: 'CREUSET' },
      { key: 'shot:orbit-left', c: v(34, 700), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#9db4ff' },
      { key: 'shot:orbit-right', c: v(526, 700), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#9db4ff' },
      { key: 'shot:drop', c: v(116, 444), shape: 'arrow', angle: Math.PI, size: 12, color: accent },
      ...[1, 2, 3, 4, 5].map((n, i) => ({ key: `mission:${n}`, c: v(220 + i * 30, 790), shape: 'star' as const, size: 10, color: '#ffd36b' })),
      { key: 'extraBall', c: v(280, 720), shape: 'round' as const, size: 11, color: '#ff5d5d', label: 'EXTRA' },
    ],
    missions: [
      { id: 'fondre', name: 'Fondre le minerai', dmd: 'FONDRE LE MINERAI', desc: 'Enchaîne 4 rampes.', shots: ['ramp:*'], count: 4, time: 45, reward: 200_000 },
      { id: 'marteler', name: 'Marteler', dmd: 'MARTELER', desc: 'Frappe 30 champignons.', shots: ['bumper'], count: 30, time: 40, reward: 250_000 },
      { id: 'tremper', name: 'La trempe', dmd: 'LA TREMPE', desc: 'Fais tomber 6 cibles FER.', shots: ['drop'], count: 6, time: 50, reward: 300_000 },
      { id: 'graver', name: 'Graver l’enclume', dmd: 'GRAVER L ENCLUME', desc: 'Touche 6 cibles ENCLUME.', shots: ['target'], count: 6, time: 45, reward: 350_000 },
      { id: 'etoile', name: 'Naissance d’une étoile', dmd: 'NAISSANCE ETOILE', desc: 'Rampes, orbites ou creuset : 6 tirs.', shots: ['ramp:*', 'orbit-*', 'saucer'], count: 6, time: 55, reward: 600_000 },
    ],
    wizard: { name: 'Supernova', dmd: 'SUPERNOVA', desc: 'Quatre billes en fusion, tout compte double.', time: 45, balls: 4 },
    rules: { topLanes: 'top', lockBank: 'fer', missionSaucer: 'creuset', jackpotShots: ['ramp:*'], lowerLanes: 'low' },
    unlock: { table: 'lagon', score: 400_000 },
  };
}
