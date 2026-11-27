import type { PhysEvent } from '../physics/types';

/** Traduit un événement physique en « tir » au sens des règles (ou null s'il ne compte pas). */
export function shotOf(e: PhysEvent): string | null {
  switch (e.type) {
    case 'bumper':
      return 'bumper';
    case 'sling':
      return 'sling';
    case 'drop':
      return 'drop';
    case 'target':
      return 'target';
    case 'rollover':
      return 'lane';
    case 'gate':
      return e.extra ?? null;
    case 'spinner':
      return 'spinner';
    case 'ramp':
      return e.extra ?? `ramp:${e.id}`;
    case 'saucer':
      return 'saucer';
    default:
      return null;
  }
}

/** Motif simple : égalité exacte, ou préfixe suivi de « * ». */
export function matches(shot: string, pattern: string): boolean {
  if (pattern.endsWith('*')) return shot.startsWith(pattern.slice(0, -1));
  return shot === pattern;
}

export const matchesAny = (shot: string, patterns: readonly string[]): boolean => patterns.some((p) => matches(shot, p));

/** Barème de base (avant multiplicateur de mode). */
export const POINTS = {
  bumper: 1_000,
  sling: 110,
  drop: 2_500,
  dropBank: 25_000,
  target: 3_000,
  targetGroup: 40_000,
  laneLit: 500,
  laneUnlit: 1_000,
  topComplete: 25_000,
  inlane: 1_000,
  outlane: 5_000,
  lowerComplete: 50_000,
  spinnerSpin: 250,
  orbit: 10_000,
  ramp: 15_000,
  saucer: 5_000,
  skillShot: 50_000,
  lock: 20_000,
  jackpotStart: 150_000,
  jackpotStep: 25_000,
} as const;

/** Points de bonus de fin de bille accumulés par type de tir. */
export const BONUS: Record<string, number> = {
  bumper: 50,
  sling: 10,
  drop: 500,
  target: 300,
  lane: 400,
  spinner: 100,
  saucer: 1_000,
};
export const bonusFor = (shot: string): number => BONUS[shot] ?? (shot.startsWith('ramp:') ? 2_000 : shot.startsWith('orbit') ? 1_000 : 0);
