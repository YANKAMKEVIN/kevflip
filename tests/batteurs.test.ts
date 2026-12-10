import { describe, expect, it } from 'vitest';
import { Session } from '../src/app/session';
import { Autopilot } from '../src/bot/autopilot';
import { alphaBalayage, classeFrappe, eclat, ECLAT_DUREE, effetFrappe, lueur, LUEUR_DESCENTE, OMEGA_FRAPPE, SEUIL_CANON, SEUIL_FRANCHE } from '../src/render/batteurs';
import { getTable } from '../src/tables/index';

describe('les batteurs qui claquent', () => {
  it('un batteur immobile ne frappe pas : la bille s\'y pose', () => {
    expect(classeFrappe(2500, 0)).toBeNull();
    expect(classeFrappe(2500, OMEGA_FRAPPE - 0.1)).toBeNull();
  });

  it('la force de la frappe suit la vitesse du coup, dans les deux sens de rotation', () => {
    expect(classeFrappe(SEUIL_FRANCHE - 1, 30)).toBe('douce');
    expect(classeFrappe(SEUIL_FRANCHE, -30)).toBe('franche');
    expect(classeFrappe(SEUIL_CANON, 30)).toBe('canon');
  });

  it('un tir canon frappe plus fort en tout : étincelles, éclat, onde, secousse et vibration', () => {
    const d = effetFrappe('douce');
    const f = effetFrappe('franche');
    const c = effetFrappe('canon');
    expect(d.etincelles).toBeLessThan(f.etincelles);
    expect(f.etincelles).toBeLessThan(c.etincelles);
    expect(d.eclat).toBeLessThan(f.eclat);
    expect(f.eclat).toBeLessThan(c.eclat);
    expect(d.onde).toBe(0);
    expect(c.onde).toBeGreaterThan(f.onde);
    expect(f.secousse).toBe(0);
    expect(c.secousse).toBeGreaterThan(0);
    expect(c.vibration).toBeGreaterThan(0);
    expect(f.vibration).toBe(0);
  });

  it('l\'éclat s\'ouvre d\'un coup puis s\'éteint dans sa durée', () => {
    expect(eclat(-0.01)).toBeNull();
    expect(eclat(ECLAT_DUREE)).toBeNull();
    const ouvert = eclat(0.04)!;
    expect(ouvert.echelle).toBeGreaterThan(0.9);
    const fin = eclat(ECLAT_DUREE * 0.9)!;
    expect(fin.alpha).toBeLessThan(0.1);
    expect(fin.echelle).toBeLessThan(ouvert.echelle);
  });

  it('la lueur s\'allume en une image ou deux et s\'éteint doucement', () => {
    expect(lueur(0, true, 1 / 30)).toBeGreaterThan(0.6);
    expect(lueur(0, true, 1 / 15)).toBe(1);
    const apres = lueur(1, false, LUEUR_DESCENTE / 2);
    expect(apres).toBeCloseTo(0.5, 5);
    expect(lueur(0.1, false, 1)).toBe(0);
  });

  it('l\'éventail du balayage n\'apparaît qu\'en mouvement rapide et reste translucide', () => {
    expect(alphaBalayage(0)).toBe(0);
    expect(alphaBalayage(-OMEGA_FRAPPE + 0.5)).toBe(0);
    expect(alphaBalayage(30)).toBeGreaterThan(0.5);
    expect(alphaBalayage(-200)).toBeLessThanOrEqual(0.55);
  });

  it('en partie réelle, les batteurs donnent des frappes de chaque force', () => {
    const s = new Session(getTable('lagon'), 11);
    s.autopilot = new Autopilot(s.rng);
    const vues = new Set<string>();
    for (let t = 0; t < 400 && s.game.phase !== 'over'; t += 0.05) {
      s.tick(0.05);
      for (const e of s.recent) if (e.type === 'flipper') vues.add(classeFrappe(e.speed, e.n ?? 0) ?? 'contact');
      s.recent.length = 0;
    }
    expect([...vues]).toEqual(expect.arrayContaining(['franche', 'canon', 'contact']));
  });
});
