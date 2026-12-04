// Fin de partie : titres qui varient, phrase qui nomme la performance, prochaine récompense.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fmtScore } from '../src/core/format';
import { FAIL_TITLE, failReason, feats, isWin, nextReward, performanceLine, STAGGER_MS, verdict, verdictTitle, WIN_TITLES } from '../src/meta/praise';
import { addRecord, nextGoal } from '../src/meta/progression';
import type { GameSummary } from '../src/rules/types';
import { newProfile } from '../src/save/save';

/** Espaces insécables ramenées à des espaces simples, pour comparer les phrases. */
const plain = (t: string): string => t.replace(/\u00a0/g, ' ');
const game = (over: Partial<GameSummary> = {}): GameSummary => ({ tableId: 'lagon', score: 50_000, missions: 0, wizards: 0, jackpots: 0, superJackpots: 0, multiballs: 0, ramps: 0, skillShots: 0, maxCombo: 0, extraBalls: 0, tilts: 0, bumpers: 0, duration: 95, ...over });

describe('titres de fin de partie', () => {
  it('6 à 8 titres de victoire, tous différents, courts, et distincts du titre d’échec', () => {
    expect(WIN_TITLES.length).toBeGreaterThanOrEqual(6);
    expect(WIN_TITLES.length).toBeLessThanOrEqual(8);
    expect(new Set(WIN_TITLES).size).toBe(WIN_TITLES.length);
    for (const t of WIN_TITLES) expect(t.length, t).toBeLessThanOrEqual(20);
    expect(WIN_TITLES as readonly string[]).not.toContain(FAIL_TITLE);
  });

  it('deux belles parties de suite n’ont jamais le même titre, et tous les titres sortent', () => {
    const seen = new Set<string>();
    for (let g = 1; g <= 40; g++) {
      expect(verdictTitle(true, g)).not.toBe(verdictTitle(true, g + 1));
      seen.add(verdictTitle(true, g));
    }
    expect(seen.size).toBe(WIN_TITLES.length);
    expect(verdictTitle(false, 3)).toBe(FAIL_TITLE);
  });

  it('belle partie = le score entre au tableau ou ouvre une table', () => {
    expect(isWin(0, 0)).toBe(true);
    expect(isWin(4, 0)).toBe(true);
    expect(isWin(-1, 1)).toBe(true);
    expect(isWin(-1, 0)).toBe(false);
  });
});

describe('phrase qui nomme la performance', () => {
  it('cite les deux plus beaux faits d’armes, du plus rare au plus courant, et la durée', () => {
    expect(plain(performanceLine(game({ missions: 3, maxCombo: 4, ramps: 12, duration: 250 })))).toBe('3 missions réussies et un combo x4 en 4 min.');
    expect(plain(performanceLine(game({ wizards: 1, superJackpots: 2, jackpots: 5 })))).toBe('Le mode final lancé et 2 super jackpots en 1 min.');
    expect(plain(performanceLine(game({ ramps: 1, duration: 40 })))).toBe('Une rampe passée en 40 s.');
  });

  it('accorde singulier et pluriel', () => {
    expect(feats(game({ jackpots: 1, missions: 1, multiballs: 1, skillShots: 1, extraBalls: 1 }))).toEqual(['un jackpot', 'une mission réussie', 'un multibille', 'une extra ball', 'un skill shot']);
    expect(feats(game({ jackpots: 2, missions: 2, ramps: 2 }))).toEqual(['2 jackpots', '2 missions réussies', '2 rampes passées']);
    expect(feats(game({ maxCombo: 2 }))).toEqual([]);
  });

  it('sans fait d’armes, nomme le score', () => {
    expect(plain(performanceLine(game({ score: 12_340 })))).toBe(`${fmtScore(12_340)} points en 1 min, à la seule force des batteurs.`);
    expect(performanceLine(game({ duration: 200 }))).toContain('3\u00a0min');
  });
});

describe('échec : il dit pourquoi', () => {
  it('nomme la règle manquée, dans l’ordre où elle rapporte', () => {
    expect(failReason(game({ tilts: 1, missions: 2 }))).toMatch(/^TILT/);
    expect(failReason(game())).toMatch(/Aucune mission/);
    expect(failReason(game({ missions: 1 }))).toMatch(/multibille/);
    expect(failReason(game({ missions: 1, multiballs: 1 }))).toMatch(/combos/);
    expect(failReason(game({ missions: 1, multiballs: 1, maxCombo: 3 }))).toMatch(/jackpots/);
  });

  it('reste court : une phrase de 70 caractères au plus', () => {
    for (const s of [game({ tilts: 1 }), game(), game({ missions: 1 }), game({ missions: 1, multiballs: 1 }), game({ missions: 1, multiballs: 1, maxCombo: 3 })]) expect(failReason(s).length).toBeLessThanOrEqual(70);
  });
});

describe('prochaine récompense', () => {
  it('score hors tableau : ce qu’il manque pour y entrer', () => {
    const p = newProfile();
    // Tableau de la maison sur le Lagon : la 5e place est à 120 000.
    expect(nextGoal(p, 'lagon', 100_000)).toEqual({ kind: 'entree', missing: 20_001 });
    expect(nextReward(nextGoal(p, 'lagon', 100_000))).toBe(`Encore ${fmtScore(20_001)} points pour entrer au tableau des records.`);
  });

  it('score au tableau : la place suivante ou la table à ouvrir, selon ce qui est le plus proche', () => {
    const p = newProfile();
    // 130 000 : 5e place ; la 4e est à 250 000 (120 001 de mieux), la Forge s'ouvre à 400 000.
    expect(nextGoal(p, 'lagon', 130_000)).toEqual({ kind: 'place', place: 4, missing: 120_001 });
    // 390 000 : la Forge (10 000) est plus proche que la 3e place (400 001).
    expect(nextGoal(p, 'lagon', 390_000)).toEqual({ kind: 'table', name: 'La Forge Céleste', missing: 10_000 });
    expect(nextReward(nextGoal(p, 'lagon', 390_000))).toBe(`Encore ${fmtScore(10_000)} points pour ouvrir La Forge Céleste.`);
    expect(nextReward({ kind: 'place', place: 1, missing: 5 })).toBe(`Encore 5 points pour la 1re place.`);
  });

  it('première place et table suivante déjà ouverte : il reste son propre record', () => {
    const p = newProfile();
    addRecord(p, 'lagon', 'KEV', 950_000);
    expect(nextGoal(p, 'lagon', 2_000_000)).toEqual({ kind: 'sommet' });
    expect(nextReward({ kind: 'sommet' })).toMatch(/propre record/);
  });
});

describe('verdict complet', () => {
  it('victoire : titre varié, performance, prochaine récompense', () => {
    const v = verdict({ summary: game({ missions: 2, score: 300_000 }), rank: 3, unlocked: 0, games: 5, goal: { kind: 'place', place: 3, missing: 100_001 } });
    expect(v.win).toBe(true);
    expect(WIN_TITLES as readonly string[]).toContain(v.title);
    expect(v.line).toMatch(/2 missions réussies/);
    expect(v.next).toMatch(/3e place/);
  });

  it('échec : titre court, raison, objectif', () => {
    const v = verdict({ summary: game(), rank: -1, unlocked: 0, games: 5, goal: { kind: 'entree', missing: 70_001 } });
    expect(v).toEqual({ win: false, title: FAIL_TITLE, line: failReason(game()), next: `Encore ${fmtScore(70_001)} points pour entrer au tableau des records.` });
  });
});

describe('file d’arrivée de l’écran de fin', () => {
  // La file vit dans la feuille des fenêtres, le mouvement réduit dans celle du repos.
  const css = ['fenetres', 'repos'].map((f) => readFileSync(new URL(`../src/ui/skin/${f}.css`, import.meta.url), 'utf8')).join('\n');
  const screen = readFileSync(new URL('../src/ui/screens/verdict.ts', import.meta.url), 'utf8');

  it('un élément toutes les 300 ms, sans opacité figée par l’animation, et sans délai en mouvement réduit', () => {
    expect(STAGGER_MS).toBe(300);
    expect(css).toMatch(/\.stag \{\s*animation: stag-in [^;]*backwards;\s*animation-delay: calc\(var\(--i, 0\) \* 0\.3s\);/);
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.stag \{\s*animation: none;\s*animation-delay: 0s;/);
  });

  it('la prochaine récompense est le dernier élément de la file ; les boutons n’attendent pas', () => {
    const order = [...screen.matchAll(/stag\(h\('[a-z0-9]+', \{ class: '([a-z -]+)'/g)].map((m) => m[1]);
    expect(order.at(-1)).toBe('verdict-next');
    expect(order).toEqual(['over-head', 'final-score', 'verdict-line', 'over-stats', 'news', 'news unlock', 'verdict-next']);
    expect(screen).not.toMatch(/stag\(\s*(actions|button)/);
  });
});
