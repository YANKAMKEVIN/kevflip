import { describe, expect, it } from 'vitest';
import { DMD_W, DmdBuffer, DmdDirector, panOffset } from '../src/render/dmd';
import { dmdText, glyph } from '../src/render/font5x7';
import { allTables } from '../src/tables/index';

const state = { score: 1234567, ball: 2, balls: 3, mult: 3, status: null, phase: 'play' };

describe('afficheur à points', () => {
  it('a des glyphes complets de 5×7', () => {
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 !?.,:-+/%()*#<>\'') expect(glyph(ch)).toHaveLength(35);
  });
  it('normalise accents et caractères inconnus', () => {
    expect(dmdText('Épave à Noël')).toBe('EPAVE A NO L');
  });
  it('fait tenir tous les textes de missions', () => {
    for (const t of allTables()) {
      for (const m of t.missions) expect(DmdBuffer.width(m.dmd, DmdBuffer.fitScale(m.dmd))).toBeLessThanOrEqual(DMD_W);
      expect(DmdBuffer.width(t.wizard.dmd, 1)).toBeLessThanOrEqual(DMD_W);
    }
  });
  it('dessine le score quand aucun message n’est en cours', () => {
    const d = new DmdDirector();
    d.update(0.016, state, 0);
    expect(d.buf.lit()).toBeGreaterThan(100);
  });
  it('enchaîne les messages et donne la priorité aux jackpots', () => {
    const d = new DmdDirector();
    d.push([{ big: 'BILLE 2', dur: 2, style: 'plain' }]);
    d.update(0.01, state, 0);
    expect(d.message?.big).toBe('BILLE 2');
    d.push([{ big: 'JACKPOT', dur: 1, style: 'jackpot' }]);
    expect(d.message?.big).toBe('JACKPOT');
    d.update(1.2, state, 1);
    d.update(0.01, state, 1);
    expect(d.message).toBeNull();
  });
});

/** Colonnes allumées extrêmes du tampon (texte rogné = colonne 0 ou 127 allumée). */
function litSpan(b: DmdBuffer, y0 = 0, y1 = 32): [number, number] {
  let lo = 999;
  let hi = -1;
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < DMD_W; x++)
      if (b.px[y * DMD_W + x]) {
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
  return [lo, hi];
}

describe('afficheur : textes trop larges', () => {
  it('le va-et-vient part de 0, atteint le dépassement complet puis revient', () => {
    expect(panOffset(0, 3)).toBe(0);
    expect(panOffset(10, 0.2)).toBe(0);
    const seen = new Set<number>();
    for (let t = 0; t < 3; t += 0.02) seen.add(panOffset(10, t));
    expect(Math.min(...seen)).toBe(0);
    expect(Math.max(...seen)).toBe(10);
  });
  it('ne rogne jamais le nom d’une table : on voit le début puis la fin', () => {
    for (const t of allTables()) {
      const d = new DmdDirector();
      d.push([{ big: t.name.toUpperCase(), small: 'TIRE LE LANCEUR', dur: 2.6, style: 'plain' }]);
      d.update(0.01, state, 0);
      const [lo0, hi0] = litSpan(d.buf, 0, 20);
      expect(lo0).toBeGreaterThanOrEqual(1);
      let reachedEnd = hi0 <= DMD_W - 2;
      for (let i = 0; i < 120 && !reachedEnd; i++) {
        d.update(0.02, state, 0);
        reachedEnd = litSpan(d.buf, 0, 20)[1] <= DMD_W - 2;
      }
      expect(reachedEnd, t.name).toBe(true);
    }
  });
  it('un texte qui tient reste centré et fixe', () => {
    const b = new DmdBuffer();
    b.textFit('JACKPOT', 9, 2, 3, 5);
    const [lo, hi] = litSpan(b);
    expect(Math.abs(lo + hi - (DMD_W - 1))).toBeLessThanOrEqual(2);
  });
});
