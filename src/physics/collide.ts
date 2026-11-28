import type { Vec } from '../core/vec';
import type { Ball } from './types';

/**
 * Collision bille / segment statique (extrémités arrondies). Corrige la pénétration,
 * réfléchit la composante normale avec restitution e. Renvoie la vitesse d'impact (0 si aucun contact).
 */
export function segmentHit(b: Ball, a: Vec, c: Vec, e: number, friction: number): number {
  const abx = c.x - a.x;
  const aby = c.y - a.y;
  const l2 = abx * abx + aby * aby;
  let t = l2 > 0 ? ((b.p.x - a.x) * abx + (b.p.y - a.y) * aby) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = a.x + abx * t;
  const qy = a.y + aby * t;
  const dx = b.p.x - qx;
  const dy = b.p.y - qy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= b.r * b.r) return 0;
  const d = Math.sqrt(d2);
  let nx: number;
  let ny: number;
  if (d < 1e-6) {
    // Centre exactement sur le segment : on repousse selon la normale gauche.
    const l = Math.sqrt(l2) || 1;
    nx = aby / l;
    ny = -abx / l;
  } else {
    nx = dx / d;
    ny = dy / d;
  }
  b.p.x = qx + nx * b.r;
  b.p.y = qy + ny * b.r;
  const vn = b.v.x * nx + b.v.y * ny;
  if (vn >= 0) return 0;
  b.v.x -= (1 + e) * vn * nx;
  b.v.y -= (1 + e) * vn * ny;
  if (friction > 0) {
    const tx = -ny;
    const ty = nx;
    const vt = b.v.x * tx + b.v.y * ty;
    b.v.x -= tx * vt * friction;
    b.v.y -= ty * vt * friction;
  }
  return -vn;
}

/** Collision bille / cercle fixe ; `kick` ajoute une impulsion (champignon). */
export function circleHit(b: Ball, c: Vec, r: number, e: number, kick: number): number {
  const dx = b.p.x - c.x;
  const dy = b.p.y - c.y;
  const min = r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return 0;
  const d = Math.sqrt(d2) || 1e-6;
  const nx = dx / d;
  const ny = dy / d;
  b.p.x = c.x + nx * min;
  b.p.y = c.y + ny * min;
  const vn = b.v.x * nx + b.v.y * ny;
  if (vn >= 0 && kick === 0) return 0;
  if (vn < 0) {
    b.v.x -= (1 + e) * vn * nx;
    b.v.y -= (1 + e) * vn * ny;
  }
  if (kick > 0) {
    b.v.x += nx * kick;
    b.v.y += ny * kick;
  }
  return Math.max(-vn, kick > 0 ? 1 : 0);
}

/**
 * Le déplacement p0→p1 franchit-il la ligne [a,b] ? Renvoie +1 si le franchissement
 * va dans le sens de la normale gauche de a→b, -1 dans l'autre sens, 0 sinon.
 */
export function crossed(p0: Vec, p1: Vec, a: Vec, b: Vec): -1 | 0 | 1 {
  const nx = b.y - a.y;
  const ny = -(b.x - a.x);
  const s0 = (p0.x - a.x) * nx + (p0.y - a.y) * ny;
  const s1 = (p1.x - a.x) * nx + (p1.y - a.y) * ny;
  if ((s0 < 0 && s1 < 0) || (s0 > 0 && s1 > 0) || s0 === s1) return 0;
  // Point d'intersection le long de [a,b].
  const t = s0 / (s0 - s1);
  const ix = p0.x + (p1.x - p0.x) * t;
  const iy = p0.y + (p1.y - p0.y) * t;
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const u = ((ix - a.x) * abx + (iy - a.y) * aby) / (abx * abx + aby * aby);
  if (u < 0 || u > 1) return 0;
  return s1 > s0 ? 1 : -1;
}
