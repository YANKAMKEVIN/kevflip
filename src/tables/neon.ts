import { v } from '../core/vec';
import { AIM_FROM_LEFT, AIM_FROM_RIGHT, chassis, dropBank, H, rampMouth, topLanes, W } from './chassis';
import type { TableDef } from './types';

/** Table 4 — Néon Kaiju : table rapide, deux rampes croisées, batteur haut gauche, banque VOLT centrale. */
export function neon(): TableDef {
  const accent = '#ff3fb4';
  const c = chassis(accent);
  const lanes = topLanes([230, 290, 350]);
  const bank = dropBank('volt', v(214, 430), v(346, 430), 4, 'VOLT', 14);
  const ml = rampMouth('autoroute', v(160, 600), AIM_FROM_RIGHT);
  const mr = rampMouth('metro', v(400, 600), AIM_FROM_LEFT);
  return {
    id: 'neon',
    name: 'Néon Kaiju',
    subtitle: 'Vitesse et combos',
    guardian: 'Volt',
    guardianLine: 'La ville ne dort jamais. Enchaîne les rampes avant la coupure !',
    art: 'table_neon',
    portrait: 'gardien_neon',
    theme: {
      primary: '#ff3fb4',
      secondary: '#3ff0ff',
      accent,
      rail: '#9fb2ff',
      railGlow: 'rgba(63,240,255,0.6)',
      rubber: '#160c2a',
      playfieldTint: 'rgba(16,4,40,0.45)',
      dmd: '#3ff0ff',
      flipper: '#f2f0ff',
      flipperRubber: '#ff3fb4',
      bumperCap: '#3ff0ff',
      bumperRing: '#ff3fb4',
    },
    width: W,
    height: H,
    walls: [...c.walls, ...lanes.walls, ...bank.walls, ...ml.walls, ...mr.walls],
    oneWays: c.oneWays,
    posts: [...c.posts, ...ml.posts, ...mr.posts],
    bumpers: [
      { id: 'bump-a', c: v(350, 200), r: 24 },
      { id: 'bump-b', c: v(410, 260), r: 24 },
      { id: 'bump-c', c: v(340, 300), r: 24 },
    ],
    slings: c.slings,
    drops: bank.drops,
    targets: [
      { id: 'kaiju-0', a: v(470, 380), b: v(490, 400), group: 'kaiju', label: 'K' },
    ],
    rollovers: [...c.rollovers, ...lanes.rollovers],
    gates: [
      { id: 'orb-l', a: v(10, 640), b: v(60, 640), shot: 'orbit-left', dir: 1 },
      { id: 'orb-r', a: v(500, 640), b: v(550, 640), shot: 'orbit-right', dir: 1 },
    ],
    spinners: [{ id: 'spin-r', a: v(500, 600), b: v(550, 600), shot: 'spinner' }],
    ramps: [
      {
        id: 'autoroute',
        entry: ml.entry,
        path: [v(160, 600), v(162, 470), v(180, 390), v(240, 360), v(330, 360), v(430, 340), v(472, 420), v(482, 560), v(484, 700), v(486, 780)],
        minSpeed: 680,
        exitSpeed: 280,
        shot: 'ramp:autoroute',
        width: 34,
      },
      {
        id: 'metro',
        entry: mr.entry,
        path: [v(400, 600), v(398, 480), v(380, 400), v(310, 385), v(220, 385), v(150, 350), v(100, 380), v(78, 480), v(76, 620), v(76, 720), v(74, 780)],
        minSpeed: 680,
        exitSpeed: 280,
        shot: 'ramp:metro',
        width: 34,
      },
    ],
    saucers: [{ id: 'reacteur', c: v(170, 250), r: 15, eject: v(190, 200), shot: 'saucer' }],
    flippers: [...c.flippers, { id: 'flip-u', side: 'left', pivot: v(54, 470), length: 58, r0: 10, r1: 6, rest: 0.55, up: -0.35 }],
    plunger: c.plunger,
    inserts: [
      ...c.inserts,
      { key: 'shot:ramp:autoroute', c: v(160, 670), shape: 'arrow', angle: -Math.PI / 2, size: 15, color: '#3ff0ff', label: 'AUTOROUTE' },
      { key: 'shot:ramp:metro', c: v(400, 670), shape: 'arrow', angle: -Math.PI / 2, size: 15, color: accent, label: 'MÉTRO' },
      { key: 'shot:saucer', c: v(200, 310), shape: 'arrow', angle: -Math.PI / 2 - 0.5, size: 13, color: '#ffe14d', label: 'RÉACTEUR' },
      { key: 'shot:orbit-left', c: v(34, 700), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#3ff0ff' },
      { key: 'shot:orbit-right', c: v(526, 700), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#3ff0ff' },
      { key: 'shot:drop', c: v(280, 480), shape: 'arrow', angle: -Math.PI / 2, size: 12, color: '#ffe14d' },
      ...[1, 2, 3, 4, 5].map((n, i) => ({ key: `mission:${n}`, c: v(220 + i * 30, 790), shape: 'star' as const, size: 10, color: '#3ff0ff' })),
      { key: 'extraBall', c: v(280, 720), shape: 'round' as const, size: 11, color: '#ffe14d', label: 'EXTRA' },
    ],
    missions: [
      { id: 'course', name: 'Course de nuit', dmd: 'COURSE DE NUIT', desc: 'Prends 4 rampes.', shots: ['ramp:*'], count: 4, time: 45, reward: 250_000 },
      { id: 'surcharge', name: 'Surcharge', dmd: 'SURCHARGE', desc: 'Frappe 30 champignons.', shots: ['bumper'], count: 30, time: 40, reward: 300_000 },
      { id: 'piratage', name: 'Piratage', dmd: 'PIRATAGE', desc: 'Fais tomber 4 cibles VOLT.', shots: ['drop'], count: 4, time: 45, reward: 350_000 },
      { id: 'boucle', name: 'Boucle infinie', dmd: 'BOUCLE INFINIE', desc: 'Réussis 4 orbites.', shots: ['orbit-*', 'spinner'], count: 4, time: 45, reward: 450_000 },
      { id: 'megavolt', name: 'Mégavolt', dmd: 'MEGAVOLT', desc: 'Rampes ou réacteur : 6 tirs.', shots: ['ramp:*', 'saucer'], count: 6, time: 55, reward: 750_000 },
    ],
    wizard: { name: 'Overdrive', dmd: 'OVERDRIVE', desc: 'Quatre billes, la ville en surtension, tout compte double.', time: 45, balls: 4 },
    rules: { topLanes: 'top', lockBank: 'volt', missionSaucer: 'reacteur', jackpotShots: ['ramp:*', 'orbit-*'], lowerLanes: 'low' },
    unlock: { table: 'jardin', score: 800_000 },
  };
}
