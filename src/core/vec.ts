/** Petite algèbre 2D sans allocation superflue (les fonctions renvoient de nouveaux objets simples). */
export interface Vec {
  x: number;
  y: number;
}

export const v = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, s: number): Vec => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;
export const len = (a: Vec): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

export function norm(a: Vec): Vec {
  const l = Math.hypot(a.x, a.y);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
}

/** Normale gauche (rotation de -90° en repère écran y vers le bas). */
export const perp = (a: Vec): Vec => ({ x: a.y, y: -a.x });

/** Point le plus proche de p sur le segment [a,b] ; renvoie aussi le paramètre t. */
export function closestOnSegment(p: Vec, a: Vec, b: Vec): { q: Vec; t: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const l2 = abx * abx + aby * aby;
  let t = l2 > 0 ? ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2 : 0;
  t = clamp(t, 0, 1);
  return { q: { x: a.x + abx * t, y: a.y + aby * t }, t };
}

/** Points d'un arc de cercle (angles en radians, repère écran). */
export function arc(c: Vec, r: number, a0: number, a1: number, steps: number): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
  }
  return out;
}

/** Longueur d'une polyligne. */
export function polyLength(pts: Vec[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** Position et direction à l'abscisse curviligne s le long d'une polyligne. */
export function alongPoly(pts: Vec[], s: number): { p: Vec; dir: Vec; done: boolean } {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1], pts[i]);
    if (acc + seg >= s) {
      const t = seg > 0 ? (s - acc) / seg : 0;
      const a = pts[i - 1];
      const b = pts[i];
      return { p: { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }, dir: norm(sub(b, a)), done: false };
    }
    acc += seg;
  }
  const n = pts.length;
  return { p: { ...pts[n - 1] }, dir: norm(sub(pts[n - 1], pts[n - 2])), done: true };
}

/** Miroir horizontal autour de l'axe x = cx. */
export const mirrorX = (p: Vec, cx: number): Vec => ({ x: 2 * cx - p.x, y: p.y });
