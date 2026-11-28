import { describe, expect, it } from 'vitest';
import { DMD_W, DmdBuffer, DmdDirector } from '../src/render/dmd';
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
