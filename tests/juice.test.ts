import { describe, expect, it } from 'vitest';
import { animPopup, borneX, COMETE_MIN, intensiteComete, onde, ONDE, placerPopup, ralenti, stylePopup } from '../src/render/juice';

describe('juice du flipper', () => {
  it('les chiffres grossissent avec les points', () => {
    const t = [1_000, 5_000, 25_000, 100_000].map((p) => stylePopup(p).taille);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1]);
    expect(stylePopup(100_000).vie).toBeGreaterThan(stylePopup(1_000).vie);
  });

  it('un chiffre jaillit, dépasse puis se pose', () => {
    expect(animPopup(0, 1).echelle).toBeCloseTo(0.3, 2);
    let max = 0;
    for (let a = 0; a <= 0.18; a += 0.005) max = Math.max(max, animPopup(a, 1).echelle);
    expect(max).toBeGreaterThan(1.25);
    expect(animPopup(0.3, 1).echelle).toBe(1);
  });

  it('un chiffre monte puis s\'efface à la fin de sa vie', () => {
    expect(animPopup(0.5, 1).dy).toBeLessThan(animPopup(0.1, 1).dy);
    expect(animPopup(0.3, 1).alpha).toBe(1);
    expect(animPopup(0.99, 1).alpha).toBeLessThan(0.1);
  });

  it("l'onde s'élargit, s'amincit et disparaît", () => {
    const a = onde(0.02)!;
    const b = onde(0.25)!;
    expect(b.r).toBeGreaterThan(a.r);
    expect(b.alpha).toBeLessThan(a.alpha);
    expect(b.epaisseur).toBeLessThan(a.epaisseur);
    expect(onde(ONDE)).toBeNull();
    expect(onde(-0.1)).toBeNull();
  });

  it('la comète suit la vitesse', () => {
    expect(intensiteComete(COMETE_MIN)).toBe(0);
    expect(intensiteComete(900)).toBeGreaterThan(0);
    expect(intensiteComete(2400)).toBeGreaterThan(intensiteComete(900));
    expect(intensiteComete(9000)).toBe(1);
  });

  it('le ralenti grandit avec le moment, et disparaît en mouvement réduit', () => {
    expect(ralenti('superJackpot', false).duree).toBeGreaterThan(ralenti('jackpot', false).duree);
    expect(ralenti('jackpot', false).facteur).toBeLessThan(1);
    expect(ralenti('multibille', true)).toEqual({ duree: 0, facteur: 1 });
  });

  it('les chiffres du même coin s\'empilent au lieu de se recouvrir', () => {
    expect(placerPopup(100, 200, 14, [])).toBe(200);
    const y = placerPopup(100, 200, 14, [{ x: 105, y: 200, age: 0.1, taille: 20 }]);
    expect(y).toBeLessThan(200 - 17);
    expect(placerPopup(100, 200, 14, [{ x: 105, y: 200, age: 0.9, taille: 20 }])).toBe(200);
    expect(placerPopup(100, 200, 14, [{ x: 300, y: 200, age: 0.1, taille: 20 }])).toBe(200);
  });

  it('un chiffre reste dans la table', () => {
    expect(borneX(10, '+10 000', 20, 600)).toBeGreaterThan(55);
    expect(borneX(595, '+10 000', 20, 600)).toBeLessThan(545);
    expect(borneX(300, '+10 000', 20, 600)).toBe(300);
  });
});
