import { fmtDuration, fmtScore } from '../core/format';
import type { GameSummary } from '../rules/types';

/**
 * Fin de partie : un titre qui change d'une belle partie à l'autre, une phrase qui nomme ce que
 * le joueur a réussi (ou ce qui lui a manqué), puis la prochaine récompense, annoncée en dernier.
 * Module pur : l'écran est dans `ui/screens/verdict`.
 */
export const WIN_TITLES = ['Bille en or', 'Quel doigté !', 'La salle applaudit', 'Table en feu', 'Coup de maître', 'Flip royal', 'Pluie de points', 'Du grand art'] as const;
export const FAIL_TITLE = 'Bille perdue';

/** Une belle partie : le score entre au tableau des records ou ouvre une table. */
export const isWin = (rank: number, unlocked: number): boolean => rank >= 0 || unlocked > 0;

/** `seed` : le nombre de parties jouées, pour que deux belles parties de suite n'aient jamais le même titre. */
export function verdictTitle(win: boolean, seed: number): string {
  if (!win) return FAIL_TITLE;
  return WIN_TITLES[Math.abs(Math.trunc(seed)) % WIN_TITLES.length];
}

const count = (n: number, one: string, many: string): string => (n > 1 ? `${n} ${many}` : one);
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Les faits d'armes de la partie, du plus rare au plus courant. */
export function feats(s: GameSummary): string[] {
  const out: string[] = [];
  if (s.wizards > 0) out.push('le mode final lancé');
  if (s.superJackpots > 0) out.push(count(s.superJackpots, 'un super jackpot', 'super jackpots'));
  if (s.jackpots > 0) out.push(count(s.jackpots, 'un jackpot', 'jackpots'));
  if (s.missions > 0) out.push(count(s.missions, 'une mission réussie', 'missions réussies'));
  if (s.maxCombo >= 3) out.push(`un combo x${s.maxCombo}`);
  if (s.multiballs > 0) out.push(count(s.multiballs, 'un multibille', 'multibilles'));
  if (s.extraBalls > 0) out.push(count(s.extraBalls, 'une extra ball', 'extra balls'));
  if (s.skillShots > 0) out.push(count(s.skillShots, 'un skill shot', 'skill shots'));
  if (s.ramps > 0) out.push(count(s.ramps, 'une rampe passée', 'rampes passées'));
  return out;
}

/** La phrase qui nomme la performance : les deux plus beaux faits d'armes et la durée de la partie. */
export function performanceLine(s: GameSummary): string {
  const best = feats(s).slice(0, 2);
  // Espaces insécables : « 3 min » ne se coupe pas en fin de ligne.
  const time = fmtDuration(s.duration).replace(/ /g, '\u00a0');
  if (!best.length) return `${fmtScore(s.score)} points en ${time}, à la seule force des batteurs.`;
  return `${capital(best.join(' et '))} en ${time}.`;
}

/** Pourquoi la partie n'entre pas au tableau : la règle manquée, dite en une phrase. */
export function failReason(s: GameSummary): string {
  if (s.tilts > 0) return 'TILT : table trop secouée, le bonus de fin de bille est perdu.';
  if (s.missions === 0) return 'Aucune mission réussie : vise le trou, c’est lui qui les lance.';
  if (s.multiballs === 0) return 'Pas de multibille : fais tomber les cibles pour allumer le verrou.';
  if (s.maxCombo < 3) return 'Peu de combos : enchaîne vite rampes et orbites.';
  return 'Peu de jackpots : en multibille, vise les flèches qui clignotent.';
}

/** Prochain objectif à portée : une place au tableau, une table à ouvrir, ou son propre record. */
export type NextGoal = { kind: 'entree'; missing: number } | { kind: 'place'; place: number; missing: number } | { kind: 'table'; name: string; missing: number } | { kind: 'sommet' };

const ordinal = (n: number): string => (n === 1 ? '1re' : `${n}e`);

export function nextReward(goal: NextGoal): string {
  switch (goal.kind) {
    case 'entree':
      return `Encore ${fmtScore(goal.missing)} points pour entrer au tableau des records.`;
    case 'place':
      return `Encore ${fmtScore(goal.missing)} points pour la ${ordinal(goal.place)} place.`;
    case 'table':
      return `Encore ${fmtScore(goal.missing)} points pour ouvrir ${goal.name}.`;
    case 'sommet':
      return 'Tu tiens la 1re place : il ne reste que ton propre record à battre.';
  }
}

export interface Verdict {
  win: boolean;
  title: string;
  /** Ce que le joueur a réussi, ou ce qui lui a manqué. */
  line: string;
  /** La prochaine récompense : toujours montrée en dernier. */
  next: string;
}

export function verdict(input: { summary: GameSummary; rank: number; unlocked: number; games: number; goal: NextGoal }): Verdict {
  const win = isWin(input.rank, input.unlocked);
  return {
    win,
    title: verdictTitle(win, input.games),
    line: win ? performanceLine(input.summary) : failReason(input.summary),
    next: nextReward(input.goal),
  };
}

/** Délai d'arrivée des éléments de l'écran de fin : un toutes les 300 ms. */
export const STAGGER_MS = 300;
