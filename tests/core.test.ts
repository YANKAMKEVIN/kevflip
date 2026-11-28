import { describe, expect, it } from 'vitest';
import { fmtDuration, fmtScore } from '../src/core/format';
import { Rng } from '../src/core/rng';
import { alongPoly, arc, closestOnSegment, dist, mirrorX, norm, polyLength, v } from '../src/core/vec';

describe('vecteurs', () => {
  it('projette sur un segment avec bornes', () => {
    expect(closestOnSegment(v(5, 5), v(0, 0), v(10, 0))).toEqual({ q: v(5, 0), t: 0.5 });
    expect(closestOnSegment(v(-5, 5), v(0, 0), v(10, 0)).t).toBe(0);
    expect(closestOnSegment(v(50, 5), v(0, 0), v(10, 0)).t).toBe(1);
  });
  it('normalise sans diviser par zéro', () => {
    expect(norm(v(0, 0))).toEqual(v(0, 0));
    expect(norm(v(3, 4)).x).toBeCloseTo(0.6);
  });
  it('mesure et parcourt une polyligne', () => {
    const p = [v(0, 0), v(10, 0), v(10, 10)];
    expect(polyLength(p)).toBe(20);
    expect(alongPoly(p, 15).p).toEqual(v(10, 5));
    expect(alongPoly(p, 25).done).toBe(true);
  });
  it('génère un arc régulier', () => {
    const a = arc(v(0, 0), 10, 0, Math.PI, 4);
    expect(a).toHaveLength(5);
    for (const p of a) expect(dist(p, v(0, 0))).toBeCloseTo(10);
  });
  it('fait un miroir horizontal', () => {
    expect(mirrorX(v(10, 3), 50)).toEqual(v(90, 3));
  });
});

describe('aléatoire déterministe', () => {
  it('rejoue la même suite pour une même graine', () => {
    const a = new Rng(7);
    const b = new Rng(7);
    for (let i = 0; i < 50; i++) expect(a.next()).toBe(b.next());
  });
  it('reste dans les bornes', () => {
    const r = new Rng(3);
    for (let i = 0; i < 500; i++) {
      const x = r.int(2, 5);
      expect(x).toBeGreaterThanOrEqual(2);
      expect(x).toBeLessThanOrEqual(5);
    }
  });
});

describe('formatage', () => {
  it('sépare les milliers', () => {
    expect(fmtScore(1234567)).toBe('1 234 567');
    expect(fmtScore(999)).toBe('999');
  });
  it('affiche les durées', () => {
    expect(fmtDuration(42)).toBe('42 s');
    expect(fmtDuration(600)).toBe('10 min');
    expect(fmtDuration(3900)).toBe('1 h 05 min');
  });
});
