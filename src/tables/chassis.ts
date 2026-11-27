import { arc, v, type Vec } from '../core/vec';
import type { DropDef, FlipperDef, InsertDef, OneWayDef, PlungerDef, PostDef, RolloverDef, SegmentDef, SlingDef, WallDef } from './types';

/**
 * Châssis commun à toutes les tables : coque, couloir de lancement, slingshots,
 * couloirs bas (inlanes/outlanes), batteurs. Chaque table y ajoute son plateau supérieur.
 */
export const W = 600;
export const H = 1100;
/** Axe central de la zone jouable (hors couloir de lancement). */
export const CX = 280;
export const LANE_X0 = 550;
export const LANE_X1 = 590;

export const mirror = (p: Vec): Vec => v(2 * CX - p.x, p.y);

export interface Chassis {
  walls: WallDef[];
  oneWays: OneWayDef[];
  posts: PostDef[];
  slings: SlingDef[];
  flippers: FlipperDef[];
  rollovers: RolloverDef[];
  plunger: PlungerDef;
  inserts: InsertDef[];
}

export function chassis(accent: string): Chassis {
  const top = arc(v(300, 300), 290, Math.PI, 2 * Math.PI, 36);
  const shell: Vec[] = [v(10, 1130), v(10, 300), ...top.slice(1, -1), v(590, 300), v(LANE_X1, 1080), v(LANE_X0, 1080), v(LANE_X0, 330)];
  const lA = v(112, 815);
  const lB = v(112, 900);
  const lC = v(168, 936);
  const rA = mirror(lA);
  const rB = mirror(lB);
  const rC = mirror(lC);
  const walls: WallDef[] = [
    { points: shell, kind: 'rail' },
    { points: [v(48, 790), v(48, 894), v(201, 977)], kind: 'guide' },
    { points: [mirror(v(48, 790)), mirror(v(48, 894)), mirror(v(201, 977))], kind: 'guide' },
  ];
  const slings: SlingDef[] = [
    { id: 'sling-l', a: lA, b: lC, kick: 430, body: [lA, lB, lC] },
    { id: 'sling-r', a: rA, b: rC, kick: 430, body: [rA, rB, rC] },
  ];
  const flippers: FlipperDef[] = [
    { id: 'flip-l', side: 'left', pivot: v(196, 988), length: 74, r0: 12, r1: 6.5, rest: 0.5, up: -0.45 },
    { id: 'flip-r', side: 'right', pivot: mirror(v(196, 988)), length: 74, r0: 12, r1: 6.5, rest: Math.PI - 0.5, up: Math.PI + 0.45 },
  ];
  const rollovers: RolloverDef[] = [
    { id: 'out-l', c: v(29, 860), r: 13, group: 'low', label: 'OUT' },
    { id: 'in-l', c: v(80, 860), r: 13, group: 'low', label: 'IN' },
    { id: 'in-r', c: mirror(v(80, 860)), r: 13, group: 'low', label: 'IN' },
    { id: 'out-r', c: mirror(v(29, 860)), r: 13, group: 'low', label: 'OUT' },
  ];
  const inserts: InsertDef[] = [
    { key: 'shootAgain', c: v(CX, 1070), shape: 'round', size: 13, color: '#ff4d6d', label: 'REJOUE' },
    ...[2, 3, 4, 5, 6].map((m, i): InsertDef => ({ key: `mult:${m}`, c: v(CX - 50 + i * 25, 925), shape: 'round', size: 9, color: '#ffd166', label: `${m}x` })),
    ...[1, 2, 3].map((n, i): InsertDef => ({ key: `lock:${n}`, c: v(CX - 26 + i * 26, 880), shape: 'tri', size: 9, color: accent, label: '' })),
  ];
  return {
    walls,
    oneWays: [
      { id: 'lane-gate', a: v(LANE_X0, 330), b: v(LANE_X1, 290), hidden: false },
      // Porte de l'orbite gauche : laisse monter la bille, renvoie le lancer vers le plateau.
      { id: 'orbit-gate', a: v(10, 268), b: v(70, 322), hidden: false },
    ],
    posts: [
      { c: v(48, 790), r: 6 },
      { c: mirror(v(48, 790)), r: 6 },
    ],
    slings,
    flippers,
    rollovers,
    plunger: { rest: v(570, 1068), minPower: 1000, maxPower: 2350, laneTop: 330, laneX0: LANE_X0, laneX1: LANE_X1 },
    inserts,
  };
}

/** Passages du haut séparés par de petits guides ; renvoie murs + capteurs. */
export function topLanes(xs: number[], y = 92, prefix = 'top'): { walls: WallDef[]; rollovers: RolloverDef[] } {
  const step = xs.length > 1 ? xs[1] - xs[0] : 60;
  const guides = [...xs.map((x) => x - step / 2), xs[xs.length - 1] + step / 2];
  return {
    walls: guides.map((gx) => ({ points: [v(gx, y - 30), v(gx, y + 28)], kind: 'metal' as const })),
    rollovers: xs.map((x, i) => ({ id: `${prefix}-${i}`, c: v(x, y), r: 12, group: prefix, label: '' })),
  };
}

/** Banque de cibles tombantes alignées entre deux points, avec mur d'appui optionnel décalé. */
export function dropBank(bank: string, from: Vec, to: Vec, n: number, labels: string, backing?: number): { drops: DropDef[]; walls: WallDef[] } {
  const drops: DropDef[] = [];
  const gap = 0.12;
  for (let i = 0; i < n; i++) {
    const t0 = (i + gap) / n;
    const t1 = (i + 1 - gap) / n;
    drops.push({
      id: `${bank}-${i}`,
      bank,
      a: v(from.x + (to.x - from.x) * t0, from.y + (to.y - from.y) * t0),
      b: v(from.x + (to.x - from.x) * t1, from.y + (to.y - from.y) * t1),
      label: labels[i] ?? '',
    });
  }
  const walls: WallDef[] = [];
  if (backing !== undefined) {
    // Mur parallèle décalé le long de la normale gauche de from→to (valeur négative : autre côté).
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const l = Math.hypot(dx, dy);
    const nx = (-dy / l) * -backing;
    const ny = (dx / l) * -backing;
    walls.push({ points: [v(from.x + nx, from.y + ny), v(to.x + nx, to.y + ny)], kind: 'metal' });
  }
  return { drops, walls };
}

/** Points de visée typiques : milieu des batteurs bas (gauche, droit). */
export const AIM_FROM_LEFT = v(232, 1000);
export const AIM_FROM_RIGHT = v(328, 1000);

/**
 * Embouchure de rampe orientée vers le batteur qui la vise : ligne d'entrée perpendiculaire
 * à l'axe de tir, deux guides métalliques et deux poteaux en caoutchouc.
 */
export function rampMouth(id: string, c: Vec, from: Vec, width = 64, depth = 40): { entry: SegmentDef; walls: WallDef[]; posts: PostDef[] } {
  const dx = c.x - from.x;
  const dy = c.y - from.y;
  const l = Math.hypot(dx, dy);
  const d = v(dx / l, dy / l);
  const u = v(-d.y, d.x);
  const a = v(c.x - (u.x * width) / 2, c.y - (u.y * width) / 2);
  const b = v(c.x + (u.x * width) / 2, c.y + (u.y * width) / 2);
  const back = (p: Vec): Vec => v(p.x - d.x * depth, p.y - d.y * depth);
  return {
    entry: { id: `${id}-in`, a, b },
    walls: [
      { points: [back(a), a], kind: 'metal' },
      { points: [back(b), b], kind: 'metal' },
    ],
    posts: [
      { c: back(a), r: 6 },
      { c: back(b), r: 6 },
    ],
  };
}
