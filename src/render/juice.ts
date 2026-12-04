/**
 * Le flipper qui se sent : chiffres qui jaillissent à la taille du coup, onde de choc sur les bumpers,
 * traînée de comète qui suit la vitesse, ralenti bref sur les gros moments. Fonctions pures, testées ;
 * fx.ts, renderer.ts et play.ts les appliquent.
 */

/** Mouvement réduit demandé par le système : pas de ralenti. */
export function mouvementReduit(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Taille (px) et durée (s) d'un chiffre selon les points : plus le coup compte, plus il est gros. */
export function stylePopup(points: number): { taille: number; vie: number } {
  if (points >= 100_000) return { taille: 30, vie: 1.6 };
  if (points >= 25_000) return { taille: 25, vie: 1.4 };
  if (points >= 5_000) return { taille: 20, vie: 1.2 };
  return { taille: 14, vie: 0.8 };
}

/**
 * Chiffre à l'âge `age` sur une vie `vie` : il jaillit (échelle qui dépasse ~1,35 puis se pose à 1),
 * monte en ralentissant, puis s'efface sur le dernier tiers.
 */
export function animPopup(age: number, vie: number): { echelle: number; dy: number; alpha: number } {
  const a = Math.max(0, age);
  const k = Math.min(1, a / 0.18);
  const c = 4;
  const echelle = a >= 0.18 ? 1 : 0.3 + 0.7 * (1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2);
  const montee = 1 - Math.exp(-a * 3.2);
  const fin = vie * 0.66;
  return { echelle, dy: -46 * montee, alpha: a < fin ? 1 : Math.max(0, 1 - (a - fin) / (vie - fin)) };
}

/** Abscisse d'un chiffre gardé dans la table (le texte en Bungee fait ~0,8 × la taille par caractère). */
export function borneX(x: number, texte: string, taille: number, largeur: number): number {
  const demi = texte.length * taille * 0.4 + 6;
  return Math.max(demi, Math.min(largeur - demi, x));
}

/**
 * Hauteur où poser un nouveau chiffre pour qu'il ne recouvre pas les chiffres encore jeunes du même coin :
 * il s'empile au-dessus d'eux.
 */
export function placerPopup(x: number, y: number, taille: number, autres: readonly { x: number; y: number; age: number; taille: number }[]): number {
  let py = y;
  for (let essai = 0; essai < 6; essai++) {
    const gene = autres.find((o) => o.age < 0.6 && Math.abs(o.x - x) < 70 && Math.abs(o.y - py) < (o.taille + taille) * 0.55);
    if (!gene) break;
    py = gene.y - (gene.taille + taille) * 0.6;
  }
  return py;
}

/** Durée (s) d'une onde de choc. */
export const ONDE = 0.34;

/** Onde de choc à l'âge `age` : un anneau qui s'élargit (`r` en multiple du rayon) et s'amincit. `null` hors durée. */
export function onde(age: number): { r: number; alpha: number; epaisseur: number } | null {
  if (age < 0 || age >= ONDE) return null;
  const k = age / ONDE;
  const e = 1 - (1 - k) ** 3;
  return { r: 1 + 1.2 * e, alpha: (1 - k) ** 1.4, epaisseur: 6 * (1 - k) + 1 };
}

/** Vitesse (px/s) à partir de laquelle la bille laisse une comète. */
export const COMETE_MIN = 420;
/** Points gardés pour la comète. */
export const COMETE_POINTS = 12;

/** Intensité de la comète (0 à 1) selon la vitesse de la bille. */
export function intensiteComete(vitesse: number): number {
  if (vitesse <= COMETE_MIN) return 0;
  return Math.min(1, (vitesse - COMETE_MIN) / 1400);
}

/** Ralenti (durée s, facteur de temps) pour un gros moment ; aucun en mouvement réduit. */
export function ralenti(moment: 'jackpot' | 'multibille' | 'superJackpot', reduit: boolean): { duree: number; facteur: number } {
  if (reduit) return { duree: 0, facteur: 1 };
  if (moment === 'superJackpot') return { duree: 0.32, facteur: 0.2 };
  if (moment === 'multibille') return { duree: 0.22, facteur: 0.3 };
  return { duree: 0.16, facteur: 0.25 };
}
