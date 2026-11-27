import type { Vec } from '../core/vec';
import type { FlipperDef } from '../tables/types';
import type { Ball, FlipperState } from './types';

export const FLIP_UP_SPEED = 30; // rad/s
export const FLIP_DOWN_SPEED = 16;
export const FLIPPER_E = 0.32;

export function makeFlipper(d: FlipperDef): FlipperState {
  return { ...d, pivot: { ...d.pivot }, angle: d.rest, omega: 0, pressed: false };
}

export function flipperTip(f: FlipperState): Vec {
  return { x: f.pivot.x + Math.cos(f.angle) * f.length, y: f.pivot.y + Math.sin(f.angle) * f.length };
}

/** Avance le batteur vers sa cible et calcule sa vitesse angulaire réelle. */
export function stepFlipper(f: FlipperState, dt: number, enabled: boolean): void {
  const target = f.pressed && enabled ? f.up : f.rest;
  const prev = f.angle;
  const speed = target === f.up ? FLIP_UP_SPEED : FLIP_DOWN_SPEED;
  const diff = target - f.angle;
  const maxStep = speed * dt;
  f.angle = Math.abs(diff) <= maxStep ? target : f.angle + Math.sign(diff) * maxStep;
  f.omega = (f.angle - prev) / dt;
}

/**
 * Collision bille / batteur (capsule à rayon variable). La vitesse du point de contact
 * (ω × r) est transmise à la bille : c'est elle qui donne la puissance des tirs.
 * Renvoie la vitesse d'impact relative, ou 0 sans contact.
 */
export function collideFlipper(f: FlipperState, b: Ball): number {
  const tip = flipperTip(f);
  const abx = tip.x - f.pivot.x;
  const aby = tip.y - f.pivot.y;
  const l2 = abx * abx + aby * aby;
  let t = ((b.p.x - f.pivot.x) * abx + (b.p.y - f.pivot.y) * aby) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = f.pivot.x + abx * t;
  const qy = f.pivot.y + aby * t;
  const rr = f.r0 + (f.r1 - f.r0) * t;
  const dx = b.p.x - qx;
  const dy = b.p.y - qy;
  const d = Math.hypot(dx, dy);
  const minD = b.r + rr;
  if (d >= minD || d < 1e-6) return 0;
  const nx = dx / d;
  const ny = dy / d;
  // Point de contact et sa vitesse due à la rotation.
  const cx = qx + nx * rr - f.pivot.x;
  const cy = qy + ny * rr - f.pivot.y;
  const vcx = -f.omega * cy;
  const vcy = f.omega * cx;
  b.p.x += nx * (minD - d);
  b.p.y += ny * (minD - d);
  const rvx = b.v.x - vcx;
  const rvy = b.v.y - vcy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const j = -(1 + FLIPPER_E) * vn;
    b.v.x += j * nx;
    b.v.y += j * ny;
    // Légère friction tangentielle quand le batteur est immobile (la bille roule le long).
    if (f.omega === 0) {
      const tx = -ny;
      const ty = nx;
      const vt = b.v.x * tx + b.v.y * ty;
      b.v.x -= tx * vt * 0.004;
      b.v.y -= ty * vt * 0.004;
    }
    return -vn;
  }
  return 0;
}
