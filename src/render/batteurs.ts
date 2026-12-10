/**
 * Les batteurs qui claquent : un batteur levé s'allume, son balayage laisse un éventail de lumière,
 * et chaque frappe sur la bille fait jaillir un éclat en étoile, des étincelles et un claquement
 * dont la force suit la vitesse du coup. Fonctions pures, testées ; renderer.ts et game.ts les appliquent.
 */

/** Vitesse angulaire (rad/s) en dessous de laquelle le batteur ne frappe pas : la bille s'y pose ou y roule. */
export const OMEGA_FRAPPE = 8;
/** Vitesse d'impact (px/s) d'une frappe franche, puis d'un tir canon. */
export const SEUIL_FRANCHE = 600;
export const SEUIL_CANON = 1800;

export type Frappe = 'douce' | 'franche' | 'canon';

/** Classe d'une frappe ; `null` quand le batteur était immobile (simple contact). */
export function classeFrappe(vitesse: number, omega: number): Frappe | null {
  if (Math.abs(omega) < OMEGA_FRAPPE) return null;
  if (vitesse >= SEUIL_CANON) return 'canon';
  if (vitesse >= SEUIL_FRANCHE) return 'franche';
  return 'douce';
}

export interface EffetFrappe {
  /** Étincelles projetées au point de contact. */
  etincelles: number;
  /** Taille de l'éclat en étoile (px de table). */
  eclat: number;
  /** Rayon de l'onde (px de table) ; 0 = pas d'onde. */
  onde: number;
  /** Secousse de l'écran ; 0 = aucune. */
  secousse: number;
  /** Vibration (ms) ; 0 = aucune. */
  vibration: number;
  /** Volume du claquement (0 à 1). */
  volume: number;
}

export function effetFrappe(c: Frappe): EffetFrappe {
  if (c === 'canon') return { etincelles: 22, eclat: 64, onde: 30, secousse: 3, vibration: 18, volume: 1 };
  if (c === 'franche') return { etincelles: 12, eclat: 44, onde: 20, secousse: 0, vibration: 0, volume: 0.75 };
  return { etincelles: 5, eclat: 26, onde: 0, secousse: 0, vibration: 0, volume: 0.45 };
}

/** Durée (s) d'un éclat en étoile. */
export const ECLAT_DUREE = 0.3;

/** Éclat à l'âge `age` : il s'ouvre d'un coup puis se resserre en s'éteignant. `null` hors durée. */
export function eclat(age: number): { echelle: number; alpha: number; rotation: number } | null {
  if (age < 0 || age >= ECLAT_DUREE) return null;
  const k = age / ECLAT_DUREE;
  const ouverture = Math.min(1, age / 0.035);
  return { echelle: ouverture * (1 - 0.45 * k), alpha: (1 - k) ** 1.6, rotation: 0.5 * k };
}

/** Montée (s) et extinction (s) de la lueur d'un batteur. */
export const LUEUR_MONTEE = 0.05;
export const LUEUR_DESCENTE = 0.28;

/** Lueur (0 à 1) d'un batteur après `dt` : elle s'allume en un éclair quand il est levé, s'éteint doucement ensuite. */
export function lueur(avant: number, leve: boolean, dt: number): number {
  if (leve) return Math.min(1, avant + dt / LUEUR_MONTEE);
  return Math.max(0, avant - dt / LUEUR_DESCENTE);
}

/** Opacité (0 à 0,55) de l'éventail laissé par le balayage, selon la vitesse angulaire. */
export function alphaBalayage(omega: number): number {
  const w = Math.abs(omega);
  if (w < OMEGA_FRAPPE) return 0;
  return Math.min(0.55, ((w - OMEGA_FRAPPE) / 22) * 0.55);
}

/** Intervalle minimal (s) entre deux éclats d'un même batteur (une frappe peut toucher sur plusieurs sous-pas). */
export const ECART_FRAPPES = 0.08;
