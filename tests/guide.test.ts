// Premier geste guidé : quoi désigner selon l'état de la partie, et quand le guidage est acquis.
import { describe, expect, it } from 'vitest';
import { guideLearned, guideStep, guideView, HAND_PATH, HAND_TIP, type GuideState } from '../src/meta/guide';
import { migrate, newProfile, SAVE_VERSION } from '../src/save/save';
import { allTables, getTable } from '../src/tables/index';

const base: GuideState = { done: false, phase: 'plunge', plungerReady: true, holding: false, auto: false, paused: false };

describe('guide du premier geste', () => {
  it('première bille : désigne le lanceur, puis demande de relâcher une fois le doigt posé', () => {
    expect(guideStep(base)).toBe('lancer');
    expect(guideStep({ ...base, holding: true })).toBe('relacher');
  });

  it('bille en jeu : désigne les batteurs, une seule consigne à la fois', () => {
    expect(guideStep({ ...base, phase: 'play', plungerReady: false })).toBe('battre');
  });

  it('ne montre rien une fois le geste appris, en pause, au décompte du bonus, en fin de partie ou quand le pilote joue', () => {
    expect(guideStep({ ...base, done: true })).toBeNull();
    expect(guideStep({ ...base, phase: 'play', done: true })).toBeNull();
    expect(guideStep({ ...base, paused: true })).toBeNull();
    expect(guideStep({ ...base, auto: true })).toBeNull();
    expect(guideStep({ ...base, phase: 'bonus' })).toBeNull();
    expect(guideStep({ ...base, phase: 'over' })).toBeNull();
    expect(guideStep({ ...base, plungerReady: false })).toBeNull();
  });

  it('le guidage est acquis au premier coup de batteur, pas avant', () => {
    expect(guideLearned('lancer', { left: true, right: false })).toBe(false);
    expect(guideLearned('relacher', { left: false, right: true })).toBe(false);
    expect(guideLearned('battre', { left: false, right: false })).toBe(false);
    expect(guideLearned('battre', { left: true, right: false })).toBe(true);
    expect(guideLearned('battre', { left: false, right: true })).toBe(true);
    expect(guideLearned(null, { left: true, right: true })).toBe(false);
  });

  it('lanceur : la cible éclairée contient la bille et le doigt, dans la moitié droite, le reste est assombri', () => {
    for (const def of allTables()) {
      const v = guideView('lancer', def, true);
      expect(v.veil).toBe(true);
      expect(v.spots).toHaveLength(1);
      const s = v.spots[0];
      expect(Math.hypot(def.plunger.rest.x - s.x, def.plunger.rest.y - s.y), def.id).toBeLessThanOrEqual(s.r);
      expect(Math.hypot(v.hand.x - s.x, v.hand.y - s.y), def.id).toBeLessThan(s.r);
      // Le tactile lit « moitié droite = lanceur » : la main doit s'y trouver, entière sur la table.
      expect(v.hand.x).toBeGreaterThan(def.width / 2);
      expect(v.hand.y).toBeLessThan(def.height - 120);
      expect(v.textAt).toBe('cible');
    }
  });

  it('batteurs : les deux batteurs du bas sont entourés (pas le batteur haut), sans voile, consigne en haut', () => {
    for (const def of allTables()) {
      const v = guideView('battre', def, true);
      expect(v.veil, def.id).toBe(false);
      expect(v.spots, def.id).toHaveLength(2);
      for (const s of v.spots) expect(s.y).toBeGreaterThan(def.height * 0.8);
      expect(v.hand.x).toBeLessThan(def.width / 2);
      expect(v.textAt).toBe('haut');
    }
  });

  it('la consigne suit la commande : doigt sur téléphone, touches au clavier', () => {
    const def = getTable('lagon');
    expect(guideView('lancer', def, true).text).toMatch(/doigt/);
    expect(guideView('lancer', def, false).text).toMatch(/Espace/);
    expect(guideView('battre', def, true).text).toMatch(/gauche ou à droite/);
    expect(guideView('battre', def, false).text).toMatch(/Maj/);
    for (const step of ['lancer', 'relacher', 'battre'] as const) for (const touch of [true, false]) expect(guideView(step, def, touch).text.length).toBeLessThanOrEqual(52);
  });

  it('la main tient dans sa boîte de 64 × 64 et son index pointe en haut', () => {
    expect(HAND_PATH.startsWith('M')).toBe(true);
    expect(HAND_TIP.x).toBeGreaterThan(0);
    expect(HAND_TIP.x).toBeLessThan(64);
    expect(HAND_TIP.y).toBeLessThan(16);
  });
});

describe('drapeau du guide dans la sauvegarde', () => {
  it('profil neuf : le guide est à montrer', () => {
    expect(newProfile().guide).toBe(false);
  });

  it('migration v2 → v3 : un joueur qui a déjà terminé une partie ne revoit pas la main', () => {
    const v2 = { ...newProfile(), version: 2 } as unknown as Record<string, unknown>;
    delete v2.guide;
    const ancien = migrate({ ...v2, stats: { ...newProfile().stats, games: 4 } });
    expect(ancien.version).toBe(SAVE_VERSION);
    expect(ancien.guide).toBe(true);
    expect(ancien.stats.games).toBe(4);
    expect(migrate({ ...v2 }).guide).toBe(false);
  });

  it('refuse une sauvegarde courante sans drapeau de guide', () => {
    const p = { ...newProfile() } as unknown as Record<string, unknown>;
    delete p.guide;
    expect(() => migrate(p)).toThrow(/Guide/);
  });
});
