import { h } from '../dom';

/** Nombre de rouleaux par défaut : jusqu'à 99 999 999 points. */
export const NB_ROULEAUX = 8;
/** Hauteur d'un chiffre sur la bande, en em (la même valeur est dans `skin/rouleaux.css`). */
export const PAS_EM = 1.2;

/** Plus grand score affichable sur `n` rouleaux. */
export const plafond = (n: number): number => 10 ** n - 1;

/**
 * Chiffres d'un score, du plus fort au plus faible, écrits dans `out` (un par rouleau). Aucun
 * objet créé : l'afficheur tourne pendant la partie. Un score au-delà du plafond reste au plafond.
 */
export function chiffres(score: number, out: Uint8Array): Uint8Array {
  let v = Math.floor(Number.isFinite(score) ? Math.max(0, score) : 0);
  const max = plafond(out.length);
  if (v > max) v = max;
  for (let i = out.length - 1; i >= 0; i--) {
    out[i] = v % 10;
    v = Math.floor(v / 10);
  }
  return out;
}

/** Les dix positions d'une bande, préparées une fois : seule `transform` change. */
export const POSITIONS: readonly string[] = Array.from({ length: 10 }, (_, d) => `translateY(${d === 0 ? 0 : -(d * PAS_EM).toFixed(1)}em)`);
/** Les dix chiffres d'un tambour fixe, préparés une fois. */
export const CHIFFRES: readonly string[] = Array.from({ length: 10 }, (_, d) => String(d));

/**
 * Afficheur à rouleaux d'un flipper électromécanique : une bande de chiffres 0 à 9 par rouleau,
 * glissée derrière sa fenêtre. `set()` ne touche au DOM que pour les rouleaux dont le chiffre
 * change (une chaîne déjà prête dans `style.transform`), et ne fait rien si le score est le même.
 * Les bandes sont cachées aux lecteurs d'écran ; `label` porte le nombre quand il est fixe.
 *
 * `fixe` (en partie) : un seul chiffre par tambour, changé sur place, sans bande, sans translation
 * ni fenêtre découpée. Au-dessus de la table, l'émulateur Android sans carte graphique se bloque
 * net à l'ouverture de la partie avec les bandes découpées ; les tambours fixes ont le même aspect.
 */
export class Rouleaux {
  readonly el: HTMLElement;
  private readonly bandes: HTMLElement[] = [];
  private readonly vus: Uint8Array;
  private readonly tampon: Uint8Array;
  private dernier = -1;
  private readonly fixe: boolean;

  constructor(n: number = NB_ROULEAUX, label?: string, fixe = false) {
    this.fixe = fixe;
    this.vus = new Uint8Array(n);
    this.tampon = new Uint8Array(n);
    const cases: HTMLElement[] = [];
    for (let i = 0; i < n; i++) {
      const bande = fixe ? h('span', { class: 'rouleau-chiffre' }, CHIFFRES[0]) : h('span', { class: 'rouleau-bande' }, ...Array.from({ length: 10 }, (_, d) => h('span', {}, String(d))));
      this.bandes.push(bande);
      // Un petit écart tous les trois rouleaux en partant de la droite : les milliers se lisent.
      cases.push(h('span', { class: (n - i) % 3 === 0 && i > 0 ? 'rouleau millier' : 'rouleau' }, bande));
    }
    this.el = h('div', { class: fixe ? 'rouleaux fixe' : 'rouleaux', 'data-testid': 'rouleaux', 'data-score': '0', role: label ? 'img' : undefined, 'aria-label': label }, h('span', { class: 'rouleaux-bandes', 'aria-hidden': 'true' }, ...cases));
  }

  /** Score affiché (après plafond). */
  get valeur(): number {
    return Math.max(0, this.dernier);
  }

  set(score: number): void {
    const v = Math.min(plafond(this.vus.length), Math.max(0, Math.floor(score)));
    if (v === this.dernier) return;
    this.dernier = v;
    chiffres(v, this.tampon);
    for (let i = 0; i < this.tampon.length; i++) {
      const d = this.tampon[i];
      if (d === this.vus[i]) continue;
      this.vus[i] = d;
      if (this.fixe) this.bandes[i].textContent = CHIFFRES[d];
      else this.bandes[i].style.transform = POSITIONS[d];
    }
    this.el.dataset.score = String(v);
  }
}
