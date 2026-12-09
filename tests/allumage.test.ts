import { describe, expect, it } from 'vitest';
import { DUREE, MONTEE, NOIR, SECTIONS, departsSalves, front, instantPassage, lampe, relais, salve, voile } from '../src/render/allumage';

const H = 1000;

describe('mise sous tension de la table', () => {
  it('la vague remonte du bas vers le haut, sans revenir en arrière', () => {
    expect(front(0, H)).toBe(H);
    expect(front(MONTEE, H)).toBe(0);
    let prev = H;
    for (let t = 0; t <= MONTEE; t += 0.05) {
      const f = front(t, H);
      expect(f).toBeLessThanOrEqual(prev);
      prev = f;
    }
  });

  it('le haut reste éteint tant que la vague n’est pas passée, le bas est allumé', () => {
    const t = MONTEE / 2;
    const f = front(t, H);
    expect(voile(t, f - 10, H)).toBe(NOIR);
    expect(voile(t, f + 10, H)).toBe(0);
    expect(voile(MONTEE, 0, H)).toBe(0);
    expect(voile(0, 10, H)).toBe(NOIR);
  });

  it('instantPassage inverse bien la vague', () => {
    for (const y of [0, 120, 500, 870, H]) {
      const t = instantPassage(y, H);
      expect(front(t, H)).toBeCloseTo(y, 3);
    }
  });

  it('chaque lampe s’allume au passage du front, puis pendant les deux salves', () => {
    const y = 600;
    const t = instantPassage(y, H);
    expect(lampe(t - 0.01, y, H)).toBe(false);
    expect(lampe(t + 0.1, y, H)).toBe(true);
    expect(lampe(t + 0.35, y, H)).toBe(false);
    expect(salve(1.5)).toBe(true);
    expect(lampe(1.5, 50, H)).toBe(true);
    expect(lampe(1.7, 50, H)).toBe(false);
    expect(lampe(1.9, 900, H)).toBe(true);
    expect(lampe(DUREE + 0.1, 900, H)).toBe(false);
  });

  it('un claquement de relais par section, du bas vers le haut, puis deux salves', () => {
    const vus: number[] = [];
    let t = 0;
    while (t < DUREE) {
      const n = t + 1 / 60;
      vus.push(...relais(t, n));
      t = n;
    }
    expect(vus).toEqual([...Array(SECTIONS).keys()]);
    expect(departsSalves(0, DUREE)).toEqual([0, 1]);
    expect(departsSalves(1.5, 1.6)).toEqual([]);
  });

  it('court : la table est pleinement allumée en moins de 2,5 s', () => {
    expect(DUREE).toBeLessThan(2.5);
    expect(MONTEE).toBeLessThan(DUREE);
  });
});
